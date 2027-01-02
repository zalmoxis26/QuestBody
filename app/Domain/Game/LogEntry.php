<?php

namespace App\Domain\Game;

use App\Models\Player;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class LogEntry
{
    public const FIELDS = ['minutes', 'reps', 'load', 'unit', 'kind', 'rpe', 'rir'];

    public static function validate(Request $request, array $rules = []): array
    {
        $data = $request->validate($rules + [
            'minutes' => ['sometimes', 'integer', 'min:1', 'max:240'],
            'reps' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'load' => ['sometimes', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999.99'],
            'unit' => ['sometimes', 'in:kg,lb'],
            'kind' => ['sometimes', 'in:normal,warmup,superset_a,superset_b,drop'],
            'rpe' => ['nullable', 'integer', 'between:1,10'],
            'rir' => ['nullable', 'integer', 'between:0,10'],
        ]);
        abort_if(array_diff(array_keys($request->all()), array_keys($data)) !== [], 422, 'Campos no permitidos.');

        return $data;
    }

    public static function values(array $data, bool $timed, bool $mission): array
    {
        $kind = $data['kind'] ?? 'normal';
        abort_unless($timed
            ? isset($data['minutes']) && ! array_intersect(['reps', 'load', 'unit', 'rir'], array_keys($data)) && $kind === 'normal'
            : ! isset($data['minutes']) && isset($data['reps'], $data['load'], $data['unit'])
                && (! $mission || $kind !== 'warmup'), 422);

        return [
            'minutes' => $timed ? (int) $data['minutes'] : ($mission ? null : 0),
            'reps' => $timed ? null : (int) $data['reps'],
            'load' => $timed ? null : number_format((float) $data['load'], 2, '.', ''),
            'unit' => $data['unit'] ?? null,
            'kind' => $kind,
            'rpe' => isset($data['rpe']) ? (int) $data['rpe'] : null,
            'rir' => isset($data['rir']) ? (int) $data['rir'] : null,
        ];
    }

    public static function activeRun(Player $player): ?int
    {
        $id = DB::table('training_runs')->where('player_id', $player->id)->whereNull('ended_at')->value('id');

        return $id === null ? null : (int) $id;
    }

    public static function activeDays(array $week): array
    {
        return array_map(fn ($d) => $d + 1, array_values(array_keys(array_filter($week))));
    }
}
