<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\LocalDay;
use App\Http\Controllers\Controller;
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
        $missions = $player->missions()->whereDate('local_date', $day->date)->orderBy('id')->get();

        return response()->json([
            'server_time' => $now->toIso8601String(),
            'local_date' => $day->date,
            'expires_at' => $day->expiresAt->toIso8601String(),
            'missions' => $missions->map(fn ($mission) => $this->summary($mission))->all(),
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

        return response()->json(['missions' => $missions->map(fn ($mission) => $this->summary($mission))->all()]);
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
