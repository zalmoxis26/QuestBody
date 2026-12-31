<?php

namespace Database\Seeders;

use App\Models\Achievement;
use App\Models\Exercise;
use App\Models\Item;
use App\Models\MissionTemplate;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class GameContentSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $exercise = Exercise::updateOrCreate(['code' => 'pendulum_squat'], [
                'name' => 'Sentadilla en péndulo',
                'instructions' => 'Ajusta la máquina y los seguros. Apoya la espalda en el respaldo y coloca los pies firmes en la plataforma. Baja de forma controlada hasta un rango cómodo, manteniendo las rodillas en la dirección de los pies. Empuja la plataforma para volver sin bloquear bruscamente las rodillas. Comienza con una carga que puedas controlar y detente si sientes dolor.',
                'equipment' => 'Máquina de sentadilla en péndulo',
                'muscle_group' => 'Cuádriceps, glúteos',
                'image_key' => 'pendulum_squat',
                'image_alt' => 'Ilustración lateral de una máquina de sentadilla en péndulo y su plataforma.',
            ]);

            MissionTemplate::updateOrCreate(['code' => 'iron_legs'], [
                'exercise_id' => $exercise->id,
                'target_sets' => 3,
                'xp_reward' => 60,
                'strength_reward' => 1,
            ]);

            $item = Item::updateOrCreate(['code' => 'violet_wraps'], [
                'name' => 'Vendas violetas',
                'slot' => 'wrist',
                'asset_key' => 'violet_wraps',
            ]);

            Achievement::updateOrCreate(['code' => 'first_iron'], [
                'name' => 'Primer hierro',
                'item_id' => $item->id,
            ]);
        });
    }
}
