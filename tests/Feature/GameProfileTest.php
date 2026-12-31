<?php

namespace Tests\Feature;

use App\Models\Exercise;
use App\Models\MissionTemplate;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GameProfileTest extends TestCase
{
    use RefreshDatabase;

    private function profile(string $alias = 'IronWolf'): array
    {
        return ['alias' => $alias, 'goal' => 'fuerza', 'timezone' => 'America/Tijuana', 'unit' => 'kg'];
    }

    public function test_game_requires_authentication(): void
    {
        $this->get('/jugar')->assertRedirect(route('login'));
        $this->putJson('/juego/perfil', $this->profile())->assertUnauthorized();
    }

    public function test_new_player_can_save_profile_resume_onboarding_and_update_without_duplicate(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->get('/jugar')->assertInertia(fn (Assert $page) => $page
            ->component('game/index')->where('step', 'profile')->where('profile', null));

        $this->putJson('/juego/perfil', $this->profile('  IronWolf  '))->assertOk()
            ->assertJsonPath('profile.alias', 'IronWolf')
            ->assertJsonPath('next_step', 'avatar');

        $this->post(route('logout'))->assertRedirect(route('home'));
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])
            ->assertRedirect('/jugar');
        $this->get('/jugar')->assertInertia(fn (Assert $page) => $page
            ->component('game/index')->where('step', 'avatar')->where('profile.alias', 'IronWolf'));

        $this->putJson('/juego/perfil', $this->profile('IronWolf II'))->assertOk();
        $this->assertDatabaseCount('players', 1);
        $this->assertDatabaseHas('players', ['user_id' => $user->id, 'alias' => 'IronWolf II']);
    }

    public function test_invalid_timezone_does_not_change_saved_profile(): void
    {
        $this->actingAs(User::factory()->create());
        $this->putJson('/juego/perfil', $this->profile())->assertOk();
        $this->putJson('/juego/perfil', array_replace($this->profile('Different'), ['timezone' => 'Mars/Olympus']))
            ->assertUnprocessable()->assertJsonValidationErrors('timezone');
        $this->assertDatabaseHas('players', ['alias' => 'IronWolf', 'timezone' => 'America/Tijuana']);
    }

    public function test_accounts_cannot_read_or_overwrite_other_players(): void
    {
        $first = User::factory()->create();
        $second = User::factory()->create();

        $this->actingAs($first)->putJson('/juego/perfil', $this->profile('First'))->assertOk();
        $firstPlayer = $first->player()->firstOrFail();

        $this->actingAs($second)->get('/jugar')->assertInertia(fn (Assert $page) => $page
            ->component('game/index')->where('profile', null)->where('step', 'profile'));

        $this->putJson('/juego/perfil', $this->profile('Second') + [
            'user_id' => $first->id,
            'player_id' => $firstPlayer->id,
            'xp' => 99999,
        ])->assertOk()->assertJsonPath('profile.alias', 'Second');

        $this->assertDatabaseHas('players', ['user_id' => $first->id, 'alias' => 'First']);
        $this->assertDatabaseHas('players', ['user_id' => $second->id, 'alias' => 'Second']);
        $this->assertDatabaseCount('players', 2);

        $this->actingAs($first)->get('/jugar')->assertInertia(fn (Assert $page) => $page
            ->where('profile.alias', 'First'));
    }

    public function test_duplicate_email_cannot_create_second_account(): void
    {
        $user = User::factory()->create();
        $this->post(route('register.store'), [
            'name' => 'Duplicate',
            'email' => $user->email,
            'password' => 'password',
            'password_confirmation' => 'password',
        ])->assertSessionHasErrors('email');
        $this->assertDatabaseCount('users', 1);
    }

    public function test_timezone_is_locked_after_first_mission(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->putJson('/juego/perfil', $this->profile())->assertOk();
        $player = $user->player()->firstOrFail();
        $exercise = Exercise::create([
            'code' => 'test', 'name' => 'Test', 'instructions' => 'Test', 'equipment' => 'Test',
            'muscle_group' => 'Test', 'image_key' => 'test', 'image_alt' => 'Test',
        ]);
        $template = MissionTemplate::create([
            'code' => 'test', 'exercise_id' => $exercise->id, 'target_sets' => 3, 'xp_reward' => 60, 'strength_reward' => 1,
        ]);
        $player->missions()->create([
            'template_id' => $template->id, 'exercise_id' => $exercise->id, 'local_date' => '2026-12-31',
            'timezone' => 'America/Tijuana', 'expires_at' => '2027-01-01 08:00:00',
            'target_sets' => 3, 'xp_reward' => 60, 'strength_reward' => 1,
        ]);

        $this->putJson('/juego/perfil', array_replace($this->profile(), ['timezone' => 'UTC']))
            ->assertUnprocessable()->assertJsonValidationErrors('timezone');
        $this->assertSame('America/Tijuana', $player->refresh()->timezone);
    }
}
