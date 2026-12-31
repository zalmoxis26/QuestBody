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

            foreach ([
                ['code' => 'chest_press', 'name' => 'Press de pecho en máquina', 'equipment' => 'Máquina de press de pecho', 'muscle' => 'Pecho, tríceps', 'template' => 'chest_power', 'instructions' => 'Ajusta el asiento, apoya la espalda y empuja las asas de forma controlada. Regresa lentamente sin perder la postura.'],
                ['code' => 'seated_row', 'name' => 'Remo sentado en máquina', 'equipment' => 'Máquina de remo', 'muscle' => 'Espalda, bíceps', 'template' => 'back_power', 'instructions' => 'Ajusta el asiento, mantén el torso estable y lleva las asas hacia ti. Regresa lentamente sin dejar caer el peso.'],
            ] as $data) {
                $extra = Exercise::updateOrCreate(['code' => $data['code']], [
                    'name' => $data['name'],
                    'instructions' => $data['instructions'],
                    'equipment' => $data['equipment'],
                    'muscle_group' => $data['muscle'],
                    'image_key' => '',
                    'image_alt' => '',
                ]);
                MissionTemplate::updateOrCreate(['code' => $data['template']], [
                    'exercise_id' => $extra->id,
                    'target_sets' => 3,
                    'xp_reward' => 60,
                    'strength_reward' => 1,
                ]);
            }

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
