<?php

namespace Tests\Feature;

use App\Models\Achievement;
use App\Models\Player;
use App\Models\User;
use Database\Seeders\GameContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class GameMissionTest extends TestCase
{
    use RefreshDatabase;

    private function readyPlayer(): Player
    {
        $user = User::factory()->create();
        $this->actingAs($user)->putJson('/juego/perfil', [
            'alias' => 'Player', 'goal' => 'fuerza', 'timezone' => 'America/Tijuana', 'unit' => 'kg',
        ])->assertOk();
        $this->putJson('/juego/avatar', ['base_key' => 'athlete', 'skin_key' => 'light', 'shirt_key' => 'lime'])->assertOk();

        // Keep the same strength fixture across the midnight and correction cases.
        $this->putJson('/juego/rutina', ['week' => array_fill(0, 7, ['pendulum_squat', 'chest_press', 'seated_row'])])->assertOk();

        return $user->player()->firstOrFail();
    }

    public function test_read_does_not_assign_and_repeated_posts_share_one_mission_and_session(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-12-31 20:00:00', 'UTC'));
        $player = $this->readyPlayer();
        $this->getJson('/juego/hoy')->assertOk()->assertJsonCount(0, 'missions');
        $this->assertDatabaseCount('player_missions', 0);

        $id = $this->postJson('/juego/misiones/hoy')->assertOk()
            ->assertJsonPath('missions.0.status', 'available')
            ->assertJsonPath('missions.0.local_date', '2026-12-31')
            ->assertJsonPath('missions.0.xp_reward', 60)
            ->assertJsonPath('missions.0.target_sets', 3)->json('missions.0.id');

        $this->getJson('/juego/hoy')->assertOk()->assertJsonPath('missions.0.id', $id);
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonPath('missions.0.id', $id);
        $this->assertDatabaseCount('player_missions', 3);
        $this->getJson('/juego/hoy')->assertJsonCount(3, 'missions')
            ->assertJsonPath('missions.1.title', 'Poder de pecho')
            ->assertJsonPath('missions.2.title', 'Espalda fuerte');

        $session = $this->postJson("/juego/misiones/{$id}/sesion")->assertOk()
            ->assertJsonPath('mission.status', 'in_progress')->json('mission.session.id');

        $this->postJson("/juego/misiones/{$id}/sesion")->assertOk()->assertJsonPath('mission.session.id', $session);
        $this->assertDatabaseCount('workout_sessions', 1);

        $record = $player->missions()->findOrFail($id)->session()->firstOrFail();
        foreach ([1, 2] as $position) {
            $record->sets()->create([
                'position' => $position, 'request_id' => (string) Str::uuid(), 'reps' => 10,
                'load' => '40.00', 'unit' => 'kg', 'recorded_at' => now(),
            ]);
        }

        $this->postJson("/juego/misiones/{$id}/sesion")->assertOk()
            ->assertJsonPath('mission.session.id', $session)->assertJsonPath('mission.sets_done', 2)
            ->assertJsonPath('mission.session.sets.0.position', 1)
            ->assertJsonPath('mission.session.sets.1.position', 2);
        $this->assertDatabaseCount('xp_transactions', 0);
    }

    public function test_new_local_day_expires_previous_session_and_keeps_its_sets(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-01 07:55:00', 'UTC'));
        $player = $this->readyPlayer();
        $id = $this->postJson('/juego/misiones/hoy')->assertOk()
            ->assertJsonPath('missions.0.local_date', '2026-12-31')->json('missions.0.id');
        $this->postJson("/juego/misiones/{$id}/sesion")->assertOk();
        $record = $player->missions()->findOrFail($id);
        $session = $record->session()->firstOrFail();
        $session->sets()->create([
            'position' => 1, 'request_id' => (string) Str::uuid(), 'reps' => 10,
            'load' => '40.00', 'unit' => 'kg', 'recorded_at' => now(),
        ]);

        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-01 08:01:00', 'UTC'));
        $this->postJson("/juego/misiones/{$id}/sesion")->assertConflict();
        $this->assertSame('expired', $record->refresh()->status);
        $this->assertNotNull($session->refresh()->ended_at);
        $this->assertSame(1, $session->sets()->count());

        $this->postJson('/juego/misiones/hoy')->assertOk()
            ->assertJsonPath('missions.0.local_date', '2027-01-01')->assertJsonPath('missions.0.sets_done', 0);
        $this->assertDatabaseCount('player_missions', 6);
        $this->assertDatabaseCount('xp_transactions', 0);
    }

    public function test_missions_require_completed_onboarding_and_are_scoped_to_account(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->getJson('/juego/hoy')->assertUnauthorized();
        $this->actingAs(User::factory()->create())->postJson('/juego/misiones/hoy')->assertConflict();

        $this->readyPlayer();
        $id = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions.0.id');
        $this->readyPlayer();
        $this->postJson("/juego/misiones/{$id}/sesion")->assertNotFound();
        $this->postJson('/juego/misiones/hoy', ['xp_reward' => 9000])->assertUnprocessable();
        $this->assertDatabaseCount('workout_sessions', 0);
        $this->assertDatabaseCount('player_missions', 3);
    }
    public function test_registering_three_sets_rewards_once_and_keeps_missions_independent(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->readyPlayer();
        $missions = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions');
        $session = $this->postJson('/juego/misiones/'.$missions[0]['id'].'/sesion')
            ->assertOk()->json('mission.session.id');
        $url = "/juego/sesiones/{$session}/series";
        $input = ['request_id' => (string) Str::uuid(), 'position' => 1, 'reps' => 10, 'load' => '40.50', 'unit' => 'kg'];
        $this->postJson($url, array_replace($input, ['reps' => 0]))->assertUnprocessable();
        $this->postJson($url, array_replace($input, ['load' => '-1']))->assertUnprocessable();
        $this->postJson($url, array_replace($input, ['unit' => 'x']))->assertUnprocessable();
        $this->postJson($url, $input + ['xp_reward' => 9000])->assertUnprocessable();
        $this->postJson($url, $input)->assertCreated()->assertJsonPath('mission.sets_done', 1)
            ->assertJsonPath('progress.total_xp', 0)->assertJsonPath('xp_delta', 0)->assertJsonPath('reward', null);
        $this->postJson($url, $input)->assertOk()->assertJsonPath('replayed', true);
        $this->postJson($url, array_replace($input, ['reps' => 11]))->assertConflict();
        $this->postJson($url, array_replace($input, ['request_id' => (string) Str::uuid()]))->assertConflict();
        $input['position'] = 2;
        $input['request_id'] = (string) Str::uuid();
        $this->postJson($url, $input)->assertCreated()->assertJsonPath('mission.sets_done', 2);
        $this->getJson('/juego/hoy')->assertOk()->assertJsonPath('missions.0.sets_done', 2)
            ->assertJsonPath('missions.1.sets_done', 0)->assertJsonPath('progress.total_xp', 0);
        $input['position'] = 3;
        $input['request_id'] = (string) Str::uuid();
        Achievement::where('code', 'first_iron')->delete();
        $this->postJson($url, $input)->assertStatus(503);
        $this->assertDatabaseCount('exercise_sets', 2);
        $this->assertDatabaseCount('xp_transactions', 0);
        $this->seed(GameContentSeeder::class);
        $this->postJson($url, $input)->assertCreated()
            ->assertJsonPath('mission.status', 'completed')->assertJsonPath('progress.total_xp', 60)
            ->assertJsonPath('progress.strength', 1)->assertJsonPath('reward.achievement', 'Primer hierro');
        $this->postJson($url, $input)->assertOk()->assertJsonPath('replayed', true)->assertJsonPath('reward', null);
        $this->assertDatabaseCount('exercise_sets', 3);
        $this->assertDatabaseCount('xp_transactions', 1);
        $this->assertDatabaseCount('player_achievements', 1);
        $this->assertDatabaseCount('player_items', 1);

        $second = $this->postJson('/juego/misiones/'.$missions[1]['id'].'/sesion')
            ->assertOk()->json('mission.session.id');
        foreach ([1, 2, 3] as $position) {
            $this->postJson("/juego/sesiones/{$second}/series", [
                'request_id' => (string) Str::uuid(), 'position' => $position,
                'reps' => 8, 'load' => '0', 'unit' => 'lb',
            ])->assertCreated();
        }
        $this->getJson('/juego/hoy')->assertOk()->assertJsonPath('progress.total_xp', 120)
            ->assertJsonPath('progress.level', 2)->assertJsonPath('progress.level_xp', 20)
            ->assertJsonPath('progress.strength', 2)->assertJsonPath('missions.2.sets_done', 0);
        $this->assertDatabaseCount('xp_transactions', 2);
        $this->assertDatabaseCount('player_achievements', 1);
        $this->assertDatabaseCount('player_items', 1);

        $this->readyPlayer();
        $this->postJson($url, $input)->assertNotFound();
    }

    public function test_delete_completed_set_reverses_xp_and_reopens_mission_without_replay(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->readyPlayer();
        $mission = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions.0.id');
        $session = $this->postJson("/juego/misiones/{$mission}/sesion")->assertOk()->json('mission.session.id');
        $url = "/juego/sesiones/{$session}/series";
        $inputs = [];
        $ids = [];
        foreach ([1, 2, 3] as $position) {
            $input = ['request_id' => (string) Str::uuid(), 'position' => $position, 'reps' => 10, 'load' => '20', 'unit' => 'kg'];
            $inputs[] = $input;
            $ids[] = $this->postJson($url, $input)->assertCreated()->assertJsonPath('xp_delta', $position === 3 ? 60 : 0)->json('set.id');
        }
        $this->deleteJson($url.'/'.$ids[1])->assertOk()
            ->assertJsonPath('xp_delta', -60)->assertJsonPath('progress.total_xp', 0)
            ->assertJsonPath('progress.strength', 0)->assertJsonPath('mission.status', 'in_progress')
            ->assertJsonPath('mission.session.sets.1.position', 2);
        $this->assertDatabaseCount('xp_transactions', 0);
        $this->assertDatabaseCount('player_achievements', 0);
        $this->deleteJson($url.'/'.$ids[1])->assertOk()->assertJsonPath('xp_delta', 0);
        $this->postJson($url, $inputs[1])->assertConflict();
        $this->postJson($url, array_replace($inputs[2], ['request_id' => (string) Str::uuid()]))
            ->assertCreated()->assertJsonPath('progress.total_xp', 60);
        $this->readyPlayer();
        $this->deleteJson($url.'/'.$ids[0])->assertNotFound();
    }

    public function test_late_set_is_rejected_and_old_mission_expires(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-01 07:55:00', 'UTC'));
        $player = $this->readyPlayer();
        $mission = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions.0.id');
        $session = $this->postJson("/juego/misiones/{$mission}/sesion")->assertOk()->json('mission.session.id');
        $this->travelTo(\Carbon\CarbonImmutable::parse('2027-01-01 08:01:00', 'UTC'));
        $this->postJson("/juego/sesiones/{$session}/series", [
            'request_id' => (string) Str::uuid(), 'position' => 1, 'reps' => 8, 'load' => '20', 'unit' => 'kg',
        ])->assertConflict();
        $this->assertSame('expired', $player->missions()->findOrFail($mission)->status);
        $this->assertDatabaseCount('exercise_sets', 0);
        $this->assertDatabaseCount('xp_transactions', 0);
    }
}
