<?php

namespace Tests\Feature;

use App\Models\Item;
use App\Models\User;
use Database\Seeders\GameContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GameAvatarTest extends TestCase
{
    use RefreshDatabase;

    private function selection(): array
    {
        return ['base_key' => 'athlete', 'skin_key' => 'medium', 'shirt_key' => 'violet'];
    }

    private function player(User $user, string $alias = 'IronWolf'): void
    {
        $this->actingAs($user)->putJson('/juego/perfil', [
            'alias' => $alias, 'goal' => 'fuerza', 'timezone' => 'America/Tijuana', 'unit' => 'kg',
        ])->assertOk();
    }

    public function test_avatar_requires_authentication_and_a_profile(): void
    {
        $this->putJson('/juego/avatar', $this->selection())->assertUnauthorized();
        $this->actingAs(User::factory()->create())->putJson('/juego/avatar', $this->selection())->assertConflict();
        $this->assertDatabaseCount('avatars', 0);
    }

    public function test_create_edit_and_resume_avatar_without_duplicates(): void
    {
        $user = User::factory()->create();
        $this->player($user);

        $this->get('/jugar')->assertInertia(fn (Assert $page) => $page
            ->component('game/index')->where('step', 'avatar')
            ->has('avatarCatalog.skins', 5)->has('avatarCatalog.shirts', 5));

        $this->putJson('/juego/avatar', $this->selection())->assertOk()
            ->assertJsonPath('next_step', 'today')
            ->assertJsonPath('avatar.wrist_item_code', null);

        $this->putJson('/juego/avatar', array_replace($this->selection(), ['shirt_key' => 'red']))
            ->assertOk()->assertJsonPath('avatar.shirt_key', 'red');

        $this->post(route('logout'))->assertRedirect(route('home'));
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])
            ->assertRedirect('/jugar');

        $this->get('/jugar')->assertInertia(fn (Assert $page) => $page
            ->component('game/index')->where('step', 'today')
            ->where('avatar.skin_key', 'medium')->where('avatar.shirt_key', 'red')
            ->where('avatar.wrist_item_code', null));
        $this->assertDatabaseCount('avatars', 1);
    }

    public function test_invalid_appearance_and_control_fields_cannot_change_an_avatar(): void
    {
        $user = User::factory()->create();
        $this->player($user);
        $this->putJson('/juego/avatar', $this->selection())->assertOk();

        $this->putJson('/juego/avatar', array_replace($this->selection(), [
            'base_key' => '../../invalid.glb', 'skin_key' => 'invalid', 'shirt_key' => 'invalid',
        ]))->assertUnprocessable()->assertJsonValidationErrors(['base_key', 'skin_key', 'shirt_key']);

        $this->putJson('/juego/avatar', $this->selection() + ['wrist_item_id' => 1, 'player_id' => 99, 'xp' => 9999])
            ->assertUnprocessable()->assertJsonValidationErrors(['wrist_item_id', 'player_id', 'xp']);

        $this->assertDatabaseHas('avatars', ['shirt_key' => 'violet', 'wrist_item_id' => null]);
        $this->assertDatabaseCount('player_items', 0);
    }

    public function test_appearance_update_preserves_an_already_equipped_item(): void
    {
        $this->seed(GameContentSeeder::class);
        $user = User::factory()->create();
        $this->player($user);
        $this->putJson('/juego/avatar', $this->selection())->assertOk();

        $player = $user->player()->firstOrFail();
        $item = Item::where('code', 'violet_wraps')->firstOrFail();
        $player->items()->create(['item_id' => $item->id, 'acquired_at' => now()]);
        $player->avatar()->firstOrFail()->forceFill(['wrist_item_id' => $item->id])->save();

        $this->putJson('/juego/avatar', array_replace($this->selection(), ['skin_key' => 'deep']))
            ->assertOk()->assertJsonPath('avatar.wrist_item_code', 'violet_wraps');
        $this->assertDatabaseHas('avatars', ['player_id' => $player->id, 'wrist_item_id' => $item->id]);
    }

    public function test_avatars_are_isolated_between_accounts(): void
    {
        $first = User::factory()->create();
        $second = User::factory()->create();
        $this->player($first, 'First');
        $this->putJson('/juego/avatar', $this->selection())->assertOk();
        $this->player($second, 'Second');
        $this->get('/jugar')->assertInertia(fn (Assert $page) => $page
            ->where('step', 'avatar')->where('avatar', null));
        $this->putJson('/juego/avatar', array_replace($this->selection(), ['shirt_key' => 'blue']))->assertOk();

        $this->assertDatabaseHas('avatars', ['player_id' => $first->player()->firstOrFail()->id, 'shirt_key' => 'violet']);
        $this->assertDatabaseHas('avatars', ['player_id' => $second->player()->firstOrFail()->id, 'shirt_key' => 'blue']);
        $this->assertDatabaseCount('avatars', 2);
    }
}
