<?php

namespace App\Domain\Game;

use App\Models\Exercise;
use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class WorkoutControl
{
    public static function active(Player $player)
    {
        return DB::table('training_runs')->where('player_id', $player->id)->whereNull('ended_at');
    }

    private static function elapsed(object $run, CarbonImmutable $now): int
    {
        if (! $run->rest_started_at || ! $run->rest_ends_at) {
            return 0;
        }

        return max(0, min($now->timestamp, CarbonImmutable::parse($run->rest_ends_at, 'UTC')->timestamp)
            - CarbonImmutable::parse($run->rest_started_at, 'UTC')->timestamp);
    }

    public static function settle(object $run, CarbonImmutable $now): array
    {
        return [
            'rest_seconds' => (int) $run->rest_seconds + self::elapsed($run, $now),
            'rest_started_at' => null, 'rest_ends_at' => null,
        ];
    }

    public static function state(object $run, CarbonImmutable $now): array
    {
        $end = $run->rest_ends_at ? CarbonImmutable::parse($run->rest_ends_at, 'UTC') : null;

        return [
            'focus_code' => $run->focus_code, 'focus_source' => $run->focus_source,
            'rest_target' => (int) $run->rest_target,
            'rest_seconds' => (int) $run->rest_seconds + self::elapsed($run, $now),
            'rest_until' => $end && $end > $now && ! $run->ended_at ? $end->toIso8601String() : null,
        ];
    }

    /** Called inside the same player-locked transaction as the new record. */
    public static function recorded(Player $player, Exercise $exercise, string $source, string $kind, CarbonImmutable $now): void
    {
        $query = self::active($player);
        $run = $query->first();
        if (! $run) {
            return;
        }
        $data = self::settle($run, $now) + ['focus_code' => $exercise->code, 'focus_source' => $source];
        if ($exercise->category === 'strength' && $kind !== 'superset_a' && $run->rest_target > 0) {
            $data['rest_started_at'] = $now;
            $data['rest_ends_at'] = $now->addSeconds($run->rest_target);
        }
        $query->where('id', $run->id)->update($data);
    }

    /** Caller owns the active run and holds the player lock. */
    public static function apply(Player $player, object $run, array $data, CarbonImmutable $now): void
    {
        $action = $data['action'];
        $changes = match ($action) {
            'focus' => self::focus($player, $data),
            'target' => ['rest_target' => $data['seconds']],
            'stop' => self::settle($run, $now),
            'rest' => array_replace(self::settle($run, $now), [
                'rest_started_at' => $now, 'rest_ends_at' => $now->addSeconds($run->rest_target ?: 90),
            ]),
            'extend' => self::extend($run, $now),
        };
        self::active($player)->where('id', $run->id)->update($changes);
    }

    private static function focus(Player $player, array $data): array
    {
        $exercise = Exercise::visibleTo($player)->where('code', $data['code'])->first();
        abort_unless($exercise && $exercise->code === $data['code'], 422);
        if ($data['source'] === 'routine') {
            $date = CarbonImmutable::now($player->timezone)->toDateString();
            abort_unless(in_array($exercise->code, RoutineCalendar::codes($player, $date), true), 422);
        }
        if ($data['source'] === 'mission') {
            $date = CarbonImmutable::now($player->timezone)->toDateString();
            abort_unless($player->missions()->whereDate('local_date', $date)->where('exercise_id', $exercise->id)->exists(), 422);
        }

        return ['focus_code' => $exercise->code, 'focus_source' => $data['source']];
    }

    private static function extend(object $run, CarbonImmutable $now): array
    {
        $end = $run->rest_ends_at ? CarbonImmutable::parse($run->rest_ends_at, 'UTC') : null;
        abort_unless($end && $end > $now && $end->timestamp - $now->timestamp <= 585, 409);

        return ['rest_ends_at' => $end->addSeconds(15)];
    }
}
