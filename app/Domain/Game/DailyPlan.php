<?php

namespace App\Domain\Game;

use App\Models\Exercise;
use App\Models\MissionTemplate;
use App\Models\Player;
use App\Models\PlayerMission;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;

final class DailyPlan
{
    public const DEFAULT_WEEK = [
        ['pendulum_squat', 'chest_press', 'seated_row'],
        [],
        ['leg_press', 'lat_pulldown', 'dumbbell_curl'],
        [],
        ['chest_press', 'seated_row', 'leg_curl'],
        ['walking', 'hip_mobility'],
        [],
    ];

    public static function orderedWeek(array $week): array
    {
        // Wildcard validation can return populated days after empty ones.
        ksort($week, SORT_NUMERIC);

        return array_values(array_map(function (array $day): array {
            ksort($day, SORT_NUMERIC);

            return array_values($day);
        }, $week));
    }

    /** The caller holds the player lock, shared with session creation and calendar edits. */
    public static function sync(Player $player, LocalDay $day): Collection
    {
        $index = CarbonImmutable::parse($day->date, 'UTC')->isoWeekday() - 1;
        $week = self::orderedWeek($player->weekly_routine ?? self::DEFAULT_WEEK);
        $planned = array_slice($week[$index], 0, 3);
        $query = $player->missions()->whereDate('local_date', $day->date)
            ->with(['exercise', 'session.sets'])->orderBy('id');
        $current = (clone $query)->lockForUpdate()->get();
        [$available, $fixed] = $current->partition(
            fn (PlayerMission $m) => $m->status === 'available' && ! $m->session
        );

        // Each started mission keeps its place in the daily limit, even if removed from the plan.
        $next = array_slice(array_diff($planned, $fixed->pluck('exercise.code')->all()), 0, max(0, 3 - $fixed->count()));
        if ($available->pluck('exercise.code')->all() === $next) {
            return $current;
        }

        $exercises = Exercise::visibleTo($player)->whereIn('code', $next)->get()->keyBy('code');
        abort_unless($exercises->count() === count($next), 503, 'Faltan ejercicios en el catálogo.');
        if ($available->isNotEmpty()) {
            $player->missions()->whereKey($available->modelKeys())->where('status', 'available')
                ->whereDoesntHave('session')->delete();
        }
        foreach ($next as $code) {
            $exercise = $exercises[$code];
            $minutes = match ($exercise->category) {
                'strength' => null,
                'cardio' => 20,
                'mobility', 'agility' => 10,
                default => abort(503, 'Categoría de ejercicio no disponible.'),
            };
            $key = match ($code) {
                'pendulum_squat' => 'iron_legs',
                'chest_press' => 'chest_power',
                'seated_row' => 'back_power',
                default => 'daily_'.$code,
            };
            $template = MissionTemplate::firstOrCreate(['code' => $key], [
                'exercise_id' => $exercise->id, 'target_sets' => $minutes ? 1 : 3,
                'xp_reward' => 60, 'strength_reward' => $minutes ? 0 : 1,
            ]);
            $player->missions()->create([
                'template_id' => $template->id,
                'exercise_id' => $exercise->id,
                'local_date' => $day->date,
                'timezone' => $player->timezone,
                'expires_at' => $day->expiresAt,
                'target_sets' => $template->target_sets,
                'target_minutes' => $minutes,
                'xp_reward' => $template->xp_reward,
                'strength_reward' => $template->strength_reward,
                'status' => 'available',
            ]);
        }

        return $query->get();
    }
}
