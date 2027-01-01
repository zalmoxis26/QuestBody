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

    public function test_routine_is_editable_private_and_does_not_change_daily_missions(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->getJson('/juego/rutina')->assertUnauthorized();
        $this->putJson('/juego/rutina', [])->assertUnauthorized();
        $owner = $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonCount(7, 'week')->assertJsonCount(19, 'catalog');
        $missions = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions');
        $week = [['walking'], [], [], ['seated_row'], [], [], []];
        $this->putJson('/juego/rutina', ['week' => $week])->assertOk()->assertJsonPath('week', $week);
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('week', $week);
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonPath('missions', $missions);
        $this->putJson('/juego/rutina', ['week' => [['walking', 'walking'], [], [], [], [], [], []]])->assertUnprocessable();
        $this->putJson('/juego/rutina', ['week' => [['unknown'], [], [], [], [], [], []]])->assertUnprocessable();
        $this->putJson('/juego/rutina', ['week' => $week, 'player_id' => 999])->assertUnprocessable();
        $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonPath('week.0.0', 'pendulum_squat');
        $this->actingAs($owner)->getJson('/juego/rutina')->assertOk()->assertJsonPath('week', $week);
    }

    public function test_activity_minutes_and_badges_are_idempotent_and_private(): void
    {
        $this->seed(GameContentSeeder::class);
        $this->postJson('/juego/actividades', [])->assertUnauthorized();
        $owner = $this->createCharacter();
        $this->assertDatabaseHas('player_badges', ['player_id' => $owner->player()->firstOrFail()->id, 'code' => 'first_avatar']);
        $input = ['request_id' => (string) Str::uuid(), 'exercise_code' => 'walking', 'minutes' => 15];
        $this->postJson('/juego/actividades', $input)->assertCreated()
            ->assertJsonPath('progress.resistance', 1)->assertJsonPath('progress.total_xp', 0)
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
}
