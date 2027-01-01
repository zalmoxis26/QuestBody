<?php

namespace App\Domain\Game;

use App\Models\Player;
use App\Models\XpTransaction;
use Illuminate\Support\Facades\DB;

class TrainingProgress
{
    public static function stats(Player $player): array
    {
        $transactions = XpTransaction::whereHas('playerMission', fn ($query) => $query->where('player_id', $player->id));
        $total = (int) (clone $transactions)->sum('xp_delta');
        $remaining = $total;
        $level = 1;
        $cost = 100;
        while ($remaining >= $cost) {
            $remaining -= $cost;
            $level++;
            $cost += 50;
        }

        $minutes = DB::table('player_activities')->where('player_id', $player->id)
            ->selectRaw('category, SUM(minutes) as total')->groupBy('category')->pluck('total', 'category');
        $completed = $player->missions()->where('status', 'completed');
        $dates = (clone $completed)->select('local_date')->toBase()->pluck('local_date')
            ->merge(DB::table('player_activities')->where('player_id', $player->id)->pluck('local_date'))
            ->unique()->count();

        return [
            'total_xp' => $total,
            'level' => $level,
            'level_xp' => $remaining,
            'next_level_cost' => $cost,
            'strength' => (int) $transactions->sum('strength_delta'),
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
    public static function syncBadges(Player $player, array $stats): array
    {
        $definitions = self::milestones($stats);
        $earned = DB::table('player_badges')->where('player_id', $player->id)->pluck('earned_at', 'code');
        foreach ($definitions as [$code, $name, $criterion, $eligible]) {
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
