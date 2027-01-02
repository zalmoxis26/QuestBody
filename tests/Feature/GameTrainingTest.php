<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\GameContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class GameTrainingTest extends TestCase
{
    use RefreshDatabase;

    private function createCharacter(): User
    {
        $user = User::factory()->create();
        $this->actingAs($user)->putJson('/juego/perfil', [
            'alias' => 'Atleta', 'goal' => 'fuerza', 'timezone' => 'America/Tijuana', 'unit' => 'kg',
        ])->assertOk();
        $this->putJson('/juego/avatar', ['base_key' => 'athlete', 'skin_key' => 'medium', 'shirt_key' => 'violet'])->assertOk();

        return $user;
    }

    public function test_calendar_overrides_are_private_date_specific_and_reversible(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-05 07:30:00', 'UTC'));
        $owner = $this->createCharacter();
        $week = array_fill(0, 7, ['walking']);
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $url = '/juego/rutina/fecha';
        $this->putJson($url, ['date' => '2027-01-03', 'codes' => []])->assertUnprocessable();
        $this->putJson($url, ['date' => '2027-02-29', 'codes' => []])->assertUnprocessable();
        $this->putJson($url, ['date' => '2027-01-04', 'codes' => ['walking', 'walking']])->assertUnprocessable();
        $this->putJson($url, ['date' => '2027-01-04', 'codes' => ['unknown']])->assertUnprocessable();
        $this->putJson($url, ['date' => '2027-01-04', 'codes' => ['hammer_curl']])->assertOk();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('calendar.0.codes', ['hammer_curl'])
            ->assertJsonPath('week.0', ['walking']);
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonPath('missions.0.exercise.code', 'hammer_curl');
        $this->putJson($url, ['date' => '2027-01-04', 'codes' => []])->assertOk();
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonCount(0, 'missions');
        $this->putJson($url, ['date' => '2027-01-04', 'codes' => null])->assertOk()->assertJsonPath('codes', ['walking']);
        $this->putJson($url, ['date' => '2028-02-29', 'codes' => []])->assertOk();
        $month = '/juego/rutina/calendario?month=2028-02';
        $this->getJson($month)->assertOk()->assertJsonCount(29, 'days')->assertJsonPath('days.28.custom', true)
            ->assertJsonPath('days.28.status', 'rest')->assertJsonPath('days.21.codes', ['walking']);
        $this->createCharacter();
        $this->getJson($month)->assertOk()->assertJsonPath('days.28.custom', false);
        $this->actingAs($owner)->getJson($month)->assertOk()->assertJsonPath('days.28.custom', true);
    }

    public function test_gym_routine_is_separate_and_calendar_tracks_real_progress(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-04 19:00:00', 'UTC'));
        $this->createCharacter();
        $week = array_fill(0, 7, ['bench_press', 'hammer_curl']);
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $run = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
        $input = ['routine_date' => '2027-01-04', 'training_run_id' => $run, 'reps' => 8, 'load' => 15, 'unit' => 'kg'];
        $log = fn ($code, $kind = 'normal') => $this->postJson('/juego/actividades', $input + [
            'request_id' => (string) Str::uuid(), 'exercise_code' => $code, 'kind' => $kind,
        ]);
        $log('seated_row')->assertConflict();
        $log('bench_press', 'warmup')->assertCreated();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('calendar.0.status', 'planned');
        $log('bench_press')->assertCreated();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('calendar.0.status', 'partial')
            ->assertJsonPath('today', [])->assertJsonPath('calendar.0.done', ['bench_press']);
        $log('hammer_curl')->assertCreated();
        $this->assertDatabaseCount('player_missions', 0);
        $this->getJson('/juego/gimnasio/ejercicios/hammer_curl/historial')->assertOk()->assertJsonPath('today.0.source', 'routine');
        $id = $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('calendar.0.status', 'complete')->json('activities.0.id');
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-06 19:00:00', 'UTC'));
        $this->putJson('/juego/rutina', ['week' => array_fill(0, 7, [])])->assertOk();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('calendar.0.status', 'complete')
            ->assertJsonPath('calendar.1.status', 'missed')->assertJsonPath('calendar.2.status', 'rest');
        $this->deleteJson('/juego/actividades/'.$id)->assertOk();
        $this->getJson('/juego/rutina/calendario?month=2027-01')->assertOk()->assertJsonPath('days.3.status', 'partial');
    }

    public function test_routine_is_private_and_syncs_todays_available_missions(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->getJson('/juego/rutina')->assertUnauthorized();
        $this->putJson('/juego/rutina', [])->assertUnauthorized();
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-04 19:00:00', 'UTC'));
        $owner = $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonCount(7, 'week')->assertJsonCount(206, 'catalog');
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonCount(3, 'missions');
        $week = [['walking'], [], [], ['seated_row'], [], [], []];
        $this->putJson('/juego/rutina', ['week' => $week])->assertOk()->assertJsonPath('week', $week);
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('week', $week);
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonCount(1, 'missions')->assertJsonPath('missions.0.exercise.code', 'walking');
        $this->putJson('/juego/rutina', ['week' => [['walking', 'walking'], [], [], [], [], [], []]])->assertUnprocessable();
        $this->putJson('/juego/rutina', ['week' => [['unknown'], [], [], [], [], [], []]])->assertUnprocessable();
        $this->putJson('/juego/rutina', ['week' => $week, 'player_id' => 999])->assertUnprocessable();
        $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('week.0.0', 'pendulum_squat');
        $this->actingAs($owner)->getJson('/juego/rutina')->assertOk()->assertJsonPath('week', $week);
    }

    public function test_routine_history_combines_missions_and_extras_by_local_day_and_is_private(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-12-23 19:00:00', 'UTC'));
        $owner = $this->createCharacter();
        $record = fn (string $code, array $extra = []) => $this->postJson('/juego/actividades', [
            'request_id' => (string) Str::uuid(), 'exercise_code' => $code,
            'reps' => 8, 'load' => '20', 'unit' => 'kg',
        ] + $extra)->assertCreated();
        $record('hammer_curl');
        $record('preacher_curl');
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-04 19:00:00', 'UTC'));
        $record('dumbbell_curl');
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-06 19:00:00', 'UTC'));
        $week = [[], [], ['hammer_curl'], [], [], [], []];
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $mission = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions.0.id');
        $session = $this->postJson("/juego/misiones/{$mission}/sesion")->assertOk()->json('mission.session.id');
        $this->postJson("/juego/sesiones/{$session}/series", [
            'request_id' => (string) Str::uuid(), 'position' => 1, 'reps' => 8, 'load' => '20', 'unit' => 'kg',
        ])->assertCreated();
        $this->travel(1)->minutes();
        $record('triceps_pushdown');
        $record('triceps_pushdown');
        $record('bench_press', ['kind' => 'warmup']);
        $record('incline_press');
        $id = $this->getJson('/juego/rutina')->assertOk()->json('activities.0.id');
        $this->deleteJson('/juego/actividades/'.$id)->assertOk();

        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-09 19:00:00', 'UTC'));
        $expected = [
            ['date' => '2027-01-06', 'codes' => ['hammer_curl', 'triceps_pushdown']],
            ['date' => '2027-01-04', 'codes' => ['dumbbell_curl']],
            ['date' => '2026-12-23', 'codes' => ['hammer_curl', 'preacher_curl']],
        ];
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('routine_history', $expected)
            ->assertJsonPath('has_custom_week', true);
        $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('routine_history', [])
            ->assertJsonPath('has_custom_week', false);
        $this->actingAs($owner)->getJson('/juego/rutina')->assertOk()->assertJsonPath('routine_history', $expected);
    }

    public function test_activity_minutes_and_badges_are_idempotent_and_private(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->postJson('/juego/actividades', [])->assertUnauthorized();
        $owner = $this->createCharacter();
        $this->assertDatabaseHas('player_badges', ['player_id' => $owner->player()->firstOrFail()->id, 'code' => 'first_avatar']);
        $input = ['request_id' => (string) Str::uuid(), 'exercise_code' => 'walking', 'minutes' => 15];
        $this->postJson('/juego/actividades', $input)->assertCreated()
            ->assertJsonPath('progress.resistance', 1)->assertJsonPath('progress.total_xp', 15)->assertJsonPath('xp_delta', 15)
            ->assertJsonPath('progress.consistency', 1);
        $this->postJson('/juego/actividades', $input)->assertOk()->assertJsonPath('replayed', true);
        $this->postJson('/juego/actividades', array_replace($input, ['minutes' => 20]))->assertConflict();
        $this->postJson('/juego/actividades', array_replace($input, ['request_id' => (string) Str::uuid(), 'exercise_code' => 'pendulum_squat']))->assertUnprocessable();
        $this->postJson('/juego/actividades', array_replace($input, ['minutes' => 0]))->assertUnprocessable();
        $this->postJson('/juego/actividades', ['request_id' => (string) Str::uuid(), 'exercise_code' => 'hip_mobility', 'minutes' => 10])->assertCreated()->assertJsonPath('progress.flexibility', 1);
        $this->postJson('/juego/actividades', ['request_id' => (string) Str::uuid(), 'exercise_code' => 'balance', 'minutes' => 10])->assertCreated()->assertJsonPath('progress.agility', 1);
        $this->assertDatabaseCount('player_activities', 3);
        $this->assertDatabaseCount('xp_transactions', 0);
        $this->getJson('/juego/progreso')->assertOk()->assertJsonPath('badges.0.unlocked', true)
            ->assertJsonPath('badges.1.unlocked', true)->assertJsonPath('progress.consistency', 1);
        $this->assertDatabaseCount('player_badges', 4);
        $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonCount(0, 'activities');
        $this->getJson('/juego/progreso')->assertOk()->assertJsonPath('progress.resistance', 0)->assertJsonPath('badges.1.unlocked', false);
        $this->actingAs($owner)->getJson('/juego/rutina')->assertOk()->assertJsonCount(3, 'activities');
    }
    public function test_today_selection_and_extra_series_are_private_and_reversible(): void
    {
        $this->seed(GameContentSeeder::class);
        $owner = $this->createCharacter();
        $this->putJson('/juego/entrenamiento/hoy', ['exercises' => ['bench_press', 'walking']])->assertOk();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('today', ['bench_press', 'walking']);
        $this->getJson('/juego/progreso')->assertOk()->assertJsonPath('progress.total_xp', 0);
        $input = ['request_id' => (string) Str::uuid(), 'exercise_code' => 'bench_press', 'reps' => 8, 'load' => '30.00', 'unit' => 'kg'];
        $this->postJson('/juego/actividades', $input)->assertCreated()->assertJsonPath('xp_delta', 10)
            ->assertJsonPath('progress.total_xp', 10)->assertJsonPath('progress.extra_sets', 1);
        $this->postJson('/juego/actividades', $input)->assertOk()->assertJsonPath('xp_delta', 0);
        $id = $this->getJson('/juego/rutina')->assertOk()->json('activities.0.id');
        $this->createCharacter();
        $this->deleteJson('/juego/actividades/'.$id)->assertNotFound();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonCount(0, 'today');
        $this->actingAs($owner)->deleteJson('/juego/actividades/'.$id)->assertOk()
            ->assertJsonPath('xp_delta', -10)->assertJsonPath('progress.total_xp', 0);
        $this->deleteJson('/juego/actividades/'.$id)->assertOk()->assertJsonPath('xp_delta', 0);
        $this->postJson('/juego/actividades', $input)->assertConflict();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonCount(0, 'activities');
    }

    public function test_daily_plan_respects_local_day_order_rest_and_started_sessions(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-05 07:50:00', 'UTC'));
        $this->createCharacter();
        $week = [['leg_press', 'leg_curl', 'hack_squat', 'calf_raise'], [], [], [], [], [], []];
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $today = $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonCount(3, 'missions')
            ->assertJsonPath('missions.0.exercise.code', 'leg_press')
            ->assertJsonPath('missions.1.exercise.code', 'leg_curl')
            ->assertJsonPath('missions.2.exercise.code', 'hack_squat')->json('missions');
        $mid = $today[0]['id'];
        $sid = $this->postJson("/juego/misiones/{$mid}/sesion")->assertOk()->json('mission.session.id');
        $this->postJson("/juego/sesiones/{$sid}/series", [
            'request_id' => (string) Str::uuid(), 'position' => 1, 'reps' => 10, 'load' => '20', 'unit' => 'kg',
        ])->assertCreated();
        $week[0] = ['hammer_curl', 'bench_press', 'walking'];
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonCount(3, 'missions')
            ->assertJsonPath('missions.0.id', $mid)->assertJsonPath('missions.0.sets_done', 1)
            ->assertJsonPath('missions.1.exercise.code', 'hammer_curl')
            ->assertJsonPath('missions.2.exercise.code', 'bench_press');
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-05 08:01:00', 'UTC'));
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonCount(0, 'missions')
            ->assertJsonPath('local_date', '2027-01-05');
        $this->assertDatabaseCount('exercise_sets', 1);
    }

    public function test_minutes_accumulate_once_and_corrections_restore_progress_without_iron_rewards(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->createCharacter();
        $week = array_fill(0, 7, ['walking', 'hip_mobility', 'balance']);
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $id = $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonPath('missions.0.target_minutes', 20)
            ->assertJsonPath('missions.1.target_minutes', 10)->assertJsonPath('missions.2.target_minutes', 10)->json('missions.0.id');
        $session = $this->postJson("/juego/misiones/{$id}/sesion")->assertOk()->json('mission.session.id');
        $url = "/juego/sesiones/{$session}/series";
        $input = ['request_id' => (string) Str::uuid(), 'position' => 1, 'minutes' => 8];
        $this->postJson($url, $input + ['reps' => 2])->assertUnprocessable();
        $this->postJson($url, $input)->assertCreated()->assertJsonPath('progress.total_xp', 0)
            ->assertJsonPath('mission.minutes_done', 8)->assertJsonPath('unlocks.0', 'En marcha');
        $last = ['request_id' => (string) Str::uuid(), 'position' => 2, 'minutes' => 12];
        $set = $this->postJson($url, $last)->assertCreated()->assertJsonPath('xp_delta', 60)
            ->assertJsonPath('progress.total_xp', 60)->assertJsonPath('progress.strength', 0)
            ->assertJsonPath('progress.resistance', 2)->json('set.id');
        $this->postJson($url, $last)->assertOk()->assertJsonPath('replayed', true)->assertJsonPath('xp_delta', 0);
        $this->assertDatabaseCount('player_achievements', 0);
        $this->assertDatabaseCount('player_items', 0);
        $this->getJson('/juego/progreso')->assertOk()->assertJsonCount(20, 'badges')
            ->assertJsonPath('badges.8.current', 20)->assertJsonPath('badges.8.group', 'Movimiento');
        $this->deleteJson($url.'/'.$set)->assertOk()->assertJsonPath('xp_delta', -60)
            ->assertJsonPath('progress.cardio_minutes', 8)->assertJsonPath('mission.status', 'in_progress');
        $this->postJson($url, $last)->assertConflict();
    }
}
