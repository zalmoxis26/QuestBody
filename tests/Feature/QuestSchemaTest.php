<?php

namespace Tests\Feature;

use App\Models\Exercise;
use App\Models\MissionTemplate;
use App\Models\Player;
use App\Models\PlayerMission;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class QuestSchemaTest extends TestCase
{
    use RefreshDatabase;

    private function player(): Player
    {
        return User::factory()->create()->player()->create([
            'alias' => 'Test', 'timezone' => 'UTC', 'unit' => 'kg', 'goal' => 'fuerza',
        ]);
    }

    private function mission(Player $player): PlayerMission
    {
        $exercise = Exercise::create([
            'code' => 'test', 'name' => 'Test', 'instructions' => 'Test', 'equipment' => 'Test',
            'muscle_group' => 'Test', 'image_key' => 'test', 'image_alt' => 'Test',
        ]);
        $template = MissionTemplate::create([
            'code' => 'test', 'exercise_id' => $exercise->id, 'target_sets' => 3, 'xp_reward' => 60, 'strength_reward' => 1,
        ]);

        return $player->missions()->create([
            'template_id' => $template->id, 'exercise_id' => $exercise->id, 'local_date' => '2026-12-31',
            'timezone' => 'UTC', 'expires_at' => '2027-01-01 00:00:00',
            'target_sets' => 3, 'xp_reward' => 60, 'strength_reward' => 1,
        ]);
    }

    public function test_account_can_have_only_one_player(): void
    {
        $player = $this->player();
        $this->expectException(QueryException::class);
        $player->user->player()->create($player->only(['alias', 'timezone', 'unit', 'goal']));
    }

    public function test_player_cannot_repeat_the_same_mission_on_the_same_date(): void
    {
        $player = $this->player();
        $mission = $this->mission($player);
        $this->expectException(QueryException::class);
        $player->missions()->create($mission->getAttributes());
    }

    public function test_mission_target_must_be_positive(): void
    {
        $mission = $this->mission($this->player());
        $this->expectException(QueryException::class);
        $mission->update(['target_sets' => 0]);
    }

    public function test_mission_can_have_only_one_xp_transaction(): void
    {
        $mission = $this->mission($this->player());
        $award = ['xp_delta' => 60, 'strength_delta' => 1, 'awarded_at' => now()];
        $mission->xpTransaction()->create($award);
        $this->expectException(QueryException::class);
        $mission->xpTransaction()->create($award);
    }
}
