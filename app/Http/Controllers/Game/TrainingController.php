<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\TrainingProgress;
use App\Http\Controllers\Controller;
use App\Models\Exercise;
use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TrainingController extends Controller
{
    private const DEFAULT_WEEK = [
        ['pendulum_squat', 'chest_press', 'seated_row'],
        [],
        ['leg_press', 'lat_pulldown', 'dumbbell_curl'],
        [],
        ['chest_press', 'seated_row', 'leg_curl'],
        ['walking', 'hip_mobility'],
        [],
    ];

    private function player(Request $request, bool $lock = false): Player
    {
        $query = $request->user()->player();
        if ($lock) {
            $query->lockForUpdate();
        }
        $player = $query->first();
        abort_unless($player && $player->avatar()->exists(), 409, 'Completa tu perfil y avatar primero.');

        return $player;
    }

    private function orderedWeek(array $week): array
    {
        // Laravel's wildcard validator may reconstruct non-empty days after empty ones.
        // Preserve ISO weekday indices and serialize as JSON lists, not objects.
        ksort($week, SORT_NUMERIC);

        return array_values(array_map(function (array $day): array {
            ksort($day, SORT_NUMERIC);

            return array_values($day);
        }, $week));
    }

    public function index(Request $request): JsonResponse
    {
        $player = $this->player($request);
        $catalog = Exercise::orderBy('category')->orderBy('name')->get([
            'code', 'name', 'instructions', 'equipment', 'muscle_group', 'category',
            'tips', 'alternative', 'image_key', 'image_alt',
        ]);
        $codes = $catalog->pluck('code')->all();
        $default = array_map(fn ($day) => array_values(array_intersect($day, $codes)), self::DEFAULT_WEEK);
        $now = CarbonImmutable::now($player->timezone);
        $history = DB::table('player_activities as a')->join('exercises as e', 'e.id', '=', 'a.exercise_id')
            ->where('a.player_id', $player->id)->whereNull('a.deleted_at')
            ->orderByDesc('a.id')->limit(100)
            ->get(['a.id', 'a.local_date', 'a.minutes', 'a.reps', 'a.load', 'a.unit', 'a.category', 'e.code as exercise_code', 'e.name'])
            ->map(function ($activity) {
                $activity->xp = TrainingProgress::activityXp($activity->category, (int) $activity->minutes);

                return $activity;
            });
        $today = DB::table('player_daily_exercises as d')->join('exercises as e', 'e.id', '=', 'd.exercise_id')
            ->where('d.player_id', $player->id)->where('d.local_date', $now->toDateString())->orderBy('d.id')->pluck('e.code')->all();

        return response()->json([
            'week' => $this->orderedWeek($player->weekly_routine ?? $default),
            'default_week' => $default,
            'weekday' => $now->isoWeekday(),
            'local_date' => $now->toDateString(),
            'catalog' => $catalog,
            'activities' => $history,
            'today' => $today,
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'week' => ['required', 'array', 'list', 'size:7'],
            'week.*' => ['present', 'array', 'list', 'max:10'],
            'week.*.*' => ['required', 'string', 'max:100', 'exists:exercises,code'],
        ]);
        abort_if(array_diff(array_keys($request->all()), ['week']) !== [], 422, 'Campos no permitidos.');
        $data['week'] = $this->orderedWeek($data['week']);
        foreach ($data['week'] as $day) {
            if (count($day) !== count(array_unique($day))) {
                throw ValidationException::withMessages(['week' => 'No repitas un ejercicio en el mismo día.']);
            }
        }
        DB::transaction(function () use ($request, $data): void {
            $player = $this->player($request, true);
            $player->forceFill(['weekly_routine' => $data['week']])->save();
        });

        return response()->json(['week' => $data['week']]);
    }

    public function saveToday(Request $request): JsonResponse
    {
        $data = $request->validate([
            'exercises' => ['present', 'array', 'list', 'max:30'],
            'exercises.*' => ['required', 'string', 'distinct', 'exists:exercises,code'],
        ]);
        abort_if(array_diff(array_keys($request->all()), ['exercises']) !== [], 422, 'Campos no permitidos.');

        return DB::transaction(function () use ($request, $data): JsonResponse {
            $player = $this->player($request, true);
            $date = CarbonImmutable::now($player->timezone)->toDateString();
            $codes = array_values($data['exercises']);
            $ids = Exercise::whereIn('code', $codes)->pluck('id', 'code');
            DB::table('player_daily_exercises')->where('player_id', $player->id)->where('local_date', $date)->delete();
            foreach ($codes as $code) {
                DB::table('player_daily_exercises')->insert([
                    'player_id' => $player->id, 'local_date' => $date, 'exercise_id' => $ids[$code],
                ]);
            }

            return response()->json(['today' => $codes, 'local_date' => $date]);
        });
    }

    public function activity(Request $request): JsonResponse
    {
        $data = $request->validate([
            'request_id' => ['required', 'uuid'],
            'exercise_code' => ['required', 'string', 'max:100', 'exists:exercises,code'],
            'minutes' => ['sometimes', 'integer', 'min:1', 'max:240'],
            'reps' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'load' => ['sometimes', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999.99'],
            'unit' => ['sometimes', 'in:kg,lb'],
        ]);
        abort_if(array_diff(array_keys($request->all()), array_keys($data)) !== [], 422, 'Campos no permitidos.');

        return DB::transaction(function () use ($request, $data): JsonResponse {
            $player = $this->player($request, true);
            $exercise = Exercise::where('code', $data['exercise_code'])->firstOrFail();
            $strength = $exercise->category === 'strength';
            abort_unless($strength || in_array($exercise->category, ['cardio', 'mobility', 'agility'], true), 422);
            abort_unless($strength
                ? isset($data['reps'], $data['load'], $data['unit']) && ! isset($data['minutes'])
                : isset($data['minutes']) && ! isset($data['reps']) && ! isset($data['load']) && ! isset($data['unit']), 422, 'Datos de actividad incorrectos.');

            $minutes = $strength ? 0 : (int) $data['minutes'];
            $reps = $strength ? (int) $data['reps'] : null;
            $load = $strength ? number_format((float) $data['load'], 2, '.', '') : null;
            $unit = $strength ? $data['unit'] : null;
            $existing = DB::table('player_activities')->where('player_id', $player->id)
                ->where('request_id', $data['request_id'])->first();
            if ($existing) {
                abort_unless(! $existing->deleted_at && (int) $existing->exercise_id === (int) $exercise->id
                    && (int) $existing->minutes === $minutes
                    && ($existing->reps === null ? null : (int) $existing->reps) === $reps
                    && ($existing->load === null ? null : number_format((float) $existing->load, 2, '.', '')) === $load
                    && $existing->unit === $unit, 409, 'El intento ya fue eliminado o contiene valores distintos.');

                return response()->json(['replayed' => true, 'xp_delta' => 0, 'progress' => TrainingProgress::stats($player)]);
            }
            $now = CarbonImmutable::now('UTC');
            $date = $now->setTimezone($player->timezone)->toDateString();
            DB::table('player_activities')->insert([
                'player_id' => $player->id,
                'exercise_id' => $exercise->id,
                'request_id' => $data['request_id'],
                'local_date' => $date,
                'category' => $exercise->category,
                'minutes' => $minutes,
                'reps' => $reps,
                'load' => $load,
                'unit' => $unit,
                'recorded_at' => $now,
            ]);
            DB::table('player_daily_exercises')->insertOrIgnore([
                'player_id' => $player->id, 'local_date' => $date, 'exercise_id' => $exercise->id,
            ]);
            $stats = TrainingProgress::stats($player);
            TrainingProgress::syncBadges($player, $stats);

            return response()->json(['replayed' => false, 'xp_delta' => TrainingProgress::activityXp($exercise->category, $minutes), 'progress' => $stats], 201);
        });
    }

    public function removeActivity(Request $request, int $activity): JsonResponse
    {
        abort_if($request->all() !== [], 422, 'Campos no permitidos.');

        return DB::transaction(function () use ($request, $activity): JsonResponse {
            $player = $this->player($request, true);
            $record = DB::table('player_activities')->where('player_id', $player->id)->where('id', $activity)->first();
            abort_unless($record, 404);
            $delta = 0;
            if (! $record->deleted_at) {
                DB::table('player_activities')->where('id', $activity)->update(['deleted_at' => now()]);
                $delta = -TrainingProgress::activityXp($record->category, (int) $record->minutes);
            }
            $stats = TrainingProgress::stats($player);
            TrainingProgress::syncBadges($player, $stats, true);

            return response()->json(['xp_delta' => $delta, 'progress' => $stats]);
        });
    }
}
