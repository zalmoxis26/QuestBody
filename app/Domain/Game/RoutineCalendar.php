<?php

namespace App\Domain\Game;

use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class RoutineCalendar
{
    public static function codes(Player $player, string $date): array
    {
        $override = DB::table('routine_dates')->where('player_id', $player->id)->where('local_date', $date)->value('codes');
        $week = DailyPlan::orderedWeek($player->weekly_routine ?? DailyPlan::DEFAULT_WEEK);

        return $override !== null ? json_decode($override, true) : $week[CarbonImmutable::parse($date, 'UTC')->isoWeekday() - 1];
    }

    public static function range(Player $player, CarbonImmutable $start, int $length, string $today): array
    {
        $bounds = [$start->toDateString(), $start->addDays($length - 1)->toDateString()];
        $overrides = DB::table('routine_dates')->where('player_id', $player->id)
            ->whereBetween('local_date', $bounds)->pluck('codes', 'local_date');
        $versions = DB::table('routine_revisions')->where('player_id', $player->id)->whereNotNull('week')
            ->where('local_date', '<=', $bounds[1])->orderByDesc('local_date')->get()->all();
        $week = DailyPlan::orderedWeek($player->weekly_routine ?? DailyPlan::DEFAULT_WEEK);

        // Only count work actually recorded against a scheduled exercise.
        $sets = DB::table('exercise_sets as s')
            ->join('workout_sessions as w', 'w.id', '=', 's.workout_session_id')
            ->join('player_missions as m', 'm.id', '=', 'w.player_mission_id')
            ->join('exercises as e', 'e.id', '=', 'm.exercise_id')
            ->where('m.player_id', $player->id)->whereBetween('m.local_date', $bounds)
            ->where('s.kind', '!=', 'warmup')->select('m.local_date', 'e.code');
        $activities = DB::table('player_activities as a')->join('exercises as e', 'e.id', '=', 'a.exercise_id')
            ->where('a.player_id', $player->id)->whereBetween('a.local_date', $bounds)
            ->whereNull('a.deleted_at')->where('a.kind', '!=', 'warmup')->select('a.local_date', 'e.code');
        $logged = $sets->union($activities)->get()->groupBy('local_date');
        $days = [];
        for ($i = 0; $i < $length; $i++) {
            $day = $start->addDays($i);
            $date = $day->toDateString();
            while ($versions && end($versions)->local_date <= $date) {
                $week = json_decode(array_pop($versions)->week, true);
            }
            $custom = isset($overrides[$date]);
            $codes = $custom ? json_decode($overrides[$date], true) : $week[$day->isoWeekday() - 1];
            $done = array_values(array_intersect($codes, $logged->get($date, collect())->pluck('code')->all()));
            $status = match (true) {
                ! $codes => 'rest',
                count($done) === count($codes) => 'complete',
                (bool) $done => 'partial',
                $date < $today => 'missed',
                default => 'planned',
            };
            $days[] = compact('date', 'codes', 'custom', 'done', 'status');
        }

        return $days;
    }
}
