<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\GameContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class GameJournalTest extends TestCase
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

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-04 19:00:00', 'UTC'));
    }

    private function activity(string $code, array $values): int
    {
        $this->postJson('/juego/actividades', $values + ['exercise_code' => $code, 'request_id' => (string) Str::uuid()])->assertCreated();

        return $this->getJson('/juego/rutina')->assertOk()->json('activities.0.id');
    }

    public function test_run_records_units_effort_and_corrections(): void
    {
        $this->getJson('/juego/panel')->assertUnauthorized();
        $owner = $this->createCharacter();
        $input = ['request_id' => (string) Str::uuid()];
        $run = $this->postJson('/juego/entrenamientos', $input)->assertCreated()->json('id');
        $this->postJson('/juego/entrenamientos', $input)->assertOk()->assertJsonPath('id', $run);
        $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertOk()->assertJsonPath('id', $run);
        $set = ['unit' => 'kg', 'load' => '20.00', 'reps' => 5];
        $this->activity('bench_press', $set + ['kind' => 'warmup']);
        $this->activity('bench_press', $set + ['kind' => 'superset_a', 'rpe' => 8, 'rir' => 2]);
        $id = $this->activity('bench_press', ['unit' => 'lb', 'load' => 100, 'reps' => 1, 'kind' => 'drop']);
        $this->travel(12)->minutes();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.seconds', 720)
            ->assertJsonPath('runs.0.volume', 245.36)->assertJsonPath('runs.0.records', 1)
            ->assertJsonPath('runs.0.sets', 3)->assertJsonCount(2, 'milestones')->assertJsonCount(0, 'previous')
            ->assertJsonPath('records.0.rm', 45.36)->assertJsonPath('days.0.xp', 30);
        $this->postJson("/juego/entrenamientos/$run/fin")->assertOk()->assertJsonPath('replayed', false);
        $this->postJson("/juego/entrenamientos/$run/fin")->assertOk()->assertJsonPath('replayed', true);
        $this->putJson("/juego/actividades/$id", $set + ['rir' => 11])->assertUnprocessable();
        $this->putJson("/juego/actividades/$id", $set + ['kind' => 'superset_b'])->assertOk()->assertJsonPath('xp_delta', 0);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('previous.bench_press.reps', 5)
            ->assertJsonPath('runs.0.volume', 300)->assertJsonPath('runs.0.records', 0);
        $this->createCharacter();
        $this->postJson("/juego/entrenamientos/$run/fin")->assertNotFound();
        $this->putJson("/juego/actividades/$id", $set)->assertNotFound();
        $this->getJson('/juego/panel')->assertOk()->assertJsonCount(0, 'runs');
        $this->actingAs($owner)->deleteJson("/juego/actividades/$id")->assertOk();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.volume', 200);
    }

    public function test_private_exercise_is_usable_only_by_owner(): void
    {
        $this->createCharacter();
        $code = $this->postJson('/juego/ejercicios', [
            'name' => 'Mi press', 'equipment' => 'Barra', 'muscle_group' => 'Pecho', 'category' => 'strength',
        ])->assertCreated()->json('code');
        $week = array_fill(0, 7, [$code]);
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonPath('missions.0.exercise.code', $code);
        $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonMissing(['code' => $code]);
        $this->putJson('/juego/rutina', compact('week'))->assertUnprocessable();
        $this->postJson('/juego/actividades', ['exercise_code' => $code, 'request_id' => (string) Str::uuid(), 'reps' => 5, 'unit' => 'kg', 'load' => 10])->assertUnprocessable();
    }

    public function test_mission_edit_reverses_and_restores_award_and_frame_once(): void
    {
        $this->createCharacter();
        $this->putJson('/juego/rutina', ['week' => array_fill(0, 7, ['walking'])])->assertOk();
        $id = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions.0.id');
        $session = $this->postJson("/juego/misiones/$id/sesion")->assertOk()->json('mission.session.id');
        $url = "/juego/sesiones/$session/series";
        $input = ['request_id' => (string) Str::uuid(), 'position' => 1, 'minutes' => 20, 'rpe' => 6];
        $set = $this->postJson($url, $input)->assertCreated()->assertJsonPath('xp_delta', 60)->json('set.id');
        $this->postJson($url, $input)->assertOk()->assertJsonPath('xp_delta', 0);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('days.0.xp', 60)->assertJsonPath('adventure.coins', 6);
        $this->postJson('/juego/aventura', ['action' => 'buy', 'code' => 'nova'])->assertConflict();
        foreach (['buy', 'buy', 'equip'] as $action) {
            $this->postJson('/juego/aventura', ['action' => $action, 'code' => 'mint'])->assertOk()->assertJsonPath('coins', 0);
        }
        $this->putJson("$url/$set", ['minutes' => 15])->assertOk()->assertJsonPath('xp_delta', -60);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.shortfall', 6)->assertJsonPath('adventure.items.6.equipped', false);
        $this->putJson("$url/$set", ['minutes' => 20])->assertOk()->assertJsonPath('xp_delta', 60);
        $this->putJson("$url/$set", ['minutes' => 20])->assertOk()->assertJsonPath('xp_delta', 0);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.items.6.equipped', true);
        $this->assertDatabaseCount('game_claims', 1);
    }

    public function test_rest_days_and_quest_periods(): void
    {
        $this->createCharacter();
        $this->activity('hip_mobility', ['minutes' => 10]);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('previous.hip_mobility.minutes', 10);
        $input = ['action' => 'claim', 'code' => 'bonus:2027-01-04'];
        $this->postJson('/juego/aventura', $input)->assertOk()->assertJsonPath('coins', 6);
        $this->postJson('/juego/aventura', $input)->assertOk()->assertJsonPath('coins', 6);
        $this->travel(2)->days();
        $this->postJson('/juego/aventura', $input)->assertConflict();
        $this->activity('walking', ['minutes' => 10]);
        $this->postJson('/juego/aventura', ['action' => 'claim', 'code' => 'weekly:2027-01-04'])
            ->assertOk()->assertJsonPath('coins', 22)->assertJsonPath('streak', 2);
        $this->travel(3)->days();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.streak', 0);
    }

    public function test_weekly_and_season_chests_follow_mission_corrections_without_duplicate_payments(): void
    {
        $this->createCharacter();
        $this->putJson('/juego/rutina', ['week' => array_fill(0, 7, ['walking', 'hip_mobility', 'balance'])])->assertOk();
        for ($day = 0; $day < 4; $day++) {
            if ($day > 0) {
                $this->travel(1)->days();
            }
            $run = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
            $missions = $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonCount(3, 'missions')->json('missions');
            foreach ($missions as $mission) {
                $session = $this->postJson("/juego/misiones/{$mission['id']}/sesion")->assertOk()->json('mission.session.id');
                $minutes = $mission['target_minutes'];
                $url = "/juego/sesiones/$session/series";
                $set = $this->postJson($url, [
                    'request_id' => (string) Str::uuid(), 'position' => 1, 'minutes' => $minutes,
                ])->assertCreated()->assertJsonPath('xp_delta', 60)->json('set.id');
            }
            $this->postJson("/juego/entrenamientos/$run/fin")->assertOk();
            $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.xp', 180)->assertJsonPath('runs.0.missions', 3);
        }
        foreach (['boss:2027-01-04' => 102, 'season:2027-Q1' => 162] as $code => $balance) {
            $claim = ['action' => 'claim', 'code' => $code];
            $this->postJson('/juego/aventura', $claim)->assertOk()->assertJsonPath('coins', $balance);
            $this->postJson('/juego/aventura', $claim)->assertOk()->assertJsonPath('coins', $balance);
        }
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.chests', 2)
            ->assertJsonPath('adventure.secrets.0.unlocked', true)->assertJsonPath('adventure.secrets.1.unlocked', true);
        $this->putJson("$url/$set", ['minutes' => 1])->assertOk()->assertJsonPath('xp_delta', -60);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.coins', 96)->assertJsonPath('adventure.chests', 1);
        $this->putJson("$url/$set", ['minutes' => $minutes])->assertOk()->assertJsonPath('xp_delta', 60);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.coins', 162)->assertJsonPath('adventure.chests', 2);
        $this->assertDatabaseCount('game_claims', 2);
    }

    public function test_workout_controls_persist_focus_and_count_only_actual_rest(): void
    {
        $owner = $this->createCharacter();
        $run = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
        $url = "/juego/entrenamientos/$run/control";
        $this->putJson($url, ['action' => 'focus', 'code' => 'bench_press', 'source' => 'extra'])->assertOk();
        $this->putJson($url, ['action' => 'target', 'seconds' => 60])->assertOk();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.focus_code', 'bench_press')
            ->assertJsonPath('runs.0.rest_target', 60)->assertJsonPath('runs.0.rest_until', null);
        $values = ['exercise_code' => 'bench_press', 'request_id' => (string) Str::uuid(), 'reps' => 10, 'load' => 20, 'unit' => 'kg'];
        $this->postJson('/juego/actividades', $values)->assertCreated()->assertJsonPath('xp_delta', 10);
        $end = $this->getJson('/juego/panel')->assertOk()->json('runs.0.rest_until');
        $this->travel(20)->seconds();
        $this->postJson('/juego/actividades', $values)->assertOk()->assertJsonPath('xp_delta', 0);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.rest_until', $end)->assertJsonPath('runs.0.rest_seconds', 20);
        $this->putJson($url, ['action' => 'extend'])->assertOk();
        $this->travel(10)->seconds();
        $this->putJson($url, ['action' => 'stop'])->assertOk();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.rest_seconds', 30)->assertJsonPath('runs.0.rest_until', null);
        $this->putJson($url, ['action' => 'rest'])->assertOk();
        $this->travel(75)->seconds();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.rest_seconds', 90)->assertJsonPath('runs.0.rest_until', null);
        $this->putJson($url, ['action' => 'target', 'seconds' => 0])->assertOk();
        $this->activity('bench_press', ['reps' => 8, 'load' => 25, 'unit' => 'kg']);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.rest_seconds', 90)->assertJsonPath('runs.0.rest_until', null);
        $this->createCharacter();
        $this->putJson($url, ['action' => 'rest'])->assertNotFound();
        $this->actingAs($owner)->postJson("/juego/entrenamientos/$run/fin")->assertOk();
        $this->putJson($url, ['action' => 'rest'])->assertConflict();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('runs.0.rest_seconds', 90)->assertJsonPath('runs.0.xp', 20);
    }

    public function test_daily_missions_can_be_reordered_without_reassigning_completed_work(): void
    {
        $owner = $this->createCharacter();
        $response = $this->postJson('/juego/misiones/hoy')->assertOk();
        $missions = $response->json('missions');
        $ids = array_column($missions, 'id');
        $session = $this->postJson("/juego/misiones/{$ids[0]}/sesion")->assertOk()->json('mission.session.id');
        $this->postJson("/juego/sesiones/$session/series", [
            'request_id' => (string) Str::uuid(), 'position' => 1, 'reps' => 10, 'load' => 20, 'unit' => 'kg',
        ])->assertCreated()->assertJsonPath('xp_delta', 0);
        $order = array_reverse($ids);
        $input = ['local_date' => $response->json('local_date'), 'ids' => $order];
        $this->putJson('/juego/misiones/hoy/orden', $input)->assertOk();
        $reordered = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions');
        $this->assertSame($order, array_column($reordered, 'id'));
        $this->assertSame(1, $reordered[2]['sets_done']);
        $this->assertSame($session, $reordered[2]['session']['id']);
        $this->assertSame($order, array_column($this->getJson('/juego/hoy')->assertOk()->json('missions'), 'id'));
        $this->createCharacter();
        $this->putJson('/juego/misiones/hoy/orden', $input)->assertConflict();
        $this->actingAs($owner);
        $this->travel(1)->days();
        $this->putJson('/juego/misiones/hoy/orden', $input)->assertConflict();
    }

    public function test_private_photos_and_measurements(): void
    {
        $owner = $this->createCharacter();
        $fields = ['local_date' => '2027-01-03', 'weight_kg' => 75.5, 'arm' => 35];
        $this->putJson('/juego/medidas', $fields + ['photo' => 'invalid'])->assertUnprocessable();
        $photo = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP7//2Q==';
        $this->putJson('/juego/medidas', $fields + ['photo' => $photo])->assertOk();
        $this->putJson('/juego/medidas', ['local_date' => '2027-01-03', 'waist' => 82])->assertOk();
        $id = $this->getJson('/juego/panel')->assertOk()->assertJsonCount(1, 'body')->assertJsonPath('body.0.has_photo', 1)
            ->assertJsonMissingPath('body.0.photo')->json('body.0.id');
        $this->assertDatabaseMissing('physique_entries', ['photo' => $photo]);
        $this->assertSame(base64_decode($photo), $this->get("/juego/medidas/$id/foto")->assertOk()->getContent());
        $this->createCharacter();
        $this->get("/juego/medidas/$id/foto")->assertNotFound();
        $this->deleteJson("/juego/medidas/$id")->assertNotFound();
        $this->actingAs($owner)->putJson('/juego/medidas', ['local_date' => '2027-01-03', 'photo' => null])->assertOk();
        $this->get("/juego/medidas/$id/foto")->assertNotFound();
        $this->deleteJson("/juego/medidas/$id")->assertOk();
    }
}
