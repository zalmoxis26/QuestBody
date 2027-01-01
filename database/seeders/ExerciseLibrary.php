<?php

namespace Database\Seeders;

use Illuminate\Support\Str;

final class ExerciseLibrary
{
    /** Variants share their movement pattern but have distinct equipment and records. */
    public static function rows(): array
    {
        $rows = [];
        foreach (self::GROUPS as [$category, $muscle, $cue, $variants]) {
            foreach ($variants as [$name, $equipment]) {
                $rows[] = [
                    'code' => 'qb-'.Str::slug($name), 'name' => $name,
                    'equipment' => $equipment, 'category' => $category, 'muscle_group' => $muscle,
                    'instructions' => $cue, 'tips' => null, 'alternative' => null,
                    'image_key' => '', 'image_alt' => '', 'created_at' => now(), 'updated_at' => now(),
                ];
            }
        }

        return $rows;
    }

    private const GROUPS = [
        ['strength', 'Pecho, tríceps', 'Con la espalda apoyada, empuja al frente y vuelve en control.', [
            ['Press plano con mancuernas', 'Banco y mancuernas'],
            ['Press inclinado con barra', 'Banco inclinado y barra'],
            ['Press declinado con barra', 'Banco declinado y barra'],
            ['Press declinado con mancuernas', 'Banco declinado y mancuernas'],
            ['Press en el suelo', 'Mancuernas'],
            ['Press horizontal en Smith', 'Smith y banco'],
            ['Press convergente inclinado', 'Máquina convergente'],
            ['Press unilateral en máquina', 'Máquina de pecho'],
            ['Press con agarre neutro', 'Banco y mancuernas'],
        ]],
        ['strength', 'Pecho, tríceps', 'Mantén el tronco alineado y flexiona los codos antes de empujar.', [
            ['Flexiones clásicas', 'Peso corporal'], ['Flexiones inclinadas', 'Banco estable'],
            ['Flexiones de rodillas', 'Colchoneta'], ['Flexiones contra pared', 'Pared'],
            ['Flexiones con pies elevados', 'Banco estable'], ['Flexiones con agarres', 'Soportes'],
        ]],
        ['strength', 'Pecho', 'Acerca los brazos en arco con los codos ligeramente flexionados.', [
            ['Aperturas en banco plano', 'Mancuernas y banco'], ['Aperturas inclinadas', 'Mancuernas y banco'],
            ['Cruces en polea alta', 'Poleas'], ['Cruces en polea baja', 'Poleas'],
            ['Aperturas con banda', 'Banda elástica'],
        ]],
        ['strength', 'Espalda, bíceps', 'Lleva los codos hacia atrás sin girar el tronco. Regresa despacio.', [
            ['Remo con barra', 'Barra'], ['Remo con barra T', 'Barra T'],
            ['Remo con apoyo de pecho', 'Banco y mancuernas'], ['Remo en máquina unilateral', 'Máquina'],
            ['Remo sentado con banda', 'Banda elástica'], ['Remo invertido', 'Barra fija baja'],
            ['Remo alto en polea', 'Polea'], ['Remo en suspensión', 'Cintas de suspensión'],
            ['Remo en Smith', 'Smith'], ['Remo con peso ruso', 'Pesa rusa'],
        ]],
        ['strength', 'Espalda, bíceps', 'Dirige los codos hacia el torso con un movimiento vertical sin balanceos.', [
            ['Dominadas pronas', 'Barra fija'], ['Dominadas supinas', 'Barra fija'],
            ['Dominadas neutras', 'Barras paralelas altas'], ['Dominadas asistidas', 'Máquina asistida'],
            ['Jalón con agarre neutro', 'Polea y asa doble'], ['Jalón unilateral', 'Polea alta'],
            ['Jalón supino', 'Polea alta'], ['Jalón con banda', 'Banda anclada'],
        ]],
        ['strength', 'Espalda, dorsales', 'Lleva los brazos hacia el torso con los codos apenas flexionados.', [
            ['Pullover con mancuerna', 'Banco y mancuerna'], ['Pullover en máquina', 'Máquina'],
            ['Pullover de pie en polea', 'Polea alta'],
        ]],
        ['strength', 'Bíceps, antebrazos', 'Flexiona los codos manteniendo estables los hombros y controla el regreso.', [
            ['Curl con barra recta', 'Barra'], ['Curl con barra Z', 'Barra Z'],
            ['Curl inclinado', 'Banco y mancuernas'], ['Curl concentrado', 'Mancuerna'],
            ['Curl araña', 'Banco y mancuernas'], ['Curl en polea baja', 'Polea'],
            ['Curl con banda', 'Banda elástica'], ['Curl inverso', 'Barra Z'],
            ['Curl martillo con cuerda', 'Polea y cuerda'], ['Curl bayesiano', 'Polea baja'],
            ['Curl en máquina bilateral', 'Máquina de bíceps'],
        ]],
        ['strength', 'Tríceps', 'Extiende los codos sin mover los hombros y vuelve lentamente.', [
            ['Extensión de tríceps con cuerda', 'Polea alta'], ['Press francés con barra Z', 'Barra Z y banco'],
            ['Patada de tríceps', 'Mancuerna'], ['Extensión unilateral de tríceps', 'Polea'],
            ['Extensión de tríceps acostado', 'Banco y mancuernas'], ['Extensión de tríceps con banda', 'Banda elástica'],
            ['Extensión de tríceps en máquina', 'Máquina'], ['Extensión cruzada de tríceps', 'Poleas'],
        ]],
        ['strength', 'Tríceps, pecho', 'Empuja con los brazos cerca del tronco en un recorrido cómodo.', [
            ['Flexiones cerradas', 'Peso corporal'], ['Press de banca cerrado', 'Barra y banco'],
            ['Fondos asistidos', 'Máquina asistida'], ['Fondos en paralelas', 'Paralelas'],
        ]],
        ['strength', 'Antebrazos', 'Apoya los antebrazos y mueve las muñecas sin impulso.', [
            ['Curl de muñeca', 'Mancuernas'], ['Extensión de muñeca', 'Mancuernas'],
            ['Pronación y supinación', 'Mancuerna ligera'],
        ]],
        ['strength', 'Cuádriceps, glúteos', 'Flexiona rodillas y caderas con los pies firmes y vuelve a extenderlas.', [
            ['Sentadilla libre', 'Barra y rack'], ['Sentadilla frontal', 'Barra y rack'],
            ['Sentadilla goblet', 'Mancuerna'], ['Sentadilla al cajón', 'Cajón estable'],
            ['Sentadilla en Smith', 'Smith'], ['Sentadilla con cinturón', 'Máquina belt squat'],
            ['Sentadilla sumo', 'Pesa rusa'], ['Sentadilla con peso corporal', 'Peso corporal'],
            ['Sentadilla con landmine', 'Barra con pivote'], ['Sentadilla en máquina V', 'Máquina V'],
            ['Prensa horizontal', 'Máquina horizontal'], ['Prensa unilateral', 'Prensa'],
        ]],
        ['strength', 'Cuádriceps, glúteos', 'Alterna las piernas con una bajada controlada y apoya bien el pie delantero.', [
            ['Desplantes caminando', 'Mancuernas'], ['Desplante hacia atrás', 'Peso corporal'],
            ['Desplante lateral', 'Peso corporal'], ['Sentadilla búlgara', 'Banco estable'],
            ['Sentadilla dividida', 'Mancuernas'], ['Subida al cajón', 'Plataforma estable'],
            ['Desplante en Smith', 'Smith'],
        ]],
        ['strength', 'Isquiotibiales, glúteos', 'Desplaza la cadera hacia atrás, conserva el tronco estable y extiende la cadera.', [
            ['Peso muerto rumano con barra', 'Barra'], ['Peso muerto rumano con mancuernas', 'Mancuernas'],
            ['Peso muerto rumano unilateral', 'Mancuerna'], ['Peso muerto con pesa rusa', 'Pesa rusa'],
            ['Peso muerto convencional', 'Barra'], ['Peso muerto sumo', 'Barra'],
            ['Peso muerto con barra hexagonal', 'Barra hexagonal'], ['Pull through', 'Polea baja'],
            ['Extensiones de cadera en banco', 'Banco de 45 grados'],
        ]],
        ['strength', 'Isquiotibiales', 'Flexiona las rodillas llevando los talones hacia la cadera sin impulso.', [
            ['Curl femoral sentado', 'Máquina'], ['Curl femoral tumbado', 'Máquina'],
            ['Curl femoral de pie', 'Máquina'], ['Curl femoral en pelota', 'Pelota de ejercicio'],
            ['Curl femoral deslizante', 'Discos deslizantes'],
        ]],
        ['strength', 'Glúteos', 'Extiende la cadera manteniendo la pelvis estable y regresa despacio.', [
            ['Hip thrust con barra', 'Barra y banco'], ['Hip thrust unilateral', 'Banco'],
            ['Puente de glúteo unilateral', 'Colchoneta'], ['Patada de glúteo en polea', 'Polea y tobillera'],
            ['Patada de glúteo en máquina', 'Máquina'], ['Patada en cuadrupedia', 'Colchoneta'],
        ]],
        ['strength', 'Glúteos, abductores', 'Separa las piernas de forma controlada sin inclinar el tronco.', [
            ['Abducción en máquina', 'Máquina'], ['Abducción de pie en polea', 'Polea y tobillera'],
            ['Abducción lateral tumbado', 'Colchoneta'], ['Almejas con banda', 'Minibanda'],
        ]],
        ['strength', 'Aductores', 'Acerca la pierna al centro del cuerpo y controla la vuelta.', [
            ['Aducción en máquina', 'Máquina'], ['Aducción con polea', 'Polea y tobillera'],
        ]],
        ['strength', 'Gemelos', 'Eleva y baja los talones de forma controlada, sin rebotes.', [
            ['Gemelos sentado', 'Máquina'], ['Gemelos en prensa', 'Prensa'],
            ['Gemelos unilateral', 'Apoyo estable'], ['Gemelos en Smith', 'Smith'],
        ]],
        ['strength', 'Hombros, tríceps', 'Empuja hacia arriba sin tomar impulso y regresa con control.', [
            ['Press militar de pie', 'Barra'], ['Press Arnold', 'Mancuernas'],
            ['Press de hombro unilateral', 'Mancuerna'], ['Press de hombros en Smith', 'Smith y banco'],
            ['Press de hombros con banda', 'Banda elástica'], ['Press landmine unilateral', 'Barra con pivote'],
        ]],
        ['strength', 'Hombros', 'Eleva los brazos dentro de un rango cómodo sin balancear el torso.', [
            ['Elevación frontal con disco', 'Disco'], ['Elevación frontal en polea', 'Polea baja'],
            ['Elevación frontal alterna', 'Mancuernas'], ['Elevación lateral en polea', 'Polea baja'],
            ['Elevación lateral en máquina', 'Máquina'], ['Elevación lateral con banda', 'Banda elástica'],
            ['Elevaciones en Y', 'Banco inclinado'], ['Elevación lateral sentado', 'Mancuernas y banco'],
        ]],
        ['strength', 'Hombros, espalda alta', 'Abre los brazos con una ligera flexión del codo sin elevar los hombros.', [
            ['Pájaros con mancuernas', 'Mancuernas'], ['Aperturas inversas en máquina', 'Pec deck'],
            ['Aperturas inversas en polea', 'Poleas'], ['Separaciones con banda', 'Banda elástica'],
        ]],
        ['strength', 'Abdomen, core', 'Acerca la pelvis al torso de forma controlada sin tirar del cuello.', [
            ['Crunch inverso', 'Colchoneta'], ['Crunch en polea', 'Polea alta y cuerda'],
            ['Crunch en máquina', 'Máquina'], ['Elevaciones de rodillas colgado', 'Barra fija'],
            ['Elevaciones de rodilla en paralelas', 'Silla romana'], ['Elevación de piernas tumbado', 'Colchoneta'],
        ]],
        ['strength', 'Abdomen, core', 'Mantén la pelvis estable durante cada repetición y vuelve al centro.', [
            ['Dead bug', 'Colchoneta'], ['Bird dog', 'Colchoneta'], ['Press Pallof', 'Polea'],
            ['Press Pallof con banda', 'Banda elástica'], ['Toques de talones', 'Colchoneta'],
            ['Plancha con toque de hombro', 'Colchoneta'], ['Rueda abdominal', 'Rueda y colchoneta'],
        ]],
        ['cardio', 'Cuerpo completo', 'Registra el tiempo efectivo de movimiento a tu ritmo.', [
            ['Caminata con inclinación', 'Caminadora'], ['Trote en pista', 'Pista'],
            ['Carrera en caminadora', 'Caminadora'], ['Senderismo', 'Exterior'],
            ['Bicicleta al aire libre', 'Bicicleta'], ['Bicicleta reclinada', 'Bicicleta reclinada'],
            ['Remo ergómetro', 'Remadora'], ['Escaladora', 'Máquina de escaleras'],
            ['Salto de cuerda', 'Cuerda'], ['Natación', 'Alberca'],
            ['Bicicleta de aire', 'Air bike'], ['Baile aeróbico', 'Espacio libre'],
        ]],
        ['mobility', 'Movilidad general', 'Trabaja con movimientos lentos sin forzar el rango. Registra los minutos.', [
            ['Rotaciones torácicas', 'Colchoneta'], ['Gato y vaca', 'Colchoneta'],
            ['Movilidad de muñeca', 'Sin equipo'], ['Transiciones de cadera 90/90', 'Colchoneta'],
            ['Deslizamientos de hombros en pared', 'Pared'], ['Movilidad de columna torácica', 'Rodillo'],
            ['Movilidad de rodilla', 'Apoyo estable'], ['Rotación de antebrazo', 'Sin equipo'],
        ]],
        ['agility', 'Coordinación', 'Registra los minutos de práctica de coordinación en un espacio despejado.', [
            ['Escalera de agilidad', 'Escalera plana'], ['Zigzag entre conos', 'Conos'],
            ['Marcha cruzada', 'Sin equipo'], ['Pasos en cuadrícula', 'Marcas en el suelo'],
            ['Coordinación con pelota', 'Pelota'], ['Desplazamiento en ocho', 'Conos'],
        ]],
    ];
}
