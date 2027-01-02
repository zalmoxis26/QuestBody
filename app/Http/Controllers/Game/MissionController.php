<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\DailyPlan;
use App\Domain\Game\LocalDay;
use App\Domain\Game\LogEntry;
use App\Domain\Game\TrainingProgress;
use App\Domain\Game\WorkoutControl;
use App\Http\Controllers\Controller;
use App\Models\Achievement;
use App\Models\Item;
use App\Models\Player;
use App\Models\PlayerMission;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MissionController extends Controller
{
    public function today(Request $request): JsonResponse
    {
        $player = $this->player($request);
        $now = CarbonImmutable::now('UTC');
        $day = LocalDay::at($player->timezone, $now);
        $missions = $player->missions()->whereDate('local_date', $day->date)->with(['exercise', 'session.sets'])->orderBy('id')->get();

        return response()->json([
            'server_time' => $now->toIso8601String(),
            'profile' => $player->only(['alias', 'goal', 'timezone', 'unit']),
            'avatar' => $player->avatar()->with('wristItem')->firstOrFail()->appearance(),
            'local_date' => $day->date,
            'expires_at' => $day->expiresAt->toIso8601String(),
            'missions' => $missions->sortBy(fn ($mission) => $mission->daily_order ?? 255)->values()->map(fn ($mission) => $this->summary($mission))->all(),
            'progress' => $this->progress($player),
        ]);
    }

    public function assign(Request $request): JsonResponse
    {
        $this->rejectFields($request);

        return DB::transaction(function () use ($request): JsonResponse {
            $player = $this->player($request, true);
            $now = CarbonImmutable::now('UTC');
            $day = LocalDay::at($player->timezone, $now);
            $this->expireMissions($player, $now);
            $missions = DailyPlan::sync($player, $day);

            return response()->json([
                'server_time' => $now->toIso8601String(),
                'local_date' => $day->date,
                'expires_at' => $day->expiresAt->toIso8601String(),
                'missions' => $missions->sortBy(fn ($mission) => $mission->daily_order ?? 255)->values()->map(fn ($mission) => $this->summary($mission))->all(),
                'progress' => $this->progress($player),
            ]);
        });
    }

    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate([
            'local_date' => ['required', 'date_format:Y-m-d'],
            'ids' => ['required', 'array', 'list', 'min:1', 'max:3'],
            'ids.*' => ['required', 'integer', 'distinct'],
        ]);

        return DB::transaction(function () use ($request, $data) {
            $player = $this->player($request, true);
            $day = LocalDay::at($player->timezone);
            abort_unless($day->date === $data['local_date'], 409);
            $ids = array_map('intval', $data['ids']);
            $missions = $player->missions()->whereDate('local_date', $day->date)->lockForUpdate()->get()->keyBy('id');
            abort_unless(count($ids) === $missions->count() && ! array_diff($ids, $missions->keys()->all()), 409);
            foreach ($ids as $index => $id) {
                $missions[$id]->forceFill(['daily_order' => $index])->save();
            }

            return response()->json(['ids' => $ids]);
        });
    }

    public function session(Request $request, int $mission): JsonResponse
    {
        $this->rejectFields($request);
        $result = DB::transaction(function () use ($request, $mission): PlayerMission {
            $player = $this->player($request, true);
            $now = CarbonImmutable::now('UTC');
            $record = $player->missions()->lockForUpdate()->findOrFail($mission);

            $this->expireMissions($player, $now);
            $record->refresh();

            if (in_array($record->status, ['expired', 'completed'], true)) {
                return $record;
            }

            $record->session()->firstOrCreate([], ['started_at' => $now]);
            $record->update(['status' => 'in_progress']);

            return $record;
        });

        return response()->json(
            ['mission' => $this->summary($result)],
            $result->status === 'expired' ? 409 : 200,
        );
    }

    public function record(Request $request, int $session): JsonResponse
    {
        $data = LogEntry::validate($request, [
            'request_id' => ['required', 'uuid'],
            'position' => ['required', 'integer', 'min:1', 'max:65535'],
            'training_run_id' => ['sometimes', 'integer', 'min:1'],
        ]);

        return DB::transaction(function () use ($request, $session, $data): JsonResponse {
            $player = $this->player($request, true);
            $mission = $player->missions()->whereHas('session', fn ($query) => $query->whereKey($session))
                ->lockForUpdate()->firstOrFail();
            $workout = $mission->session()->firstOrFail();
            $now = CarbonImmutable::now('UTC');
            $timed = $mission->target_minutes !== null;
            $values = ['position' => (int) $data['position']] + LogEntry::values($data, $timed, true);
            $this->expireMissions($player, $now);
            $mission->refresh();
            abort_if(DB::table('mission_set_corrections')->where('workout_session_id', $workout->id)
                ->where('request_id', $data['request_id'])->exists(), 409, 'Esta serie fue eliminada.');
            $existing = $workout->sets()->where('request_id', $data['request_id'])->first();
            if ($existing) {
                abort_if(isset($data['training_run_id']) && (int) $existing->training_run_id !== (int) $data['training_run_id'], 409);
                abort_unless(
                    $existing->only(array_keys($values)) === $values,
                    409, 'El intento contiene valores distintos.'
                );

                return response()->json([
                    'replayed' => true,
                    'session_id' => $workout->id,
                    'set' => $existing->only(['id', 'position', ...LogEntry::FIELDS]),
                    'mission' => $this->summary($mission),
                    'progress' => $this->progress($player),
                    'reward' => null,
                    'xp_delta' => 0,
                ]);
            }

            if ($mission->status !== 'in_progress' || $workout->ended_at !== null) {
                return response()->json(['message' => 'La misión ya no está disponible.'], 409);
            }

            $runId = LogEntry::activeRun($player);
            abort_if(isset($data['training_run_id']) && $runId !== (int) $data['training_run_id'], 409, 'La sesión de entrenamiento cambió.');
            $position = $workout->sets()->count() + 1;
            abort_unless($position === $values['position'] && ($timed || $position <= $mission->target_sets), 409, 'La posición ya no está disponible.');
            $set = $workout->sets()->create($values + [
                'request_id' => $data['request_id'],
                'recorded_at' => $now,
                'training_run_id' => $runId,
            ]);

            WorkoutControl::recorded($player, $mission->exercise, 'mission', $values['kind'], $now);
            $reward = null;
            $completed = $timed
                ? $workout->sets()->sum('minutes') >= $mission->target_minutes
                : $position === (int) $mission->target_sets;
            if ($completed) {
                $workout->update(['ended_at' => $now]);
                $mission->update(['status' => 'completed', 'completed_at' => $now]);
                $mission->xpTransaction()->create([
                    'xp_delta' => $mission->xp_reward,
                    'strength_delta' => $mission->strength_reward,
                    'awarded_at' => $now,
                ]);

                $reward = [
                    'xp' => (int) $mission->xp_reward,
                    'strength' => (int) $mission->strength_reward,
                    'achievement' => null, 'item' => null,
                ];
                if (! $timed) {
                    $achievement = Achievement::where('code', 'first_iron')->first();
                    abort_unless($achievement, 503, 'El catálogo de recompensas no está disponible.');
                    $earned = $player->achievements()->firstOrCreate(
                        ['achievement_id' => $achievement->id],
                        ['player_mission_id' => $mission->id, 'earned_at' => $now],
                    );
                    $item = $player->items()->firstOrCreate(
                        ['item_id' => $achievement->item_id],
                        ['acquired_at' => $now],
                    );
                    $reward['achievement'] = $earned->wasRecentlyCreated ? $achievement->name : null;
                    $reward['item'] = $item->wasRecentlyCreated ? $achievement->item()->firstOrFail()->name : null;
                }
            }

            $progress = $this->progress($player);
            $unlocks = TrainingProgress::newBadges($player, $progress);
            if ($reward['achievement'] ?? null) {
                array_unshift($unlocks, $reward['achievement']);
            }

            return response()->json([
                'xp_delta' => $reward['xp'] ?? 0,
                'unlocks' => $unlocks,
                'replayed' => false,
                'session_id' => $workout->id,
                'set' => $set->only(['id', 'position', ...LogEntry::FIELDS]),
                'mission' => $this->summary($mission),
                'progress' => $progress,
                'reward' => $reward,
            ], 201);
        });
    }

    public function editSet(Request $request, int $session, int $set): JsonResponse
    {
        $data = LogEntry::validate($request);

        return DB::transaction(function () use ($request, $session, $set, $data): JsonResponse {
            $player = $this->player($request, true);
            $mission = $player->missions()->whereHas('session', fn ($q) => $q->whereKey($session))
                ->lockForUpdate()->firstOrFail();
            $workout = $mission->session()->firstOrFail();
            $record = $workout->sets()->findOrFail($set);
            $timed = $mission->target_minutes !== null;
            $before = $this->progress($player);
            $record->update(LogEntry::values($data, $timed, true));
            $now = CarbonImmutable::now('UTC');
            $this->expireMissions($player, $now);
            $mission->refresh();
            if ($timed) {
                $done = $workout->sets()->sum('minutes') >= $mission->target_minutes;
                if ($done && $mission->status === 'in_progress') {
                    $mission->update(['status' => 'completed', 'completed_at' => $now]);
                    $workout->update(['ended_at' => $now]);
                    $mission->xpTransaction()->create([
                        'xp_delta' => $mission->xp_reward, 'strength_delta' => 0, 'awarded_at' => $now,
                    ]);
                } elseif (! $done && $mission->status === 'completed') {
                    $mission->xpTransaction()->delete();
                    $expired = $mission->expires_at->lte($now);
                    $mission->update(['status' => $expired ? 'expired' : 'in_progress', 'completed_at' => null]);
                    $workout->update(['ended_at' => $expired ? $mission->expires_at : null]);
                }
            }
            $stats = $this->progress($player);
            TrainingProgress::syncBadges($player, $stats, true);

            return response()->json([
                'mission' => $this->summary($mission), 'progress' => $stats,
                'xp_delta' => $stats['total_xp'] - $before['total_xp'],
            ]);
        });
    }

    public function removeSet(Request $request, int $session, int $set): JsonResponse
    {
        $this->rejectFields($request);

        return DB::transaction(function () use ($request, $session, $set): JsonResponse {
            $player = $this->player($request, true);
            $mission = $player->missions()->whereHas('session', fn ($query) => $query->whereKey($session))
                ->lockForUpdate()->firstOrFail();
            $workout = $mission->session()->firstOrFail();
            $before = $this->progress($player);
            $record = $workout->sets()->find($set);
            if (! $record) {
                abort_unless(DB::table('mission_set_corrections')->where('workout_session_id', $session)->where('set_id', $set)->exists(), 404);

                return response()->json(['mission' => $this->summary($mission), 'progress' => $before, 'xp_delta' => 0,
                    'avatar' => $player->avatar()->with('wristItem')->firstOrFail()->appearance()]);
            }
            DB::table('mission_set_corrections')->insert([
                'workout_session_id' => $session, 'set_id' => $record->id, 'request_id' => $record->request_id,
                'original' => json_encode($record->only(['position', ...LogEntry::FIELDS, 'recorded_at', 'training_run_id']), JSON_THROW_ON_ERROR),
                'deleted_at' => now(),
            ]);
            $position = (int) $record->position;
            $record->delete();
            // Update in ascending order so the unique session/position index remains valid.
            foreach ($workout->sets()->where('position', '>', $position)->orderBy('position')->get() as $remaining) {
                $remaining->update(['position' => (int) $remaining->position - 1]);
            }

            $now = CarbonImmutable::now('UTC');
            $this->expireMissions($player, $now);
            $mission->refresh();
            if ($mission->status === 'completed' && ($mission->target_minutes === null
                || $workout->sets()->sum('minutes') < $mission->target_minutes)) {
                $mission->xpTransaction()->delete();
                $expired = $mission->expires_at->lte($now);
                $mission->update(['status' => $expired ? 'expired' : 'in_progress', 'completed_at' => null]);
                $workout->update(['ended_at' => $expired ? $mission->expires_at : null]);
                $this->reconcileFirstIron($player);
            }
            $progress = $this->progress($player);
            TrainingProgress::syncBadges($player, $progress, true);

            return response()->json([
                'mission' => $this->summary($mission->refresh()), 'progress' => $progress,
                'xp_delta' => $progress['total_xp'] - $before['total_xp'],
                'avatar' => $player->avatar()->with('wristItem')->firstOrFail()->appearance(),
            ]);
        });
    }

    private function reconcileFirstIron(Player $player): void
    {
        $achievement = Achievement::where('code', 'first_iron')->first();
        if (! $achievement) {
            return;
        }
        $earned = $player->achievements()->where('achievement_id', $achievement->id)->first();
        if (! $earned) {
            return;
        }
        $other = $player->missions()->where('status', 'completed')->whereNull('target_minutes')->orderBy('completed_at')->first();
        if ($other) {
            $earned->forceFill(['player_mission_id' => $other->id])->save();

            return;
        }
        $earned->delete();
        $player->avatar()->where('wrist_item_id', $achievement->item_id)->update(['wrist_item_id' => null]);
        $player->items()->where('item_id', $achievement->item_id)->delete();
    }

    public function progressPage(Request $request): JsonResponse
    {
        $player = $this->player($request);
        $avatar = $player->avatar()->with('wristItem')->firstOrFail();
        $progress = $this->progress($player);
        \App\Domain\Game\Gear::unlock($player, $progress['level']);
        $owned = $player->items()->get()->keyBy('item_id');
        $earned = $player->achievements()->get()->keyBy('achievement_id');
        $now = CarbonImmutable::now('UTC');

        $items = Item::where('slot', 'wrist')->orderBy('id')->get()->map(fn ($item) => [
            'code' => $item->code,
            'name' => $item->name,
            'slot' => $item->slot,
            'owned' => $owned->has($item->id),
            'equipped' => $owned->has($item->id) && (int) $avatar->wrist_item_id === (int) $item->id,
            'acquired_at' => $owned->get($item->id)?->acquired_at?->toIso8601String(),
        ]);

        $achievements = Achievement::with('item')->orderBy('id')->get()->map(fn ($achievement) => [
            'code' => $achievement->code,
            'name' => $achievement->name,
            'unlocked' => $earned->has($achievement->id),
            'earned_at' => $earned->get($achievement->id)?->earned_at?->toIso8601String(),
            'item_name' => $achievement->item->name,
        ]);

        $history = $player->missions()->with(['exercise', 'session.sets', 'xpTransaction'])
            ->orderByDesc('local_date')->orderByDesc('id')->limit(15)->get()
            ->map(function (PlayerMission $mission) use ($now): array {
                $summary = $this->summary($mission);
                if (in_array($mission->status, ['available', 'in_progress'], true) && $mission->expires_at->lte($now)) {
                    $summary['status'] = 'expired';
                }
                $summary['xp_earned'] = (int) ($mission->xpTransaction?->xp_delta ?? 0);

                return $summary;
            });

        return response()->json([
            'avatar' => $avatar->appearance(),
            'progress' => $progress,
            'badges' => TrainingProgress::syncBadges($player, $progress),
            'items' => $items,
            'achievements' => $achievements,
            'history' => $history,
            'completed_missions' => $player->missions()->where('status', 'completed')->count(),
        ]);
    }

    private function progress(Player $player): array
    {
        return TrainingProgress::stats($player);
    }

    private function player(Request $request, bool $lock = false): Player
    {
        $query = $request->user()->player();
        if ($lock) {
            $query->lockForUpdate();
        }

        $player = $query->first();
        abort_unless($player && $player->avatar()->exists(), 409, 'Completa tu perfil y avatar primero.');

        return $player;
    }

    private function rejectFields(Request $request): void
    {
        abort_if($request->all() !== [], 422, 'Esta operación no recibe datos del jugador ni del premio.');
    }

    private function expireMissions(Player $player, CarbonImmutable $now): void
    {
        $expired = $player->missions()->whereIn('status', ['available', 'in_progress'])
            ->where('expires_at', '<=', $now)->lockForUpdate()->get();

        foreach ($expired as $mission) {
            $mission->session()->whereNull('ended_at')->update(['ended_at' => $mission->expires_at]);
            $mission->update(['status' => 'expired']);
        }
    }

    private function summary(PlayerMission $mission): array
    {
        $mission->loadMissing(['exercise', 'session.sets']);
        $session = $mission->session;
        $sets = $session?->sets->sortBy('position')->values() ?? collect();

        return [
            'id' => $mission->id,
            'title' => match ($mission->exercise->code) {
                'pendulum_squat' => 'Piernas de acero',
                'chest_press' => 'Poder de pecho',
                'seated_row' => 'Espalda fuerte',
                default => $mission->exercise->name,
            },
            'status' => $mission->status,
            'local_date' => $mission->local_date->toDateString(),
            'expires_at' => $mission->expires_at->toIso8601String(),
            'target_sets' => (int) $mission->target_sets,
            'target_minutes' => $mission->target_minutes,
            'minutes_done' => (int) $sets->sum('minutes'),
            'sets_done' => $sets->count(),
            'xp_reward' => (int) $mission->xp_reward,
            'strength_reward' => (int) $mission->strength_reward,
            'exercise' => $mission->exercise->only(['code', 'name', 'instructions', 'equipment', 'muscle_group', 'category', 'image_key', 'image_alt']),
            'session' => $session ? [
                'id' => $session->id,
                'sets' => $sets->map(fn ($set) => $set->only(['id', 'position', ...LogEntry::FIELDS]))->all(),
            ] : null,
        ];
    }
}
