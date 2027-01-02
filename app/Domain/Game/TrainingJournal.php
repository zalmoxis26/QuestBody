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

    private static function entries(Player $player, ?int $exerciseId = null, bool $latestFirst = false)
    {
        $fields = 'e.code, e.name, e.category, e.muscle_group, e.equipment, e.owner_id, s.rpe, s.rir, s.id, s.reps, s.load, s.unit,
            s.minutes, s.kind, s.training_run_id, s.recorded_at';
        $sets = DB::table('exercise_sets as s')
            ->join('workout_sessions as w', 'w.id', '=', 's.workout_session_id')
            ->join('player_missions as m', 'm.id', '=', 'w.player_mission_id')
            ->join('exercises as e', 'e.id', '=', 'm.exercise_id')
            ->leftJoin('xp_transactions as x', 'x.player_mission_id', '=', 'm.id')
            ->where('m.player_id', $player->id)
            ->selectRaw($fields.', DATE(m.local_date) as local_date, m.id as mission, x.xp_delta as award, w.id as session_id, 0 as is_routine');
        $extras = DB::table('player_activities as s')->join('exercises as e', 'e.id', '=', 's.exercise_id')
            ->where('s.player_id', $player->id)->whereNull('s.deleted_at')
            ->selectRaw($fields.', DATE(s.local_date) as local_date, NULL as mission, NULL as award, NULL as session_id, s.is_routine');

        if ($exerciseId !== null) {
            $sets->where('e.id', $exerciseId);
            $extras->where('e.id', $exerciseId);
        }
        $direction = $latestFirst ? 'desc' : 'asc';

        return $sets->unionAll($extras)->orderBy('recorded_at', $direction)
            ->orderBy('id', $direction)->orderBy('mission', $direction)->cursor();
    }

    /**
     * Compact history for the weekly planner: all dates this week and the most
     * recent earlier date for each visible exercise. No per-set history limit.
     */
    public static function routineHistory(Player $player, CarbonImmutable $now, array $visibleCodes): array
    {
        $today = $now->toDateString();
        $weekStart = $now->startOfWeek(\Carbon\CarbonInterface::MONDAY)->toDateString();
        $sets = DB::table('exercise_sets as s')
            ->join('workout_sessions as w', 'w.id', '=', 's.workout_session_id')
            ->join('player_missions as m', 'm.id', '=', 'w.player_mission_id')
            ->join('exercises as e', 'e.id', '=', 'm.exercise_id')
            ->where('m.player_id', $player->id)->where('m.local_date', '<=', $today)
            ->where('s.kind', '!=', 'warmup')
            ->selectRaw('e.code, DATE(m.local_date) as local_date, s.recorded_at');
        $extras = DB::table('player_activities as s')
            ->join('exercises as e', 'e.id', '=', 's.exercise_id')
            ->where('s.player_id', $player->id)->whereNull('s.deleted_at')
            ->where('s.local_date', '<=', $today)->where('s.kind', '!=', 'warmup')
            ->selectRaw('e.code, DATE(s.local_date) as local_date, s.recorded_at');

        $days = $older = [];
        $visible = array_fill_keys($visibleCodes, true);
        $rows = DB::query()->fromSub($sets->unionAll($extras), 'entries')
            ->selectRaw('code, local_date, MIN(recorded_at) as first_entry')
            ->groupBy('code', 'local_date')
            ->orderByDesc('local_date')->orderBy('first_entry')->orderBy('code')->cursor();
        foreach ($rows as $row) {
            if (! isset($visible[$row->code])) {
                continue;
            }
            if ($row->local_date < $weekStart) {
                if (isset($older[$row->code])) {
                    continue;
                }
                $older[$row->code] = true;
            }
            $days[$row->local_date][] = $row->code;
        }

        $history = [];
        foreach ($days as $date => $codes) {
            $history[] = ['date' => $date, 'codes' => $codes];
        }

        return $history;
    }

    /** Keep the latest earlier visit intact, including every set and its original unit. */
    public static function exerciseHistory(Player $player, int $exerciseId, CarbonImmutable $now): array
    {
        $date = $now->setTimezone($player->timezone)->toDateString();
        $active = LogEntry::activeRun($player);
        $previous = null;
        $lastGroup = null;
        $today = $current = [];
        foreach (self::entries($player, $exerciseId, true) as $row) {
            $run = $row->training_run_id === null ? null : (int) $row->training_run_id;
            $isCurrent = $active !== null && $run === $active;
            $entry = [
                'id' => (int) $row->id,
                'source' => $row->mission === null ? ($row->is_routine ? 'routine' : 'extra') : 'mission',
                'session_id' => $row->session_id === null ? null : (int) $row->session_id,
                'date' => $row->local_date,
                'load' => $row->load === null ? null : (float) $row->load,
                'reps' => $row->reps === null ? null : (int) $row->reps,
                'unit' => $row->unit,
                'minutes' => (int) $row->minutes,
                'kind' => $row->kind,
                'rpe' => $row->rpe === null ? null : (int) $row->rpe,
                'rir' => $row->rir === null ? null : (int) $row->rir,
            ];
            if ($row->local_date === $date) {
                $today[] = $entry;
            }
            if ($isCurrent) {
                $current[] = $entry;

                continue;
            }
            // Older unlinked records are grouped by local day; a run can span midnight.
            $group = $run === null ? 'date:'.$row->local_date : 'run:'.$run;
            if ($previous === null) {
                $lastGroup = $group;
                $previous = ['date' => $row->local_date, 'run_id' => $run, 'entries' => []];
            }
            if ($group === $lastGroup) {
                $previous['entries'][] = $entry;
            }
        }
        if ($previous !== null) {
            $previous['entries'] = array_reverse($previous['entries']);
        }

        return [
            'local_date' => $date, 'run_id' => $active,
            'previous' => $previous, 'today' => array_reverse($today), 'current' => array_reverse($current),
        ];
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
