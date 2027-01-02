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

            foreach ([
                ['leg_press', 'Prensa de pierna', 'strength', 'Prensa', 'Cuádriceps, glúteos', 'Apoya espalda y pies. Flexiona las rodillas dentro de un rango cómodo y empuja con control.', 'Evita despegar la pelvis del respaldo.', 'pendulum_squat'],
                ['leg_curl', 'Curl femoral', 'strength', 'Máquina de curl femoral', 'Isquiotibiales', 'Alinea el eje de la máquina con las rodillas. Flexiona y vuelve despacio.', 'Evita balancearte o levantar la cadera.', ''],
                ['lat_pulldown', 'Jalón al pecho', 'strength', 'Polea alta', 'Espalda, bíceps', 'Ajusta el apoyo de muslos. Lleva la barra hacia la parte superior del pecho y vuelve con control.', 'No lleves la barra detrás de la nuca.', 'seated_row'],
                ['dumbbell_curl', 'Curl de bíceps', 'strength', 'Mancuernas', 'Bíceps', 'Mantén los codos cerca del torso y flexiona sin balancear el cuerpo.', 'Selecciona una carga que puedas controlar.', ''],
                ['shoulder_press', 'Press de hombro sentado', 'strength', 'Mancuernas o máquina', 'Hombros, tríceps', 'Con el torso apoyado, eleva las manos en un arco cómodo y baja despacio.', 'No arquees exageradamente la espalda.', ''],
                ['triceps_pushdown', 'Extensión de tríceps en polea', 'strength', 'Polea', 'Tríceps', 'Mantén los codos junto al torso y extiende los antebrazos con control.', 'Evita impulsarte con el cuerpo.', ''],
                ['calf_raise', 'Elevación de talones', 'strength', 'Máquina o apoyo estable', 'Gemelos', 'Eleva los talones lentamente y baja hasta un rango cómodo.', 'Utiliza un apoyo estable si es necesario.', ''],
                ['glute_bridge', 'Puente de glúteos', 'strength', 'Colchoneta', 'Glúteos, isquiotibiales', 'Túmbate con rodillas flexionadas y eleva la pelvis con control.', 'No exageres la extensión lumbar.', ''],
                ['walking', 'Caminata', 'cardio', 'Ninguno o caminadora', 'Cuerpo completo', 'Camina a un ritmo cómodo sobre una superficie segura.', 'Reduce el ritmo o descansa cuando lo necesites.', 'cycling'],
                ['cycling', 'Bicicleta estática', 'cardio', 'Bicicleta estática', 'Piernas, sistema cardiovascular', 'Ajusta el asiento y pedalea con resistencia cómoda.', 'Evita una resistencia que altere tu técnica.', 'walking'],
                ['elliptical', 'Elíptica', 'cardio', 'Máquina elíptica', 'Cuerpo completo', 'Sujeta las asas, apoya los pies y mueve los pedales a ritmo cómodo.', 'No te apoyes excesivamente en las asas.', 'cycling'],
                ['hip_mobility', 'Movilidad de cadera', 'mobility', 'Colchoneta', 'Cadera', 'Realiza movimientos suaves de cadera dentro de un rango cómodo.', 'No fuerces el rango ni rebotes.', ''],
                ['shoulder_mobility', 'Movilidad de hombros', 'mobility', 'Ninguno', 'Hombros', 'Haz círculos de hombros y elevaciones suaves sin tensión.', 'Detente si aparece dolor.', ''],
                ['ankle_mobility', 'Movilidad de tobillo', 'mobility', 'Pared o apoyo', 'Tobillos', 'Con apoyo estable, lleva la rodilla hacia delante sin levantar el talón, suavemente.', 'No fuerces el movimiento.', ''],
                ['balance', 'Equilibrio con apoyo', 'agility', 'Apoyo estable', 'Coordinación, equilibrio', 'De pie junto a un apoyo, alterna el peso entre los pies de manera controlada.', 'Mantén el apoyo cerca y evita superficies inestables.', ''],
                ['side_steps', 'Pasos laterales', 'agility', 'Espacio despejado', 'Coordinación, piernas', 'Da pasos laterales cortos y controlados, alternando direcciones.', 'Deja espacio libre y evita cambios bruscos.', 'balance'],
            ] as [$code, $name, $category, $equipment, $muscle, $instructions, $tips, $alternative]) {
                Exercise::updateOrCreate(['code' => $code], [
                    'name' => $name,
                    'category' => $category,
                    'equipment' => $equipment,
                    'muscle_group' => $muscle,
                    'instructions' => $instructions,
                    'tips' => $tips,
                    'alternative' => $alternative ?: null,
                    'image_key' => '',
                    'image_alt' => '',
                ]);
            }

            foreach ([
                ['bench_press', 'Press de banca', 'Barra y banco', 'Pecho, tríceps', 'Con un banco estable, coloca pies firmes, baja la barra de forma controlada y empuja manteniendo la postura.', 'Usa seguros o ayuda cuando sea necesario.', 'chest_press'],
                ['incline_press', 'Press inclinado con mancuernas', 'Mancuernas y banco', 'Pecho superior, tríceps', 'Apoya la espalda, baja las mancuernas con control y empuja sin golpearlas.', 'Evita un rango incómodo.', 'chest_press'],
                ['pec_deck', 'Aperturas en máquina', 'Máquina pec deck', 'Pecho', 'Ajusta el asiento y acerca los brazos con un movimiento controlado.', 'Evita llevar los hombros demasiado atrás.', 'chest_press'],
                ['one_arm_row', 'Remo unilateral', 'Mancuerna y banco', 'Espalda, bíceps', 'Apoya una mano y lleva la mancuerna hacia la cadera sin girar el torso.', 'Mantén el torso estable.', 'seated_row'],
                ['cable_row', 'Remo en polea', 'Polea baja', 'Espalda, bíceps', 'Con el tronco estable, lleva el agarre hacia el abdomen y regresa despacio.', 'No uses el impulso lumbar.', 'seated_row'],
                ['hammer_curl', 'Curl martillo', 'Mancuernas', 'Bíceps, antebrazo', 'Flexiona los codos con palmas enfrentadas y baja con control.', 'Evita balancear el torso.', 'dumbbell_curl'],
                ['preacher_curl', 'Curl predicador', 'Máquina o banco Scott', 'Bíceps', 'Apoya los brazos y flexiona sin levantar los codos del soporte.', 'Evita extender bruscamente el codo.', 'dumbbell_curl'],
                ['overhead_triceps', 'Extensión de tríceps sobre cabeza', 'Polea o mancuerna', 'Tríceps', 'Con una postura estable, extiende el codo sin mover excesivamente el brazo.', 'Usa rango cómodo.', 'triceps_pushdown'],
                ['hack_squat', 'Sentadilla hack', 'Máquina hack', 'Cuádriceps, glúteos', 'Ajusta los seguros, apoya el cuerpo y flexiona las rodillas con control.', 'Mantén los pies apoyados.', 'leg_press'],
                ['leg_extension', 'Extensión de pierna', 'Máquina de extensión', 'Cuádriceps', 'Alinea el eje con la rodilla y extiende suave; regresa con control.', 'No bloquees bruscamente las rodillas.', 'leg_press'],
                ['hip_thrust', 'Hip thrust', 'Banco o máquina', 'Glúteos', 'Apoya el torso, eleva la pelvis y baja con control.', 'Evita arquear la zona lumbar.', 'glute_bridge'],
                ['lateral_raise', 'Elevaciones laterales', 'Mancuernas', 'Hombros', 'Eleva los brazos a un rango cómodo y baja sin impulso.', 'Recuerda mantener el control.', 'shoulder_press'],
                ['face_pull', 'Face pull', 'Polea alta', 'Hombros, espalda alta', 'Lleva la cuerda hacia el rostro con control y regresa despacio.', 'Evita extender el cuello.', 'seated_row'],
                ['crunch', 'Crunch abdominal', 'Colchoneta', 'Abdomen, core', 'Túmbate con rodillas flexionadas y eleva suavemente el tronco antes de volver.', 'Evita tirar del cuello.', ''],
            ] as [$code, $name, $equipment, $muscle, $instructions, $tips, $alternative]) {
                Exercise::updateOrCreate(['code' => $code], [
                    'name' => $name, 'category' => 'strength', 'equipment' => $equipment,
                    'muscle_group' => $muscle, 'instructions' => $instructions,
                    'tips' => $tips, 'alternative' => $alternative ?: null,
                    'image_key' => '', 'image_alt' => '',
                ]);
            }

            foreach (array_chunk(ExerciseLibrary::rows(), 40) as $batch) {
                Exercise::upsert($batch, ['code'], ['name', 'category', 'equipment', 'muscle_group', 'instructions']);
            }

            $item = Item::updateOrCreate(['code' => 'violet_wraps'], [
                'name' => 'Vendas violetas',
                'slot' => 'wrist',
                'asset_key' => 'violet_wraps',
            ]);

            foreach (\App\Domain\Game\Gear::catalog() as $code => $gear) {
                Item::updateOrCreate(['code' => $code], [
                    'name' => $gear['name'], 'slot' => 'wrist', 'asset_key' => $code,
                ]);
            }

            Achievement::updateOrCreate(['code' => 'first_iron'], [
                'name' => 'Primer hierro',
                'item_id' => $item->id,
            ]);
        });
    }
}
