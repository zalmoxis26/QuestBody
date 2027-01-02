<?php

namespace App\Domain\Game;

use Illuminate\Support\Str;

/** Accumulate from the same valid sets and activities that feed the journal, including older sessions. */
final class MedalCounters
{
    private array $totals = [];
    private array $distinct = [];
    private array $types = [];

    private function add(string $key, int $amount = 1): void
    {
        $this->totals[$key] = ($this->totals[$key] ?? 0) + $amount;
    }

    private function unique(string $key, string|int $value): void
    {
        $this->distinct[$key][$value] = true;
    }

    private static function classify(object $row): array
    {
        $text = strtolower(Str::ascii($row->equipment));
        $equipment = match (true) {
            (bool) preg_match('/maquina|polea|smith|pec deck|prensa|caminadora|eliptica|remadora|air bike|bicicleta estatica|bicicleta reclinada|escaladora/', $text) => 'machine',
            (bool) preg_match('/banda|elastico/', $text) => 'bands',
            (bool) preg_match('/mancuerna|pesa rusa|kettlebell|barra(?!s? (fija|paralela))|\bdisco\b/', $text) => 'free',
            (bool) preg_match('/peso corporal|sin equipo|ninguno|barra fija|paralela|suspension|banco|colchoneta|pared|apoyo|cajon|plataforma|silla romana|soportes|espacio/', $text) => 'bodyweight',
            default => 'other',
        };
        $muscle = strtolower(Str::ascii(explode(',', $row->muscle_group)[0]));
        $group = match (true) {
            str_contains($muscle, 'pecho') => 'chest',
            str_contains($muscle, 'espalda') => 'back',
            (bool) preg_match('/biceps|triceps|antebrazo|brazo/', $muscle) => 'arms',
            str_contains($muscle, 'hombro') => 'shoulders',
            (bool) preg_match('/abdomen|core/', $muscle) => 'core',
            default => 'legs',
        };

        return [$equipment, $group, $text];
    }

    public function record(object $row, ?int $active): void
    {
        $strength = $row->category === 'strength';
        $this->unique('variety', $row->code);
        $this->unique($row->category.'_days', $row->local_date);
        if ($row->training_run_id && $row->training_run_id != $active) {
            $this->unique('finished', $row->training_run_id);
        }
        if ($row->mission && $row->award !== null) {
            $this->unique($row->category.'_wins', $row->mission);
            $this->unique('mission_variety', $row->code);
        }
        if ($row->owner_id !== null) {
            $this->unique('originals', $row->code);
        }
        if (! $row->mission) {
            $this->add('extras');
        }
        if ($row->rpe !== null) {
            $this->add('rpe');
        }
        if ($row->rir !== null) {
            $this->add('rir');
        }
        if (! $strength) {
            $this->add('timed', (int) $row->minutes);
            $this->add('timed_entries');

            return;
        }
        $this->add('reps', (int) $row->reps);
        $this->add($row->kind);
        if (in_array($row->kind, ['superset_a', 'superset_b'], true)) {
            $this->add('supersets');
        }
        [$equipment, $group, $text] = $this->types[$row->code] ??= self::classify($row);
        $this->add($equipment);
        $this->add($group);
        $this->unique('variety_'.$group, $row->code);
        if (str_contains($text, 'mancuerna')) {
            $this->add('dumbbells');
        }
        if (str_contains($text, 'polea')) {
            $this->add('cables');
        }
        if ($equipment === 'free' && str_contains($text, 'barra')) {
            $this->add('barbell');
        }
    }

    public function summarize(array $days): array
    {
        foreach ($days as $day) {
            $date = $day['date'];
            $this->unique('months', substr($date, 0, 7));
            $this->unique('weeks', (new \DateTimeImmutable($date))->format('o-W'));
            if ($day['missions'] === 3) {
                $this->add('perfect');
            }
            if ($day['missions'] > 0) {
                $this->add('quest_days');
            }
            if ($day['minutes'] && $day['sets']) {
                $this->add('mixed_days');
            }
            if (count($day['exercises']) >= 3) {
                $this->add('varied_days');
            }
            if ($day['records']) {
                $this->add('record_days');
            }
            if ($day['xp'] >= 100) {
                $this->add('century');
            }
        }
        foreach ($this->distinct as $key => $values) {
            $this->totals[$key] = count($values);
        }
        $this->totals['records'] = array_sum(array_column($days, 'records'));
        $this->totals['volume'] = (int) floor(array_sum(array_column($days, 'volume')));

        return $this->totals;
    }
}
