<?php

namespace Tests\Feature;

use App\Models\Achievement;
use App\Models\Exercise;
use App\Models\Item;
use App\Models\MissionTemplate;
use App\Models\User;
use Database\Seeders\GameContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GameContentTest extends TestCase
{
    use RefreshDatabase;

    public function test_seed_is_repeatable_and_does_not_change_existing_mission_rewards(): void
    {
        $this->seed(GameContentSeeder::class);
        $exercise = Exercise::where('code', 'pendulum_squat')->firstOrFail();
        $template = MissionTemplate::where('code', 'iron_legs')->firstOrFail();
        $item = Item::where('code', 'violet_wraps')->firstOrFail();
        $achievement = Achievement::where('code', 'first_iron')->firstOrFail();
        $this->assertSame($exercise->id, $template->exercise_id);
        $this->assertSame($item->id, $achievement->item_id);
        $this->assertSame(3, (int) $template->target_sets);
        $this->assertSame(60, (int) $template->xp_reward);
        $this->assertSame('wrist', $item->slot);

        $player = User::factory()->create()->player()->create([
            'alias' => 'IronWolf', 'goal' => 'fuerza', 'timezone' => 'UTC', 'unit' => 'kg',
        ]);
        $mission = $player->missions()->create([
            'template_id' => $template->id, 'exercise_id' => $exercise->id,
            'local_date' => '2026-12-31', 'timezone' => 'UTC', 'expires_at' => '2027-01-01 00:00:00',
            'target_sets' => 4, 'xp_reward' => 80, 'strength_reward' => 2,
        ]);

        $this->seed(GameContentSeeder::class);
        $this->assertDatabaseCount('exercises', 206);
        $this->assertDatabaseCount('mission_templates', 3);
        $this->assertDatabaseCount('achievements', 1);
        $this->assertDatabaseCount('items', 21);
        $this->assertDatabaseCount('users', 1);
        $this->assertSame($template->id, MissionTemplate::where('code', 'iron_legs')->firstOrFail()->id);
        $this->assertSame(80, (int) $mission->refresh()->xp_reward);
        $this->assertSame(4, (int) $mission->target_sets);
        $this->assertSame(2, (int) $mission->strength_reward);
        $this->assertFileExists(public_path('game/exercises/pendulum_squat.png'));
    }
}
