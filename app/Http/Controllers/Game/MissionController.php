<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\LocalDay;
use App\Domain\Game\TrainingProgress;
use App\Http\Controllers\Controller;
use App\Models\Achievement;
use App\Models\Item;
use App\Models\MissionTemplate;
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
            'missions' => $missions->map(fn ($mission) => $this->summary($mission))->all(),
            'progress' => $this->progress($player),
        ]);
    }

    public function assign(Request $request): JsonResponse
    {
        $this->rejectFields($request);

        $missions = DB::transaction(function () use ($request) {
            $player = $this->player($request, true);
            $now = CarbonImmutable::now('UTC');
            $day = LocalDay::at($player->timezone, $now);
            $this->expireMissions($player, $now);

            $codes = ['iron_legs', 'chest_power', 'back_power'];
            $templates = MissionTemplate::whereIn('code', $codes)->get()->keyBy('code');
            abort_unless($templates->count() === count($codes), 503, 'El catálogo inicial aún no está disponible.');

            foreach ($codes as $code) {
                $template = $templates[$code];
                $existing = $player->missions()->whereDate('local_date', $day->date)
                    ->where('template_id', $template->id)->first();
                if (! $existing) {
                    $player->missions()->create([
                        'template_id' => $template->id,
                        'exercise_id' => $template->exercise_id,
                        'local_date' => $day->date,
                        'timezone' => $player->timezone,
                        'expires_at' => $day->expiresAt,
                        'target_sets' => $template->target_sets,
                        'xp_reward' => $template->xp_reward,
                        'strength_reward' => $template->strength_reward,
                        'status' => 'available',
                    ]);
                }
            }

            return $player->missions()->whereDate('local_date', $day->date)->orderBy('id')->get();
        });

        return response()->json([
            'missions' => $missions->map(fn ($mission) => $this->summary($mission))->all(),
            'progress' => $this->progress($this->player($request)),
        ]);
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
        $data = $request->validate([
            'request_id' => ['required', 'uuid'],
            'position' => ['required', 'integer', 'min:1', 'max:65535'],
            'reps' => ['required', 'integer', 'min:1', 'max:10000'],
            'load' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999.99'],
            'unit' => ['required', 'in:kg,lb'],
        ]);
        abort_if(array_diff(array_keys($request->all()), array_keys($data)) !== [], 422, 'Campos no permitidos.');

        return DB::transaction(function () use ($request, $session, $data): JsonResponse {
            $player = $this->player($request, true);
            $mission = $player->missions()->whereHas('session', fn ($query) => $query->whereKey($session))
                ->lockForUpdate()->firstOrFail();
            $workout = $mission->session()->firstOrFail();
            $now = CarbonImmutable::now('UTC');
            $load = number_format((float) $data['load'], 2, '.', '');
            $this->expireMissions($player, $now);
            $mission->refresh();
            abort_if(DB::table('mission_set_corrections')->where('workout_session_id', $workout->id)
                ->where('request_id', $data['request_id'])->exists(), 409, 'Esta serie fue eliminada.');
            $existing = $workout->sets()->where('request_id', $data['request_id'])->first();
            if ($existing) {
                abort_unless(
                    (int) $existing->position === (int) $data['position']
                    && (int) $existing->reps === (int) $data['reps']
                    && $existing->load === $load && $existing->unit === $data['unit'],
                    409, 'El intento contiene valores distintos.'
                );

                return response()->json([
                    'replayed' => true,
                    'session_id' => $workout->id,
                    'set' => $existing->only(['id', 'position', 'reps', 'load', 'unit']),
                    'mission' => $this->summary($mission),
                    'progress' => $this->progress($player),
                    'reward' => null,
                    'xp_delta' => 0,
                ]);
            }

            if ($mission->status !== 'in_progress' || $workout->ended_at !== null) {
                return response()->json(['message' => 'La misión ya no está disponible.'], 409);
            }

            $position = $workout->sets()->count() + 1;
            abort_unless($position === (int) $data['position'] && $position <= $mission->target_sets, 409, 'La posición ya no está disponible.');

            $set = $workout->sets()->create([
                'position' => $position,
                'request_id' => $data['request_id'],
                'reps' => (int) $data['reps'],
                'load' => $load,
                'unit' => $data['unit'],
                'recorded_at' => $now,
            ]);

            $reward = null;
            if ($position === (int) $mission->target_sets) {
                $workout->update(['ended_at' => $now]);
                $mission->update(['status' => 'completed', 'completed_at' => $now]);
                $mission->xpTransaction()->create([
                    'xp_delta' => $mission->xp_reward,
                    'strength_delta' => $mission->strength_reward,
                    'awarded_at' => $now,
                ]);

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
                $reward = [
                    'xp' => (int) $mission->xp_reward,
                    'strength' => (int) $mission->strength_reward,
                    'achievement' => $earned->wasRecentlyCreated ? $achievement->name : null,
                    'item' => $item->wasRecentlyCreated ? $achievement->item()->firstOrFail()->name : null,
                ];
            }

            $progress = $this->progress($player);
            TrainingProgress::syncBadges($player, $progress);
            $delta = TrainingProgress::missionXp((int) $mission->xp_reward, (int) $mission->target_sets, $position)
                - TrainingProgress::missionXp((int) $mission->xp_reward, (int) $mission->target_sets, $position - 1);

            return response()->json([
                'xp_delta' => $delta,
                'replayed' => false,
                'session_id' => $workout->id,
                'set' => $set->only(['id', 'position', 'reps', 'load', 'unit']),
                'mission' => $this->summary($mission),
                'progress' => $progress,
                'reward' => $reward,
            ], 201);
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
                'original' => json_encode($record->only(['position', 'reps', 'load', 'unit', 'recorded_at']), JSON_THROW_ON_ERROR),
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
            if ($mission->status === 'completed') {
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
        $other = $player->missions()->where('status', 'completed')->orderBy('completed_at')->first();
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
                $summary['xp_earned'] = (int) ($mission->xpTransaction?->xp_delta ?? TrainingProgress::missionXp((int) $mission->xp_reward, (int) $mission->target_sets, $summary['sets_done']));

                return $summary;
            });

        $progress = $this->progress($player);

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
            'sets_done' => $sets->count(),
            'xp_reward' => (int) $mission->xp_reward,
            'strength_reward' => (int) $mission->strength_reward,
            'exercise' => $mission->exercise->only(['code', 'name', 'instructions', 'equipment', 'muscle_group', 'image_key', 'image_alt']),
            'session' => $session ? [
                'id' => $session->id,
                'sets' => $sets->map(fn ($set) => $set->only(['id', 'position', 'reps', 'load', 'unit']))->all(),
            ] : null,
        ];
    }
}
