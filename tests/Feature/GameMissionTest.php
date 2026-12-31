<?php

namespace Tests\Feature;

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
}
