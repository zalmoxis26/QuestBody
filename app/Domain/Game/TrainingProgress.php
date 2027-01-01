<?php

namespace App\Domain\Game;

use App\Models\Player;
use App\Models\XpTransaction;
use Illuminate\Support\Facades\DB;

class TrainingProgress
{
    // Daily missions award their full reward upon completion.
    public static function missionXp(int $reward, int $target, int $done): int
    {
        return $done >= $target && $target > 0 ? $reward : 0;
    }

    public static function activityXp(string $category, int $minutes): int
    {
        return $category === 'strength' ? 10 : min(60, max(0, $minutes));
    }

    public static function stats(Player $player): array
    {
        $transactions = XpTransaction::whereHas('playerMission', fn ($query) => $query->where('player_id', $player->id));
        $total = (int) (clone $transactions)->sum('xp_delta');
        $partial = DB::table('player_missions as m')
            ->join('workout_sessions as w', 'w.player_mission_id', '=', 'm.id')
            ->join('exercise_sets as s', 's.workout_session_id', '=', 'w.id')
            ->leftJoin('xp_transactions as x', 'x.player_mission_id', '=', 'm.id')
            ->where('m.player_id', $player->id)->whereNull('x.id')
            ->groupBy('m.id', 'm.xp_reward', 'm.target_sets')
            ->selectRaw('m.id, m.xp_reward, m.target_sets, COUNT(s.id) as sets_done')->get();
        $total += $partial->sum(fn ($m) => self::missionXp((int) $m->xp_reward, (int) $m->target_sets, (int) $m->sets_done));
        $activities = DB::table('player_activities')->where('player_id', $player->id)->whereNull('deleted_at');
        $totals = (clone $activities)->selectRaw('category, SUM(minutes) as minutes, COUNT(*) as entries')
            ->groupBy('category')->get()->keyBy('category');
        // For timed activities, points are based on duration with a per-record cap.
        $activityXp = (int) (clone $activities)->selectRaw("COALESCE(SUM(CASE WHEN category = 'strength' THEN 10 WHEN minutes > 60 THEN 60 ELSE minutes END), 0) as xp")->value('xp');
        $total += $activityXp;
        $remaining = $total;
        $level = 1;
        $cost = 100;
        while ($level < 50 && $remaining >= $cost) {
            $remaining -= $cost;
            $level++;
            $cost += 50;
        }

        $minutes = $totals->map(fn ($row) => (int) $row->minutes);
        $extraSets = (int) ($totals->get('strength')->entries ?? 0);
        $completed = $player->missions()->where('status', 'completed');
        $dates = DB::table('player_missions as m')->join('workout_sessions as w', 'w.player_mission_id', '=', 'm.id')
            ->join('exercise_sets as s', 's.workout_session_id', '=', 'w.id')
            ->where('m.player_id', $player->id)->distinct()->pluck('m.local_date')
            ->merge((clone $activities)->distinct()->pluck('local_date'))->unique()->count();

        if ($level === 50) {
            $remaining = $cost;
        }

        return [
            'total_xp' => $total,
            'level' => $level,
            'level_xp' => $remaining,
            'next_level_cost' => $cost,
            'strength' => (int) $transactions->sum('strength_delta') + intdiv($extraSets, 3),
            'extra_sets' => $extraSets,
            'activity_xp' => $activityXp,
            'resistance' => intdiv((int) ($minutes['cardio'] ?? 0), 10),
            'agility' => intdiv((int) ($minutes['agility'] ?? 0), 10),
            'flexibility' => intdiv((int) ($minutes['mobility'] ?? 0), 10),
            'consistency' => $dates,
            'cardio_minutes' => (int) ($minutes['cardio'] ?? 0),
            'agility_minutes' => (int) ($minutes['agility'] ?? 0),
            'mobility_minutes' => (int) ($minutes['mobility'] ?? 0),
            'completed_missions' => (clone $completed)->count(),
            'rank' => match (true) {
                $level >= 10 => 'Campeón',
                $level >= 5 => 'Veterano',
                $level >= 3 => 'Atleta',
                default => 'Aprendiz',
            },
        ];
    }

    private static function milestones(array $stats): array
    {
        return [
            ['first_avatar', 'El comienzo', 'Crea tu primer avatar.', true],
            ['first_cardio', 'En marcha', 'Registra tus primeros minutos de cardio.', $stats['cardio_minutes'] > 0],
            ['first_mobility', 'Sin rigidez', 'Registra una actividad de movilidad.', $stats['mobility_minutes'] > 0],
            ['first_agility', 'Reflejos', 'Registra una actividad de coordinación.', $stats['agility_minutes'] > 0],
            ['three_missions', 'Triple desafío', 'Completa 3 misiones diarias en total.', $stats['completed_missions'] >= 3],
            ['ten_missions', 'Voluntad de hierro', 'Completa 10 misiones en total.', $stats['completed_missions'] >= 10],
            ['three_days', 'Disciplina', 'Registra actividad en 3 días distintos.', $stats['consistency'] >= 3],
            ['seven_days', 'Paso firme', 'Registra actividad en 7 días distintos.', $stats['consistency'] >= 7],
            ['cardio_60', 'Motor en marcha', 'Acumula 60 minutos de cardio.', $stats['cardio_minutes'] >= 60],
            ['level_5', 'Veterano', 'Alcanza el nivel 5.', $stats['level'] >= 5],
            ['level_10', 'Campeón', 'Alcanza el nivel 10.', $stats['level'] >= 10],
        ];
    }

    public static function awardAvatar(Player $player): void
    {
        DB::table('player_badges')->insertOrIgnore([
            'player_id' => $player->id, 'code' => 'first_avatar', 'earned_at' => now(),
        ]);
    }

    /** Persist unlocks exactly once; callers must resolve the authenticated player. */
    public static function syncBadges(Player $player, array $stats, bool $correct = false): array
    {
        $definitions = self::milestones($stats);
        $earned = DB::table('player_badges')->where('player_id', $player->id)->pluck('earned_at', 'code');
        foreach ($definitions as [$code, $name, $criterion, $eligible]) {
            if ($correct && ! $eligible && $earned->has($code)) {
                DB::table('player_badges')->where('player_id', $player->id)->where('code', $code)->delete();
            }
            if ($eligible && ! $earned->has($code)) {
                DB::table('player_badges')->insertOrIgnore([
                    'player_id' => $player->id, 'code' => $code, 'earned_at' => now(),
                ]);
            }
        }
        $earned = DB::table('player_badges')->where('player_id', $player->id)->pluck('earned_at', 'code');

        return array_map(fn ($badge) => [
            'code' => $badge[0],
            'name' => $badge[1],
            'criterion' => $badge[2],
            'unlocked' => $earned->has($badge[0]),
            'earned_at' => $earned->get($badge[0]),
        ], $definitions);
    }
}
