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
            ->where('a.player_id', $player->id)->orderByDesc('a.id')->limit(20)
            ->get(['a.id', 'a.local_date', 'a.minutes', 'a.category', 'e.name']);

        return response()->json([
            'week' => $this->orderedWeek($player->weekly_routine ?? $default),
            'default_week' => $default,
            'weekday' => $now->isoWeekday(),
            'local_date' => $now->toDateString(),
            'catalog' => $catalog,
            'activities' => $history,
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

    public function activity(Request $request): JsonResponse
    {
        $data = $request->validate([
            'request_id' => ['required', 'uuid'],
            'exercise_code' => ['required', 'string', 'max:100', 'exists:exercises,code'],
            'minutes' => ['required', 'integer', 'min:1', 'max:240'],
        ]);
        abort_if(array_diff(array_keys($request->all()), array_keys($data)) !== [], 422, 'Campos no permitidos.');

        return DB::transaction(function () use ($request, $data): JsonResponse {
            $player = $this->player($request, true);
            $exercise = Exercise::where('code', $data['exercise_code'])->firstOrFail();
            abort_unless(in_array($exercise->category, ['cardio', 'mobility', 'agility'], true), 422, 'Este ejercicio se registra por series, no por minutos.');
            $existing = DB::table('player_activities')->where('player_id', $player->id)
                ->where('request_id', $data['request_id'])->first();
            if ($existing) {
                abort_unless((int) $existing->exercise_id === (int) $exercise->id && (int) $existing->minutes === (int) $data['minutes'], 409, 'El intento contiene valores distintos.');

                return response()->json(['replayed' => true, 'progress' => TrainingProgress::stats($player)]);
            }
            $now = CarbonImmutable::now('UTC');
            DB::table('player_activities')->insert([
                'player_id' => $player->id,
                'exercise_id' => $exercise->id,
                'request_id' => $data['request_id'],
                'local_date' => $now->setTimezone($player->timezone)->toDateString(),
                'category' => $exercise->category,
                'minutes' => (int) $data['minutes'],
                'recorded_at' => $now,
            ]);
            $stats = TrainingProgress::stats($player);
            TrainingProgress::syncBadges($player, $stats);

            return response()->json(['replayed' => false, 'progress' => $stats], 201);
        });
    }
}
