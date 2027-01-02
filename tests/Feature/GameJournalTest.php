<?php

namespace Tests\Feature;

use App\Domain\Game\RankPath;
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

    private function notices(): array
    {
        return array_column($this->getJson('/juego/panel')->assertOk()->json('inbox.items'), null, 'id');
    }

    public function test_rank_grades_follow_the_original_level_boundaries_and_continue_at_the_cap(): void
    {
        $starts = [0, 250, 700, 2700, 16200, 63700];
        foreach ($starts as $i => $xp) {
            $state = RankPath::summary($xp);
            $this->assertSame($i, $state['current']);
            $this->assertSame(1, $state['rows'][$i]['grade']);
            if ($xp > 0) {
                $prior = RankPath::summary($xp - 1);
                $this->assertSame($state['label'], $prior['next']);
                $this->assertSame(5, $prior['rows'][$i - 1]['grade']);
            }
            foreach ($state['rows'][$i]['goals'] as $index => $threshold) {
                $this->assertSame($index + 1, RankPath::summary($threshold)['rows'][$i]['grade']);
                if ($threshold > 0) {
                    $this->assertSame($threshold, RankPath::summary($threshold - 1)['target']);
                }
            }
        }
        $this->assertSame('Leyenda V', RankPath::summary(100000)['label']);
        $this->assertNull(RankPath::summary(100001)['target']);
    }

    public function test_rank_title_grows_and_frame_and_achievement_follow_corrected_xp(): void
    {
        $this->createCharacter();
        $url = '/juego/aventura';
        $this->postJson($url, ['action' => 'equip', 'code' => 'rookie'])->assertOk()
            ->assertJsonPath('items.0.name', 'Aprendiz I')->assertJsonPath('items.0.equipped', true);
        $equip = ['action' => 'equip', 'code' => 'sprout'];
        $this->postJson($url, $equip)->assertConflict();
        $this->postJson($url, ['action' => 'buy', 'code' => 'sprout'])->assertConflict();
        $this->postJson($url, ['action' => 'equip', 'code' => 'athlete'])->assertConflict();
        for ($i = 0; $i < 3; $i++) {
            $this->activity('walking', ['minutes' => 60]);
        }
        $id = $this->activity('walking', ['minutes' => 15]);
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.rank', 'Aprendiz IV')
            ->assertJsonPath('adventure.path.next', 'Aprendiz V')->assertJsonPath('adventure.path.target', 200)
            ->assertJsonPath('adventure.items.0.equipped', true)->assertJsonPath('adventure.items.0.name', 'Aprendiz IV');
        $this->putJson("/juego/actividades/$id", ['minutes' => 20])->assertOk();
        $items = $this->postJson($url, $equip)->assertOk()->assertJsonPath('coins', 20)->json('items');
        $this->assertTrue(array_column($items, 'equipped', 'code')['sprout']);
        $this->assertSame(7, $this->medals()['rank_rookie']['tier']);
        $this->assertArrayHasKey('frame:rookie', $this->notices());
        $this->postJson('/juego/medallas/celebrar')->assertOk();
        $this->deleteJson("/juego/actividades/$id")->assertOk();
        $items = $this->getJson('/juego/panel')->assertOk()->json('adventure.items');
        $this->assertFalse(array_column($items, 'equipped', 'code')['sprout']);
        $this->assertArrayNotHasKey('frame:rookie', $this->notices());
        $this->activity('walking', ['minutes' => 20]);
        $events = $this->postJson('/juego/medallas/celebrar')->assertOk()->json('events');
        $this->assertNotContains('rank_rookie', array_column($events, 'code'));
        $this->activity('walking', ['minutes' => 50]);
        $this->postJson($url, ['action' => 'equip', 'code' => 'athlete'])->assertOk()
            ->assertJsonPath('rank', 'Atleta I')->assertJsonPath('items.0.equipped', false)
            ->assertJsonPath('items.1.equipped', true);
    }

    public function test_new_cosmetics_charge_once_and_keep_one_item_per_slot(): void
    {
        $this->createCharacter();
        $this->postJson('/juego/avisos/bienvenida')->assertOk();
        $this->putJson('/juego/entrenamiento/hoy', ['exercises' => ['walking']])->assertOk();
        $url = '/juego/aventura';
        $items = $this->getJson('/juego/panel')->assertOk()->json('adventure.items');
        $this->assertCount(30, array_filter($items, fn ($i) => $i['slot'] === 'frame'));
        $this->assertCount(count($items), array_unique(array_column($items, 'code')));
        foreach (['buy', 'buy', 'equip'] as $action) {
            $this->postJson($url, ['action' => $action, 'code' => 'reef'])->assertOk()->assertJsonPath('coins', 12);
        }
        $this->postJson($url, ['action' => 'equip', 'code' => 'pioneer'])->assertOk();
        $items = $this->postJson($url, ['action' => 'equip', 'code' => 'aurora'])->assertOk()->json('items');
        $this->assertEqualsCanonicalizing(['pioneer', 'aurora'], array_column(array_filter($items, fn ($i) => $i['equipped']), 'code'));
        $this->createCharacter();
        $this->postJson($url, ['action' => 'equip', 'code' => 'reef'])->assertConflict();
    }

    public function test_shop_rewards_are_server_calculated_once_and_advance_both_medals(): void
    {
        $owner = $this->createCharacter();
        $url = '/juego/aventura';
        $buy = ['action' => 'buy', 'code' => 'mint'];
        $this->postJson($url, $buy)->assertConflict();
        $this->postJson('/juego/avisos/bienvenida')->assertOk();
        $this->activity('walking', ['minutes' => 60]);
        $this->activity('walking', ['minutes' => 35]);
        $this->postJson($url, $buy + ['xp_delta' => 999])->assertUnprocessable();
        $this->postJson($url, $buy)->assertOk()->assertJsonPath('xp_delta', 5)
            ->assertJsonPath('progress.total_xp', 100)->assertJsonPath('progress.level', 2)
            ->assertJsonPath('progress.training_xp', 95)->assertJsonPath('progress.purchase_xp', 5)
            ->assertJsonPath('coins', 23);
        $this->assertSame(1, $this->medals()['shop_collector']['tier']);
        $this->assertSame(6, $this->medals()['shop_spender']['current']);
        $events = $this->postJson('/juego/medallas/celebrar')->assertOk()->json('events');
        $this->assertContains('shop_collector', array_column($events, 'code'));
        $this->assertContains('shop_spender', array_column($events, 'code'));
        foreach (['buy', 'equip', 'unequip', 'equip'] as $action) {
            $this->postJson($url, ['action' => $action, 'code' => 'mint'])->assertOk()
                ->assertJsonPath('xp_delta', 0)->assertJsonPath('coins', 23)->assertJsonPath('progress.total_xp', 100);
        }
        $this->postJson($url, ['action' => 'buy', 'code' => 'nova'])->assertOk()
            ->assertJsonPath('xp_delta', 5)->assertJsonPath('progress.purchase_xp', 10)->assertJsonPath('coins', 3);
        $this->assertSame(2, $this->medals()['shop_collector']['current']);
        $this->assertSame(2, $this->medals()['shop_spender']['tier']);
        $this->createCharacter();
        $this->assertSame(0, $this->medals()['shop_collector']['current']);
        $this->actingAs($owner)->getJson('/juego/progreso')->assertOk()->assertJsonPath('progress.purchase_xp', 10);
    }

    public function test_welcome_is_server_priced_once_per_character_and_inbox_is_private(): void
    {
        $url = '/juego/avisos/bienvenida';
        $this->postJson($url)->assertUnauthorized();
        $this->putJson('/juego/avisos', ['read' => ['welcome']])->assertUnauthorized();
        $owner = $this->createCharacter();
        $equip = ['action' => 'equip', 'code' => 'pioneer'];
        $this->postJson('/juego/aventura', $equip)->assertUnprocessable();
        $this->postJson($url, ['coins' => 2000])->assertUnprocessable();
        $this->putJson('/juego/avisos', ['read' => ['welcome']])->assertOk();
        $this->postJson($url)->assertExactJson(['granted' => true, 'coins' => 20]);
        $this->postJson($url)->assertExactJson(['granted' => false, 'coins' => 0]);
        $this->assertDatabaseCount('game_claims', 1);
        $this->postJson('/juego/aventura', $equip)->assertOk()->assertJsonPath('coins', 20)
            ->assertJsonFragment(['name' => 'Pionero', 'equipped' => true]);
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonPath('progress.total_xp', 0);
        $notices = $this->notices();
        $this->assertFalse($notices['welcome']['read']);
        $this->putJson('/juego/avisos', ['read' => array_keys($notices)])->assertOk();
        $this->assertNotContains(false, array_column($this->notices(), 'read'));
        $this->createCharacter();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('adventure.coins', 0)
            ->assertJsonPath('adventure.welcomed', false);
        $this->assertArrayNotHasKey('welcome', $this->notices());
        $this->postJson($url)->assertJsonPath('granted', true);
        $this->assertFalse($this->notices()['welcome']['read']);
        $this->actingAs($owner);
        $this->assertTrue($this->notices()['welcome']['read']);
    }

    public function test_reminder_uses_local_time_and_skips_rest_days(): void
    {
        $this->createCharacter();
        $url = '/juego/avisos';
        $key = 'plan:2027-01-04';
        $this->assertSame('pendulum_squat', $this->notices()[$key]['exercise']);
        $this->putJson($url, ['slot' => 'invalid'])->assertUnprocessable();
        $this->putJson($url, ['read' => [$key], 'slot' => 'open'])->assertUnprocessable();
        $this->putJson($url, ['slot' => 'afternoon'])->assertOk();
        $this->getJson('/juego/panel')->assertOk()->assertJsonPath('inbox.next_at', '2027-01-04T17:00:00-08:00');
        $this->assertArrayNotHasKey($key, $this->notices());
        $this->travel(6)->hours();
        $this->assertFalse($this->notices()[$key]['read']);
        $this->putJson($url, ['read' => [$key]])->assertOk();
        $this->putJson($url, ['slot' => 'off'])->assertOk();
        $this->assertArrayNotHasKey($key, $this->notices());
        $this->putJson($url, ['slot' => 'night'])->assertOk();
        $this->assertArrayNotHasKey($key, $this->notices());
        $this->travel(3)->hours();
        $this->assertTrue($this->notices()[$key]['read']);
        $this->putJson($url, ['slot' => 'morning'])->assertOk();
        $this->travel(1)->day();
        $this->assertNotContains('plan', array_column($this->notices(), 'kind'));
        $this->travel(1)->day();
        $this->assertFalse($this->notices()['plan:2027-01-06']['read']);
    }

    public function test_first_exercise_unlocks_aurora_once_and_reordering_is_not_an_addition(): void
    {
        $this->createCharacter();
        $equip = ['action' => 'equip', 'code' => 'aurora'];
        $this->postJson('/juego/aventura', $equip)->assertUnprocessable();
        $week = $this->getJson('/juego/rutina')->assertOk()->json('week');
        $week[0] = array_reverse($week[0]);
        $this->putJson('/juego/rutina', compact('week'))->assertOk()
            ->assertJsonPath('first_addition', false)->assertJsonPath('added', []);
        $today = '/juego/entrenamiento/hoy';
        $this->putJson($today, ['exercises' => ['invalid']])->assertUnprocessable();
        $this->assertArrayNotHasKey('aurora', $this->notices());
        $codes = ['walking', 'bench_press'];
        $this->putJson($today, ['exercises' => $codes])->assertOk()
            ->assertJsonPath('first_addition', true)->assertJsonPath('added', $codes);
        $this->putJson($today, ['exercises' => array_reverse($codes)])->assertOk()
            ->assertJsonPath('first_addition', false)->assertJsonPath('added', []);
        $this->putJson($today, ['exercises' => []])->assertOk()->assertJsonPath('added', []);
        $week[0][] = 'walking';
        $this->putJson('/juego/rutina', compact('week'))->assertOk()
            ->assertJsonPath('first_addition', false)->assertJsonPath('added', ['walking']);
        $this->assertArrayHasKey('aurora', $this->notices());
        $this->postJson('/juego/aventura', $equip)->assertOk()->assertJsonPath('coins', 0)
            ->assertJsonFragment(['name' => 'Aurora', 'equipped' => true]);
        $this->createCharacter();
        $this->putJson('/juego/rutina', compact('week'))->assertOk()->assertJsonPath('first_addition', true);
        $this->assertArrayHasKey('aurora', $this->notices());
    }

    private function medals(): array
    {
        return array_column($this->getJson('/juego/panel')->assertOk()->json('medals'), null, 'code');
    }

    public function test_celebrations_are_unique_per_account_and_persist_through_corrections(): void
    {
        $url = '/juego/medallas/celebrar';
        $this->postJson($url)->assertUnauthorized();
        $owner = $this->createCharacter();
        $this->postJson($url, ['tier' => 7])->assertUnprocessable();
        $medals = $this->medals();
        $this->assertCount(86, $medals);
        $this->assertCount(11, array_unique(array_column($medals, 'group')));
        $this->assertSame('Piedra', $medals['first_avatar']['rank']);
        $this->assertSame([], $medals['triad']['goals']);
        foreach ($medals as $medal) {
            if ($medal['group'] !== 'Secretas') {
                $this->assertCount(7, array_unique($medal['goals']));
                $ordered = $medal['goals'];
                sort($ordered);
                $this->assertSame($ordered, $medal['goals']);
            }
        }
        $this->postJson($url)->assertOk()->assertJsonCount(1, 'events')->assertJsonPath('events.0.code', 'first_avatar');
        $this->postJson($url)->assertOk()->assertJsonCount(0, 'events');
        $id = $this->activity('walking', ['minutes' => 10]);
        $this->postJson($url)->assertOk()->assertJsonPath('events.0.rank', 'Piedra');
        $this->putJson('/juego/avisos', ['read' => ['medal:first_cardio:1']])->assertOk();
        $this->assertTrue($this->notices()['medal:first_cardio:1']['read']);
        $this->putJson('/juego/actividades/'.$id, ['minutes' => 40])->assertOk();
        $up = $this->postJson($url)->assertOk()->json('events');
        $this->assertSame('Bronce', $up[0]['rank']);
        $this->assertSame(1, $up[0]['previous']);
        $this->assertFalse($this->notices()['medal:first_cardio:3']['read']);
        $this->assertArrayNotHasKey('medal:first_cardio:1', $this->notices());
        $this->putJson('/juego/actividades/'.$id, ['minutes' => 15])->assertOk();
        $this->assertSame('Hierro', $this->medals()['first_cardio']['rank']);
        $this->putJson('/juego/actividades/'.$id, ['minutes' => 40])->assertOk();
        $this->postJson($url)->assertOk()->assertJsonCount(0, 'events');
        $this->deleteJson('/juego/actividades/'.$id)->assertOk();
        $this->assertSame(0, $this->medals()['first_cardio']['tier']);
        $this->createCharacter();
        $this->postJson($url)->assertOk()->assertJsonCount(1, 'events');
        $this->actingAs($owner)->postJson($url)->assertOk()->assertJsonCount(0, 'events');
    }

    public function test_ranks_follow_the_seven_materials_and_stop_at_diamond(): void
    {
        $this->createCharacter();
        foreach ([[1, 'Piedra'], [14, 'Hierro'], [25, 'Bronce'], [50, 'Cobre'], [90, 'Plata'],
            [180, 'Oro'], [180, 'Oro'], [180, 'Diamante'], [10, 'Diamante']] as [$minutes, $rank]) {
            $this->activity('walking', compact('minutes'));
            $this->assertSame($rank, $this->medals()['first_cardio']['rank']);
        }
        $events = $this->postJson('/juego/medallas/celebrar')->assertOk()->json('events');
        $this->assertGreaterThan(1, count($events));
        $this->assertCount(count($events), array_unique(array_column($events, 'code')));
        $this->assertSame(7, array_column($events, 'tier', 'code')['first_cardio']);
        $this->assertSame(720, $this->medals()['first_cardio']['target']);
        $this->postJson('/juego/medallas/celebrar')->assertJsonCount(0, 'events');
    }

    public function test_muscles_equipment_and_completed_workouts_use_real_records_only(): void
    {
        $this->createCharacter();
        $this->putJson('/juego/entrenamiento/hoy', ['exercises' => ['bench_press', 'chest_press']])->assertOk();
        $medals = $this->medals();
        $this->assertSame(1, $medals['planned']['tier']);
        $this->assertSame(0, $medals['chest']['current']);
        $run = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
        $set = ['unit' => 'kg', 'load' => 20, 'reps' => 10, 'rpe' => 7, 'rir' => 2];
        $this->activity('chest_press', $set);
        $this->activity('bench_press', $set);
        $id = $this->activity('bench_press', ['load' => 22] + $set);
        $medals = $this->medals();
        $this->assertSame(1, $medals['chest']['tier']);
        $this->assertSame(2, $medals['variety_chest']['current']);
        $this->assertSame(1, $medals['machine']['current']);
        $this->assertSame(2, $medals['free']['current']);
        $this->assertSame(1, $medals['records']['current']);
        $this->assertSame(3, $medals['rpe']['current']);
        $this->assertSame(3, $medals['rir']['current']);
        $this->assertSame(620, $medals['volume']['current']);
        $this->assertSame(0, $medals['finished']['current']);
        $this->postJson("/juego/entrenamientos/$run/fin")->assertOk();
        $this->assertSame(1, $this->medals()['finished']['tier']);
        $this->deleteJson('/juego/actividades/'.$id)->assertOk();
        $medals = $this->medals();
        $this->assertSame(0, $medals['records']['tier']);
        $this->assertSame(0, $medals['chest']['tier']);
        $this->assertSame(400, $medals['volume']['current']);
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


    public function test_gym_history_combines_mission_and_extra_sets_from_last_visit_and_keeps_units(): void
    {
        $url = '/juego/gimnasio/ejercicios/bench_press/historial';
        $this->getJson($url)->assertUnauthorized();
        $owner = $this->createCharacter();
        $this->getJson($url)->assertOk()->assertJsonPath('previous', null)->assertJsonCount(0, 'today');
        $this->putJson('/juego/rutina', ['week' => array_fill(0, 7, ['bench_press'])])->assertOk();
        $mission = $this->postJson('/juego/misiones/hoy')->assertOk()->json('missions.0');
        $run = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
        $session = $this->postJson("/juego/misiones/{$mission['id']}/sesion")->assertOk()->json('mission.session.id');
        $series = "/juego/sesiones/$session/series";
        $input = ['load' => 50, 'reps' => 10, 'unit' => 'kg', 'training_run_id' => $run];
        $first = $input + ['request_id' => (string) Str::uuid(), 'position' => 1];
        $this->postJson($series, array_replace($first, ['training_run_id' => $run + 1]))->assertConflict();
        $this->postJson($series, $first)->assertCreated();
        $this->travel(10)->seconds();
        $extra = ['exercise_code' => 'bench_press', 'request_id' => (string) Str::uuid(),
            'training_run_id' => $run, 'load' => 110, 'unit' => 'lb', 'reps' => 9, 'kind' => 'warmup'];
        $this->postJson('/juego/actividades', $extra)->assertCreated()->assertJsonPath('xp_delta', 10);
        $id = $this->getJson('/juego/rutina')->assertOk()->json('activities.0.id');
        for ($position = 2; $position <= $mission['target_sets']; $position++) {
            $this->travel(10)->seconds();
            $last = $input + ['request_id' => (string) Str::uuid(), 'position' => $position];
            $this->postJson($series, $last)->assertCreated()->assertJsonPath('xp_delta', $position === $mission['target_sets'] ? 60 : 0);
        }
        $total = $mission['target_sets'] + 1;
        $this->getJson($url)->assertOk()->assertJsonPath('previous', null)->assertJsonCount($total, 'current')->assertJsonCount($total, 'today');
        $this->postJson("/juego/entrenamientos/$run/fin")->assertOk();
        $this->postJson('/juego/actividades', $extra)->assertOk()->assertJsonPath('replayed', true)->assertJsonPath('xp_delta', 0);
        $this->postJson($series, $last)->assertOk()->assertJsonPath('replayed', true)->assertJsonPath('xp_delta', 0);
        $this->postJson('/juego/actividades', array_replace($extra, ['request_id' => (string) Str::uuid()]))->assertConflict();
        $this->travel(7)->days();
        $newRun = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
        $history = $this->getJson($url)->assertOk()
            ->assertJsonPath('run_id', $newRun)->assertJsonPath('previous.run_id', $run)
            ->assertJsonPath('previous.date', '2027-01-04')->assertJsonCount($total, 'previous.entries')
            ->assertJsonCount(0, 'today')->assertJsonCount(0, 'current')
            ->assertJsonPath('previous.entries.0.source', 'mission')->assertJsonPath('previous.entries.0.unit', 'kg')
            ->assertJsonPath('previous.entries.1.source', 'extra')->assertJsonPath('previous.entries.1.unit', 'lb')
            ->assertJsonPath('previous.entries.1.reps', 9)->assertJsonPath('previous.entries.1.kind', 'warmup')->json('previous');
        $this->activity('bench_press', ['load' => 55, 'unit' => 'kg', 'reps' => 10, 'training_run_id' => $newRun]);
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'today')->assertJsonCount(1, 'current')->assertJsonPath('previous', $history);
        $this->putJson("/juego/actividades/$id", ['load' => 115, 'unit' => 'lb', 'reps' => 9])->assertOk();
        $this->assertEquals(115, $this->getJson($url)->assertOk()->json('previous.entries.1.load'));
        $this->deleteJson("/juego/actividades/$id")->assertOk();
        $this->getJson($url)->assertOk()->assertJsonCount($total - 1, 'previous.entries');
        $this->createCharacter();
        $this->getJson($url)->assertOk()->assertJsonPath('previous', null)->assertJsonCount(0, 'today');
        $this->getJson('/juego/gimnasio/ejercicios/invalid/historial')->assertNotFound();
        $this->actingAs($owner);
        $this->getJson($url)->assertOk()->assertJsonPath('run_id', $newRun);
    }

    public function test_gym_history_handles_legacy_timed_records_and_same_day_visits(): void
    {
        $this->createCharacter();
        $url = '/juego/gimnasio/ejercicios/walking/historial';
        $this->activity('walking', ['minutes' => 4]);
        $this->travel(1)->day();
        $this->activity('walking', ['minutes' => 10]);
        $this->travel(1)->minute();
        $this->activity('walking', ['minutes' => 15]);
        $this->getJson($url)->assertOk()->assertJsonPath('previous.run_id', null)
            ->assertJsonPath('previous.date', '2027-01-05')->assertJsonCount(2, 'previous.entries')
            ->assertJsonPath('previous.entries.1.minutes', 15)->assertJsonPath('previous.entries.1.unit', null);
        $run = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
        $this->travel(1)->minute();
        $this->activity('walking', ['minutes' => 20, 'training_run_id' => $run]);
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'current')->assertJsonCount(2, 'previous.entries');
        $this->postJson("/juego/entrenamientos/$run/fin")->assertOk();
        $next = $this->postJson('/juego/entrenamientos', ['request_id' => (string) Str::uuid()])->assertCreated()->json('id');
        $this->getJson($url)->assertOk()->assertJsonPath('run_id', $next)->assertJsonPath('previous.run_id', $run)
            ->assertJsonCount(1, 'previous.entries')->assertJsonPath('previous.entries.0.minutes', 20)->assertJsonCount(3, 'today')->assertJsonCount(0, 'current');
    }

    public function test_private_exercise_is_usable_only_by_owner(): void
    {
        $this->createCharacter();
        $code = $this->postJson('/juego/ejercicios', [
            'name' => 'Mi press', 'equipment' => 'Barra', 'muscle_group' => 'Pecho', 'category' => 'strength',
        ])->assertCreated()->assertJsonPath('first_addition', true)->json('code');
        $week = array_fill(0, 7, [$code]);
        $this->putJson('/juego/rutina', compact('week'))->assertOk();
        $this->postJson('/juego/misiones/hoy')->assertOk()->assertJsonPath('missions.0.exercise.code', $code);
        $this->createCharacter();
        $this->getJson('/juego/rutina')->assertOk()->assertJsonMissing(['code' => $code]);
        $this->getJson('/juego/gimnasio/ejercicios/'.$code.'/historial')->assertNotFound();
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
        $this->assertStringContainsString('+60 XP', $this->notices()['mission:'.$id]['body']);
        $this->assertArrayNotHasKey('plan:2027-01-04', $this->notices());
        $this->postJson('/juego/aventura', ['action' => 'buy', 'code' => 'nova'])->assertConflict();
        foreach (['buy', 'buy', 'equip'] as $action) {
            $this->postJson('/juego/aventura', ['action' => $action, 'code' => 'mint'])->assertOk()->assertJsonPath('coins', 0);
        }
        $this->putJson("$url/$set", ['minutes' => 15])->assertOk()->assertJsonPath('xp_delta', -60);
        $this->assertArrayNotHasKey('mission:'.$id, $this->notices());
        $this->assertArrayHasKey('plan:2027-01-04', $this->notices());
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
        $this->assertArrayHasKey('quest:bonus:2027-01-04', $this->notices());
        $this->postJson('/juego/aventura', $input)->assertOk()->assertJsonPath('coins', 6);
        $this->assertArrayNotHasKey('quest:bonus:2027-01-04', $this->notices());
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
