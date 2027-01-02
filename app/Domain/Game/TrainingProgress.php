<?php

namespace App\Domain\Game;

use App\Models\Player;
use App\Models\XpTransaction;
use Illuminate\Support\Facades\DB;

class TrainingProgress
{
    public static function activityXp(string $category, int $minutes): int
    {
        return $category === 'strength' ? 10 : min(60, max(0, $minutes));
    }

    public static function stats(Player $player): array
    {
        $transactions = XpTransaction::whereHas('playerMission', fn ($query) => $query->where('player_id', $player->id));
        $total = (int) (clone $transactions)->sum('xp_delta');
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
        // Mission minutes contribute to attributes, never to extra-activity XP.
        $recorded = DB::table('player_missions as m')
            ->join('workout_sessions as w', 'w.player_mission_id', '=', 'm.id')
            ->join('exercise_sets as s', 's.workout_session_id', '=', 'w.id')
            ->where('m.player_id', $player->id);
        $byCategory = (clone $recorded)->join('exercises as e', 'e.id', '=', 'm.exercise_id')
            ->groupBy('e.category')->selectRaw('e.category, SUM(s.minutes) as minutes, COUNT(*) as entries')->get();
        $missionSets = 0;
        foreach ($byCategory as $row) {
            if ($row->category === 'strength') {
                $missionSets = (int) $row->entries;
            } else {
                $minutes[$row->category] = (int) ($minutes[$row->category] ?? 0) + (int) $row->minutes;
            }
        }
        $extraSets = (int) ($totals->get('strength')->entries ?? 0);
        $completed = $player->missions()->where('status', 'completed');
        $dates = $recorded->distinct()->pluck('m.local_date')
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
            'strength_sets' => $missionSets + $extraSets,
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
                $level === 50 => 'Leyenda',
                $level >= 25 => 'Élite',
                $level >= 10 => 'Campeón',
                $level >= 5 => 'Veterano',
                $level >= 3 => 'Atleta',
                default => 'Aprendiz',
            },
        ];
    }

    private const TRACKS = [
        // Code, title, requirement, collection, counter, threshold.
        ['first_avatar', 'El comienzo', 'Crea tu primer avatar.', 'Trayectoria', 'avatar', 1],
        ['first_cardio', 'En marcha', 'Registra tu primer minuto de cardio.', 'Movimiento', 'cardio_minutes', 1],
        ['first_mobility', 'Sin rigidez', 'Registra tu primer minuto de movilidad.', 'Movimiento', 'mobility_minutes', 1],
        ['first_agility', 'Reflejos', 'Registra tu primer minuto de agilidad.', 'Movimiento', 'agility_minutes', 1],
        ['three_missions', 'Triple desafío', 'Completa 3 misiones.', 'Misiones', 'completed_missions', 3],
        ['ten_missions', 'Voluntad de hierro', 'Completa 10 misiones.', 'Misiones', 'completed_missions', 10],
        ['three_days', 'Disciplina', 'Entrena en 3 días distintos.', 'Constancia', 'consistency', 3],
        ['seven_days', 'Paso firme', 'Entrena en 7 días distintos.', 'Constancia', 'consistency', 7],
        ['cardio_60', 'Motor en marcha', 'Acumula 60 minutos de cardio.', 'Movimiento', 'cardio_minutes', 60],
        ['level_5', 'Veterano', 'Alcanza el nivel 5.', 'Trayectoria', 'level', 5],
        ['level_10', 'Campeón', 'Alcanza el nivel 10.', 'Trayectoria', 'level', 10],
        ['level_25', 'Élite', 'Alcanza el nivel 25.', 'Trayectoria', 'level', 25],
        ['level_50', 'Leyenda', 'Alcanza el nivel máximo de 50.', 'Trayectoria', 'level', 50],
        ['sets_15', 'Forja', 'Registra 15 series de fuerza.', 'Fuerza', 'strength_sets', 15],
        ['sets_50', 'Titán', 'Registra 50 series de fuerza.', 'Fuerza', 'strength_sets', 50],
        ['sets_150', 'Coloso', 'Registra 150 series de fuerza.', 'Fuerza', 'strength_sets', 150],
        ['missions_50', 'Imparable', 'Completa 50 misiones.', 'Misiones', 'completed_missions', 50],
        ['days_30', 'Ritmo propio', 'Entrena en 30 días distintos.', 'Constancia', 'consistency', 30],
        ['mobility_60', 'Fluidez', 'Acumula 60 minutos de movilidad.', 'Movimiento', 'mobility_minutes', 60],
        ['agility_60', 'Relámpago', 'Acumula 60 minutos de agilidad.', 'Movimiento', 'agility_minutes', 60],
    ];

    public static function badgeNames(): array
    {
        return array_column(self::TRACKS, 1, 0);
    }

    public static function awardAvatar(Player $player): void
    {
        DB::table('player_badges')->insertOrIgnore([
            'player_id' => $player->id, 'code' => 'first_avatar', 'earned_at' => now(),
        ]);
    }

    public static function newBadges(Player $player, array $stats): array
    {
        return array_column(array_filter(self::syncBadges($player, $stats), fn ($badge) => $badge['new']), 'name');
    }

    public static function syncBadges(Player $player, array $stats, bool $correct = false): array
    {
        $stats['avatar'] = 1;
        $badges = DB::table('player_badges')->where('player_id', $player->id);
        $earned = (clone $badges)->pluck('earned_at', 'code');
        $result = [];
        foreach (self::TRACKS as [$code, $name, $criterion, $group, $counter, $target]) {
            $current = min($target, $stats[$counter]);
            $eligible = $current >= $target;
            $at = $earned->get($code);
            $new = false;
            if ($correct && ! $eligible && $at !== null) {
                (clone $badges)->where('code', $code)->delete();
                $at = null;
            }
            if ($eligible && $at === null) {
                $at = now()->toDateTimeString();
                $new = (bool) DB::table('player_badges')->insertOrIgnore([
                    'player_id' => $player->id, 'code' => $code, 'earned_at' => $at,
                ]);
            }
            $result[] = compact('code', 'name', 'criterion', 'group', 'current', 'target', 'new') + [
                'unlocked' => $at !== null, 'earned_at' => $at,
            ];
        }

        return $result;
    }
}
