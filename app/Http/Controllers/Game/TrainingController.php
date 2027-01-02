<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\Adventure;
use App\Domain\Game\DailyPlan;
use App\Domain\Game\RoutineCalendar;
use App\Domain\Game\LocalDay;
use App\Domain\Game\LogEntry;
use Illuminate\Support\Str;
use App\Domain\Game\TrainingProgress;
use App\Domain\Game\TrainingJournal;
use App\Domain\Game\WorkoutControl;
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

    public function index(Request $request): JsonResponse
    {
        $player = $this->player($request);
        $catalog = Exercise::visibleTo($player)->orderBy('category')->orderBy('name')->get([
            'code', 'name', 'instructions', 'equipment', 'muscle_group', 'category',
            'tips', 'alternative', 'image_key', 'image_alt',
        ]);
        $codes = $catalog->pluck('code')->all();
        $default = array_map(fn ($day) => array_values(array_intersect($day, $codes)), DailyPlan::DEFAULT_WEEK);
        $now = CarbonImmutable::now($player->timezone);
        $history = DB::table('player_activities as a')->join('exercises as e', 'e.id', '=', 'a.exercise_id')
            ->where('a.player_id', $player->id)->whereNull('a.deleted_at')
            ->orderByDesc('a.id')->limit(100)
            ->get(['a.id', 'a.is_routine', 'a.kind', 'a.rpe', 'a.rir', 'a.local_date', 'a.minutes', 'a.reps', 'a.load', 'a.unit', 'a.category', 'e.code as exercise_code', 'e.name'])
            ->map(function ($activity) {
                $activity->xp = TrainingProgress::activityXp($activity->category, (int) $activity->minutes);

                return $activity;
            });
        $today = DB::table('player_daily_exercises as d')->join('exercises as e', 'e.id', '=', 'd.exercise_id')
            ->where('d.player_id', $player->id)->where('d.local_date', $now->toDateString())->orderBy('d.id')->pluck('e.code')->all();

        return response()->json([
            'calendar' => RoutineCalendar::range($player, $now->startOfWeek(1), 7, $now->toDateString()),
            'week' => DailyPlan::orderedWeek($player->weekly_routine ?? $default),
            'default_week' => $default,
            'weekday' => $now->isoWeekday(),
            'local_date' => $now->toDateString(),
            'catalog' => $catalog,
            'activities' => $history,
            'routine_history' => TrainingJournal::routineHistory($player, $now, $codes),
            'has_custom_week' => $player->weekly_routine !== null,
            'today' => $today,
        ]);
    }

    public function calendar(Request $request): JsonResponse
    {
        $player = $this->player($request);
        $month = $request->validate(['month' => ['required', 'date_format:Y-m']])['month'];
        $now = CarbonImmutable::now($player->timezone);
        $start = CarbonImmutable::parse($month.'-01', $player->timezone);
        abort_unless($start->year >= 1970 && $start->year <= 9999, 422);

        return response()->json(['days' => RoutineCalendar::range($player, $start, $start->daysInMonth, $now->toDateString())])
            ->header('Cache-Control', 'private, no-store');
    }

    public function saveDate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'codes' => ['present', 'nullable', 'array', 'list', 'max:10'],
            'codes.*' => ['required', 'string', 'distinct:strict', 'max:100'],
        ]);

        return DB::transaction(function () use ($request, $data) {
            $player = $this->player($request, true);
            $today = LocalDay::at($player->timezone);
            $date = $data['date'];
            abort_if($date < $today->date, 422);
            $key = ['player_id' => $player->id, 'local_date' => $date];
            if ($data['codes'] === null) {
                DB::table('routine_dates')->where($key)->delete();
            } else {
                $this->visibleCodes($player, $data['codes']);
                DB::table('routine_dates')->updateOrInsert($key, ['codes' => json_encode($data['codes'])]);
            }
            if ($date === $today->date && $player->missions()->whereDate('local_date', $date)->exists()) {
                DailyPlan::sync($player, $today);
            }

            return response()->json(['date' => $date, 'codes' => RoutineCalendar::codes($player, $date)]);
        });
    }

    public function exerciseHistory(Request $request, string $code): JsonResponse
    {
        $player = $this->player($request);
        $exercise = Exercise::visibleTo($player)->where('code', $code)->first();
        abort_unless($exercise && $exercise->code === $code, 404);

        return response()->json(['exercise_code' => $exercise->code] + TrainingJournal::exerciseHistory($player, $exercise->id, CarbonImmutable::now('UTC')))
            ->header('Cache-Control', 'private, no-store');
    }

    public function createExercise(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'equipment' => ['required', 'string', 'max:80'],
            'category' => ['required', 'in:strength,cardio,mobility,agility'],
            'muscle_group' => ['required', 'string', 'max:70'],
            'instructions' => ['nullable', 'string', 'max:800'],
        ]);
        return DB::transaction(function () use ($request, $data) {
            $player = $this->player($request, true);
            $code = 'mine-'.Str::uuid();
            $exercise = new Exercise;
            $exercise->forceFill([
                ...$data, 'owner_id' => $player->id, 'code' => $code, 'image_key' => '', 'image_alt' => '',
                'instructions' => $data['instructions'] ?? 'Ejercicio personalizado.',
            ])->save();

            return response()->json(['code' => $code, 'first_addition' => Adventure::firstAddition($player)], 201);
        });
    }

    private function visibleCodes(Player $player, array $codes)
    {
        $ids = Exercise::visibleTo($player)->whereIn('code', $codes)->pluck('id', 'code');
        abort_if(array_diff($codes, $ids->keys()->all()), 422);

        return $ids;
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'week' => ['required', 'array', 'list', 'size:7'],
            'week.*' => ['present', 'array', 'list', 'max:10'],
            'week.*.*' => ['required', 'string', 'max:100'],
        ]);
        abort_if(array_diff(array_keys($request->all()), ['week']) !== [], 422, 'Campos no permitidos.');
        $data['week'] = DailyPlan::orderedWeek($data['week']);
        foreach ($data['week'] as $day) {
            if (count($day) !== count(array_unique($day))) {
                throw ValidationException::withMessages(['week' => 'No repitas un ejercicio en el mismo día.']);
            }
        }
        return DB::transaction(function () use ($request, $data) {
            $player = $this->player($request, true);
            $this->visibleCodes($player, array_merge(...$data['week']));
            $previous = $player->weekly_routine ?? DailyPlan::DEFAULT_WEEK;
            $added = [];
            foreach ($data['week'] as $index => $codes) {
                array_push($added, ...array_diff($codes, $previous[$index]));
            }
            $day = LocalDay::at($player->timezone);
            if (! DB::table('routine_revisions')->where('player_id', $player->id)->exists()) {
                DB::table('routine_revisions')->insert([
                    'player_id' => $player->id, 'local_date' => '1970-01-01', 'week' => json_encode($previous),
                    'active_days' => json_encode(LogEntry::activeDays($player->weekly_routine ?? DailyPlan::DEFAULT_WEEK)),
                ]);
            }
            DB::table('routine_revisions')->where('player_id', $player->id)->whereNull('week')
                ->update(['week' => json_encode($previous)]);
            DB::table('routine_revisions')->updateOrInsert(
                ['player_id' => $player->id, 'local_date' => $day->date],
                ['active_days' => json_encode(LogEntry::activeDays($data['week'])), 'week' => json_encode($data['week'])],
            );
            $player->forceFill(['weekly_routine' => $data['week']])->save();
            if ($player->missions()->whereDate('local_date', $day->date)->exists()) {
                DailyPlan::sync($player, $day);
            }

            return response()->json([
                'week' => $data['week'], 'added' => $added,
                'first_addition' => (bool) $added && Adventure::firstAddition($player),
            ]);
        });
    }

    public function saveToday(Request $request): JsonResponse
    {
        $data = $request->validate([
            'exercises' => ['present', 'array', 'list', 'max:30'],
            'exercises.*' => ['required', 'string', 'distinct'],
        ]);
        abort_if(array_diff(array_keys($request->all()), ['exercises']) !== [], 422, 'Campos no permitidos.');

        return DB::transaction(function () use ($request, $data): JsonResponse {
            $player = $this->player($request, true);
            $date = CarbonImmutable::now($player->timezone)->toDateString();
            $codes = array_values($data['exercises']);
            $ids = $this->visibleCodes($player, $codes);
            $existing = DB::table('player_daily_exercises')->where('player_id', $player->id)->where('local_date', $date);
            $old = (clone $existing)->pluck('exercise_id')->all();
            $added = array_values(array_filter($codes, fn ($code) => ! in_array($ids[$code], $old, true)));
            $existing->delete();
            foreach ($codes as $code) {
                DB::table('player_daily_exercises')->insert([
                    'player_id' => $player->id, 'local_date' => $date, 'exercise_id' => $ids[$code],
                ]);
            }

            return response()->json([
                'today' => $codes, 'local_date' => $date, 'added' => $added,
                'first_addition' => (bool) $added && Adventure::firstAddition($player),
            ]);
        });
    }

    public function activity(Request $request): JsonResponse
    {
        $data = LogEntry::validate($request, [
            'request_id' => ['required', 'uuid'],
            'exercise_code' => ['required', 'string', 'max:100'],
            'training_run_id' => ['sometimes', 'integer', 'min:1'],
            'routine_date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        return DB::transaction(function () use ($request, $data): JsonResponse {
            $player = $this->player($request, true);
            $exercise = Exercise::visibleTo($player)->where('code', $data['exercise_code'])->first();
            abort_unless($exercise && $exercise->code === $data['exercise_code'], 422);
            $values = LogEntry::values($data, $exercise->category !== 'strength', false);
            $existing = DB::table('player_activities')->where('player_id', $player->id)
                ->where('request_id', $data['request_id'])->first();
            $routine = isset($data['routine_date']);
            if ($existing) {
                abort_if((bool) $existing->is_routine !== $routine || ($routine && $existing->local_date !== $data['routine_date']), 409);
                abort_unless(! $existing->deleted_at && (int) $existing->exercise_id === (int) $exercise->id, 409);
                abort_if(isset($data['training_run_id']) && (int) $existing->training_run_id !== (int) $data['training_run_id'], 409);
                foreach ($values as $field => $value) {
                    abort_if(($existing->$field === null) !== ($value === null) || $existing->$field != $value, 409);
                }

                return response()->json(['replayed' => true, 'xp_delta' => 0, 'progress' => TrainingProgress::stats($player)]);
            }
            $now = CarbonImmutable::now('UTC');
            $date = $now->setTimezone($player->timezone)->toDateString();
            $runId = LogEntry::activeRun($player);
            abort_if(isset($data['training_run_id']) && $runId !== (int) $data['training_run_id'], 409, 'La sesión de entrenamiento cambió.');
            if ($routine) {
                abort_unless(isset($data['training_run_id']) && $data['routine_date'] === $date
                    && in_array($exercise->code, RoutineCalendar::codes($player, $date), true), 409);
            }
            DB::table('player_activities')->insert([
                'is_routine' => $routine,
                'player_id' => $player->id,
                'exercise_id' => $exercise->id,
                'request_id' => $data['request_id'],
                'local_date' => $date,
                'category' => $exercise->category,
                ...$values,
                'training_run_id' => $runId,
                'recorded_at' => $now,
            ]);
            WorkoutControl::recorded($player, $exercise, $routine ? 'routine' : 'extra', $values['kind'], $now);
            if (! $routine) {
                DB::table('player_daily_exercises')->insertOrIgnore([
                    'player_id' => $player->id, 'local_date' => $date, 'exercise_id' => $exercise->id,
                ]);
            }
            $stats = TrainingProgress::stats($player);
            $unlocks = TrainingProgress::newBadges($player, $stats);

            return response()->json(['replayed' => false, 'unlocks' => $unlocks, 'xp_delta' => TrainingProgress::activityXp($exercise->category, $values['minutes']), 'progress' => $stats], 201);
        });
    }

    public function editActivity(Request $request, int $activity): JsonResponse
    {
        $data = LogEntry::validate($request);

        return DB::transaction(function () use ($request, $activity, $data): JsonResponse {
            $player = $this->player($request, true);
            $query = DB::table('player_activities')->where('player_id', $player->id)
                ->where('id', $activity)->whereNull('deleted_at');
            $row = $query->first();
            abort_unless($row, 404);
            $values = LogEntry::values($data, $row->category !== 'strength', false);
            $query->update($values);
            $stats = TrainingProgress::stats($player);
            TrainingProgress::syncBadges($player, $stats, true);

            return response()->json([
                'xp_delta' => TrainingProgress::activityXp($row->category, $values['minutes'])
                    - TrainingProgress::activityXp($row->category, $row->minutes),
                'progress' => $stats,
            ]);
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
