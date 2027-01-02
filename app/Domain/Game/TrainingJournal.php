<?php

namespace App\Domain\Game;

use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class TrainingJournal
{
    private const TOTALS = [
        'sets' => 0, 'minutes' => 0, 'volume' => 0, 'xp' => 0, 'missions' => 0,
        'mobility' => 0, 'records' => 0, 'muscles' => [], 'exercises' => [],
    ];

    private static function entries(Player $player)
    {
        $fields = 'e.code, e.name, e.category, e.muscle_group, e.equipment, e.owner_id, s.rpe, s.rir, s.id, s.reps, s.load, s.unit,
            s.minutes, s.kind, s.training_run_id, s.recorded_at';
        $sets = DB::table('exercise_sets as s')
            ->join('workout_sessions as w', 'w.id', '=', 's.workout_session_id')
            ->join('player_missions as m', 'm.id', '=', 'w.player_mission_id')
            ->join('exercises as e', 'e.id', '=', 'm.exercise_id')
            ->leftJoin('xp_transactions as x', 'x.player_mission_id', '=', 'm.id')
            ->where('m.player_id', $player->id)
            ->selectRaw($fields.', m.local_date, m.id as mission, x.xp_delta as award');
        $extras = DB::table('player_activities as s')->join('exercises as e', 'e.id', '=', 's.exercise_id')
            ->where('s.player_id', $player->id)->whereNull('s.deleted_at')
            ->selectRaw($fields.', s.local_date, NULL as mission, NULL as award');

        return $sets->unionAll($extras)->orderBy('recorded_at')->orderBy('id')->orderBy('mission')->cursor();
    }

    public static function report(Player $player, CarbonImmutable $now): array
    {
        $today = $now->setTimezone($player->timezone)->toDateString();
        $runRows = DB::table('training_runs')->where('player_id', $player->id)->orderByDesc('id')->limit(30)->get();
        $names = DB::table('exercises')->whereIn('code', $runRows->pluck('focus_code')->filter()->unique()->values())->pluck('name', 'code');
        $active = $runRows->firstWhere('ended_at', null)?->id;
        $runs = $days = $records = $milestones = $previous = $awards = [];
        foreach ($runRows as $row) {
            $start = CarbonImmutable::parse($row->started_at, 'UTC');
            $end = $row->ended_at ? CarbonImmutable::parse($row->ended_at, 'UTC') : null;
            $runs[$row->id] = [
                'id' => $row->id, 'date' => $row->local_date,
                'started_at' => $start->toIso8601String(), 'ended_at' => $end?->toIso8601String(),
                'seconds' => max(0, ($end ?? $now)->timestamp - $start->timestamp),
                'focus_name' => $names[$row->focus_code] ?? null,
            ] + WorkoutControl::state($row, $end ?? $now) + self::TOTALS;
        }
        $medals = new MedalCounters;
        foreach (self::entries($player) as $row) {
            $medals->record($row, $active);
            $date = $row->local_date;
            $run = $row->training_run_id;
            $days[$date] ??= ['date' => $date] + self::TOTALS;
            $strength = $row->category === 'strength';
            $kg = (float) $row->load * ($row->unit === 'lb' ? 0.45359237 : 1);
            $reps = (int) $row->reps;
            $minutes = (int) $row->minutes;
            $newBest = false;
            $entry = [
                'date' => $date, 'load' => (float) $row->load, 'unit' => $row->unit,
                'reps' => $reps, 'minutes' => $minutes, 'name' => $row->name,
            ];
            if ($row->kind !== 'warmup') {
                if ($active === null || $run !== $active) {
                    $previous[$row->code] = $entry;
                }
                $best = $records[$row->code] ?? null;
                $estimate = $kg > 0 && $reps > 0 && $reps <= 10
                    ? round($reps === 1 ? $kg : $kg * (1 + $reps / 30), 2) : null;
                $improved = ! $best || [round($kg, 4), $reps, $minutes] > [$best['kg'], $best['reps'], $best['minutes']];
                if ($improved) {
                    $newBest = $best !== null;
                    $records[$row->code] = $entry + ['kg' => round($kg, 4), 'code' => $row->code];
                    $milestones[] = $records[$row->code] + ['first' => ! $newBest];
                }
                $records[$row->code]['rm'] = max($best['rm'] ?? null, $estimate);
            }
            $xp = $row->mission ? 0 : TrainingProgress::activityXp($row->category, $minutes);
            if ($row->award !== null) {
                // The last surviving set owns the award, even when a mission spanned two visits.
                $awards[$row->mission] = [$date, $run, (int) $row->award];
            }
            $muscle = $strength ? trim(explode(',', $row->muscle_group)[0]) : $row->category;
            $targets = [&$days[$date]];
            if (isset($runs[$run])) {
                $targets[] = &$runs[$run];
            }
            foreach ($targets as &$summary) {
                $summary['sets'] += (int) $strength;
                $summary['minutes'] += $minutes;
                $summary['volume'] += $kg * $reps;
                $summary['xp'] += $xp;
                $summary['mobility'] += $row->category === 'mobility' ? $minutes : 0;
                $summary['records'] += (int) $newBest;
                $summary['muscles'][$muscle] = ($summary['muscles'][$muscle] ?? 0) + 1;
                $summary['exercises'][$row->code] = $row->name;
            }
            unset($summary, $targets);
        }
        foreach ($awards as [$date, $run, $award]) {
            $days[$date]['xp'] += $award;
            $days[$date]['missions']++;
            if (isset($runs[$run])) {
                $runs[$run]['xp'] += $award;
                $runs[$run]['missions']++;
            }
        }
        ksort($days);
        $format = function ($total) {
            $total['volume'] = round($total['volume'], 2);
            $total['exercises'] = array_values($total['exercises']);

            return $total;
        };

        return [
            'expires_at' => LocalDay::at($player->timezone, $now)->expiresAt->toIso8601String(),
            'local_date' => $today, 'server_time' => $now->toIso8601String(),
            'medal_counts' => $medals->summarize($days),
            'runs' => array_map($format, array_values($runs)),
            'milestones' => array_reverse($milestones),
            'records' => array_values($records), 'previous' => $previous,
            'days' => array_map($format, array_values($days)),
        ];
    }
}
