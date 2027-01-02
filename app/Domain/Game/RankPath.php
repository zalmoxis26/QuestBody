<?php

namespace App\Domain\Game;

final class RankPath
{
    // The existing thresholds stay aligned with the level curve. XP continues beyond level 50.
    public const RANKS = [
        ['rookie', 'Aprendiz', 'Común', 1, 'sprout', 'Primer brote'],
        ['athlete', 'Atleta', 'Común', 3, 'sprint', 'Estela veloz'],
        ['veteran', 'Veterano', 'Raro', 5, 'bastion', 'Bastión'],
        ['champion', 'Campeón', 'Raro', 10, 'laurel', 'Laurel real'],
        ['elite', 'Élite', 'Épico', 25, 'seraph', 'Serafín'],
        ['legend', 'Leyenda', 'Legendario', 50, 'eternity', 'Eternidad'],
    ];

    private const GRADES = ['I', 'II', 'III', 'IV', 'V'];

    public static function thresholds(int $index): array
    {
        $level = self::RANKS[$index][3];
        $start = 25 * ($level - 1) * ($level + 2);
        $next = self::RANKS[$index + 1][3] ?? null;
        $step = $next ? intdiv(25 * ($next - 1) * ($next + 2) - $start, 5) : intdiv(100000 - $start, 4);

        return array_map(fn ($i) => $start + $step * $i, range(0, 4));
    }

    public static function summary(int $xp): array
    {
        $rows = [];
        $current = 0;
        foreach (self::RANKS as $i => [$code, $name, $rarity, $level, $frame, $reward]) {
            $goals = self::thresholds($i);
            $grade = count(array_filter($goals, fn ($goal) => $xp >= $goal));
            if ($grade) {
                $current = $i;
            }
            $label = $grade ? $name.' '.self::GRADES[$grade - 1] : $name;
            $rows[] = compact('code', 'name', 'label', 'rarity', 'level', 'frame', 'reward', 'goals', 'grade');
        }
        $row = $rows[$current];
        $grade = $row['grade'];
        $next = $grade < 5 ? $row['name'].' '.self::GRADES[$grade] :
            (isset($rows[$current + 1]) ? $rows[$current + 1]['name'].' I' : null);

        return [
            'rows' => $rows, 'current' => $current, 'xp' => $xp, 'label' => $row['label'],
            'next' => $next, 'target' => $row['goals'][$grade] ?? $rows[$current + 1]['goals'][0] ?? null,
        ];
    }
}
