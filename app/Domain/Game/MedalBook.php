<?php

namespace App\Domain\Game;

use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class MedalBook
{
    public const RANKS = ['Piedra', 'Hierro', 'Bronce', 'Cobre', 'Plata', 'Oro', 'Diamante'];

    private const SESSIONS = [1, 3, 7, 15, 30, 60, 120];
    private const PRACTICE = [3, 10, 25, 50, 100, 250, 500];
    private const EXPLORER = [2, 3, 4, 5, 6, 8, 10];
    private const MINUTES = [1, 15, 40, 90, 180, 360, 720];

    // Code, title, requirement, collection, counter, seven thresholds, unit.
    public const MILESTONES = [
        ['first_avatar', 'El comienzo', 'Crea tu avatar y hazlo evolucionar entrenando en días distintos.', 'Trayectoria', 'consistency', [0, 2, 5, 10, 20, 50, 100], 'días'],
        ['first_cardio', 'En marcha', 'Acumula minutos de cardio.', 'Movimiento', 'cardio_minutes', self::MINUTES, 'min'],
        ['first_mobility', 'Sin rigidez', 'Acumula minutos de movilidad.', 'Movimiento', 'mobility_minutes', self::MINUTES, 'min'],
        ['first_agility', 'Reflejos', 'Acumula minutos de agilidad.', 'Movimiento', 'agility_minutes', self::MINUTES, 'min'],
        ['three_missions', 'Triple desafío', 'Completa misiones diarias.', 'Misiones', 'completed_missions', [3, 6, 9, 15, 21, 30, 60], 'misiones'],
        ['ten_missions', 'Voluntad de hierro', 'Acumula misiones a lo largo de tus semanas.', 'Misiones', 'completed_missions', [10, 25, 50, 100, 150, 200, 300], 'misiones'],
        ['three_days', 'Disciplina', 'Entrena en días distintos.', 'Constancia', 'consistency', [3, 6, 9, 12, 18, 24, 36], 'días'],
        ['seven_days', 'Paso firme', 'Suma días de actividad, aunque no sean consecutivos.', 'Constancia', 'consistency', [7, 14, 21, 28, 42, 56, 84], 'días'],
        ['cardio_60', 'Motor en marcha', 'Suma minutos de cardio a largo plazo.', 'Movimiento', 'cardio_minutes', [60, 120, 300, 600, 1200, 2400, 4800], 'min'],
        ['level_5', 'Veterano', 'Sube de nivel ganando XP.', 'Trayectoria', 'level', [5, 7, 9, 12, 15, 18, 20], 'nivel'],
        ['level_10', 'Campeón', 'Avanza por los niveles de campeón.', 'Trayectoria', 'level', [10, 13, 16, 19, 22, 25, 30], 'nivel'],
        ['level_25', 'Élite', 'Avanza desde el nivel 25 hasta el máximo.', 'Trayectoria', 'level', [25, 29, 33, 37, 41, 45, 50], 'nivel'],
        ['level_50', 'Leyenda', 'Alcanza el nivel 50 y sigue acumulando XP.', 'Trayectoria', 'total_xp', [63700, 65000, 70000, 75000, 80000, 90000, 100000], 'XP'],
        ['sets_15', 'Forja', 'Registra series de fuerza.', 'Fuerza', 'strength_sets', [15, 25, 40, 60, 90, 120, 160], 'series'],
        ['sets_50', 'Titán', 'Mantén el hábito de registrar series de fuerza.', 'Fuerza', 'strength_sets', [50, 80, 120, 160, 250, 400, 600], 'series'],
        ['sets_150', 'Coloso', 'Acumula series de fuerza a largo plazo.', 'Fuerza', 'strength_sets', [150, 300, 500, 800, 1200, 1800, 2500], 'series'],
        ['missions_50', 'Imparable', 'Suma misiones completadas a largo plazo.', 'Misiones', 'completed_missions', [50, 100, 150, 250, 400, 600, 1000], 'misiones'],
        ['days_30', 'Ritmo propio', 'Acumula días activos a largo plazo.', 'Constancia', 'consistency', [30, 60, 100, 150, 200, 270, 365], 'días'],
        ['mobility_60', 'Fluidez', 'Suma minutos de movilidad a largo plazo.', 'Movimiento', 'mobility_minutes', [60, 120, 240, 360, 600, 900, 1500], 'min'],
        ['agility_60', 'Relámpago', 'Suma minutos de agilidad a largo plazo.', 'Movimiento', 'agility_minutes', [60, 120, 240, 360, 600, 900, 1500], 'min'],
    ];

    private const MORE = [
        ['first_iron', 'Primer hierro', 'Completa misiones de fuerza. La primera desbloquea las vendas violetas.', 'Fuerza', 'strength_wins', self::SESSIONS, 'misiones'],
        ['repetitions', 'Una más', 'Acumula repeticiones de fuerza.', 'Fuerza', 'reps', [25, 100, 250, 500, 1000, 2500, 5000], 'reps'],
        ['volume', 'Carga total', 'Suma el peso por las repeticiones de cada serie. Las libras se convierten a kilos.', 'Fuerza', 'volume', [500, 2000, 5000, 15000, 35000, 70000, 150000], 'kg'],
        ['power', 'Potencia', 'Gana puntos de fuerza con misiones y series extra.', 'Fuerza', 'strength', [2, 5, 12, 25, 50, 100, 200], 'puntos'],
        ['iron_days', 'Días de hierro', 'Entrena fuerza en días distintos.', 'Fuerza', 'strength_days', [2, 5, 10, 20, 40, 80, 160], 'días'],
        ['extras', 'Por mi cuenta', 'Registra series o actividades fuera de las misiones.', 'Entrenamiento', 'extras', self::PRACTICE, 'registros'],
        ['finished', 'Sesión cerrada', 'Inicia y finaliza entrenamientos con al menos un registro.', 'Entrenamiento', 'finished', self::SESSIONS, 'sesiones'],
        ['warmup', 'Motores listos', 'Marca series extra como calentamiento.', 'Entrenamiento', 'warmup', self::SESSIONS, 'series'],
        ['supersets', 'En pareja', 'Registra series de superserie A o B.', 'Entrenamiento', 'supersets', [2, 6, 12, 24, 50, 100, 200], 'series'],
        ['drop', 'En descenso', 'Registra series descendentes.', 'Entrenamiento', 'drop', self::SESSIONS, 'series'],
        ['rpe', 'Escucha tu cuerpo', 'Anota tu esfuerzo percibido (RPE).', 'Entrenamiento', 'rpe', self::PRACTICE, 'registros'],
        ['rir', 'En reserva', 'Anota las repeticiones en reserva (RIR).', 'Entrenamiento', 'rir', self::PRACTICE, 'registros'],
        ['records', 'Superación', 'Mejora una marca personal anterior. El primer registro sirve de referencia.', 'Entrenamiento', 'records', self::SESSIONS, 'mejoras'],
        ['record_days', 'Sigo creciendo', 'Supera una marca en días distintos.', 'Entrenamiento', 'record_days', [2, 4, 8, 16, 30, 50, 75], 'días'],
        ['timed', 'Contra el reloj', 'Suma minutos de cardio, agilidad y movilidad.', 'Movimiento', 'timed', [45, 90, 180, 360, 720, 1440, 2880], 'min'],
        ['timed_entries', 'En movimiento', 'Registra tandas de actividad por tiempo.', 'Movimiento', 'timed_entries', [5, 10, 20, 40, 75, 125, 200], 'tandas'],
        ['cardio_days', 'Buen pulso', 'Haz cardio en días distintos.', 'Movimiento', 'cardio_days', [2, 4, 8, 16, 30, 60, 120], 'días'],
        ['mobility_days', 'Sin nudos', 'Practica movilidad en días distintos.', 'Movimiento', 'mobility_days', [2, 4, 8, 16, 30, 60, 120], 'días'],
        ['agility_days', 'Pies ligeros', 'Practica agilidad en días distintos.', 'Movimiento', 'agility_days', [2, 4, 8, 16, 30, 60, 120], 'días'],
        ['quest_days', 'Misión cumplida', 'Completa al menos una misión en días distintos.', 'Misiones', 'quest_days', [2, 5, 10, 20, 40, 80, 160], 'días'],
        ['mission_variety', 'Sin fronteras', 'Completa misiones con ejercicios diferentes.', 'Misiones', 'mission_variety', [3, 5, 8, 12, 18, 25, 40], 'ejercicios'],
        ['cardio_wins', 'Ruta cumplida', 'Completa misiones de cardio.', 'Misiones', 'cardio_wins', self::SESSIONS, 'misiones'],
        ['mobility_wins', 'Misión flexible', 'Completa misiones de movilidad.', 'Misiones', 'mobility_wins', self::SESSIONS, 'misiones'],
        ['agility_wins', 'Paso veloz', 'Completa misiones de agilidad.', 'Misiones', 'agility_wins', self::SESSIONS, 'misiones'],
        ['rewards', 'Botín', 'Reclama premios de retos y cofres que sigan cumpliendo su objetivo.', 'Misiones', 'rewards', self::SESSIONS, 'premios'],
        ['xp', 'Chispa', 'Gana experiencia entrenando.', 'Trayectoria', 'training_xp', [100, 300, 750, 1500, 3000, 6000, 12000], 'XP'],
        ['shop_collector', 'Coleccionista', 'Compra artículos diferentes en la tienda de QuestBody.', 'Tienda', 'shop_purchases', [1, 3, 5, 10, 15, 23, 33], 'artículos'],
        ['shop_spender', 'Tesoro invertido', 'Acumula monedas gastadas en compras de la tienda.', 'Tienda', 'shop_spent', [6, 25, 75, 150, 350, 750, 1400], 'monedas'],
        ['century', 'Día de cien', 'Gana al menos 100 XP en días distintos.', 'Trayectoria', 'century', self::SESSIONS, 'días'],
        ['weeks', 'Semana a semana', 'Entrena en semanas distintas, de lunes a domingo.', 'Constancia', 'weeks', [2, 4, 8, 12, 18, 26, 52], 'semanas'],
        ['months', 'Vuelta al sol', 'Entrena en meses distintos.', 'Constancia', 'months', [2, 3, 4, 5, 6, 9, 12], 'meses'],
        ['mixed_days', 'Equilibrio', 'Combina fuerza y actividad por tiempo en el mismo día.', 'Constancia', 'mixed_days', self::SESSIONS, 'días'],
        ['varied_days', 'Trío dinámico', 'Registra tres ejercicios diferentes en un día.', 'Constancia', 'varied_days', self::SESSIONS, 'días'],
        ['variety', 'Exploración', 'Prueba ejercicios distintos de cualquier categoría.', 'Biblioteca', 'variety', [5, 10, 20, 35, 50, 75, 100], 'ejercicios'],
        ['originals', 'Sello personal', 'Entrena con ejercicios distintos creados por ti.', 'Biblioteca', 'originals', self::SESSIONS, 'ejercicios'],
        ['created', 'A mi manera', 'Crea ejercicios en tu biblioteca privada.', 'Biblioteca', 'created', [1, 2, 3, 5, 8, 12, 20], 'ejercicios'],
        ['planned', 'Mi lista', 'Añade ejercicios diferentes a Hoy. Se cuenta cada ejercicio una vez entre todos los días guardados.', 'Biblioteca', 'planned', [1, 3, 5, 8, 12, 20, 35], 'ejercicios'],
        ['schedule', 'Estrategia', 'Personaliza tu rutina semanal con ejercicios distintos. Se cuenta la semana guardada.', 'Biblioteca', 'schedule', [4, 6, 9, 12, 15, 20, 25], 'ejercicios'],
        ['machine', 'Engranajes', 'Registra series en máquinas.', 'Equipo', 'machine', self::PRACTICE, 'series'],
        ['free', 'Peso libre', 'Registra series con peso libre.', 'Equipo', 'free', self::PRACTICE, 'series'],
        ['bands', 'Tensión', 'Registra series con bandas elásticas.', 'Equipo', 'bands', self::PRACTICE, 'series'],
        ['bodyweight', 'Mi propio peso', 'Registra series de fuerza con peso corporal.', 'Equipo', 'bodyweight', self::PRACTICE, 'series'],
        ['dumbbells', 'Dos manos', 'Registra series con mancuernas.', 'Equipo', 'dumbbells', self::PRACTICE, 'series'],
        ['barbell', 'Bajo la barra', 'Registra series de peso libre con barra.', 'Equipo', 'barbell', self::PRACTICE, 'series'],
        ['cables', 'Polea maestra', 'Registra series en polea.', 'Equipo', 'cables', self::PRACTICE, 'series'],
        ['triad', 'Día perfecto', 'Completa tres misiones el mismo día.', 'Secretas', 'perfect', self::SESSIONS, 'días'],
        ['treasure', 'Cazatesoros', 'Abre cofres semanales o de temporada.', 'Secretas', 'chests', [1, 2, 3, 5, 8, 12, 20], 'cofres'],
        ['versatile', 'Multiclase', 'Desarrolla los cuatro atributos. Cuenta la puntuación más baja entre los cuatro.', 'Secretas', 'balanced', [1, 3, 5, 10, 15, 25, 50], 'puntos'],
    ];

    private const GROUPS = [
        'chest' => ['Pecho', 'Coraza', 'Empuje maestro'],
        'back' => ['Espalda', 'Alas de acero', 'Mil remos'],
        'arms' => ['Brazos', 'Brazos de roca', 'Agarre experto'],
        'legs' => ['Piernas', 'Raíces', 'Paso gigante'],
        'shoulders' => ['Hombros', 'Atlas', 'Horizonte'],
        'core' => ['Abdomen', 'Centro firme', 'Eje perfecto'],
    ];

    private static function definitions(): iterable
    {
        yield from self::MILESTONES;
        yield from self::MORE;
        foreach (RankPath::RANKS as $index => [$code, $name, , , , $reward]) {
            $steps = RankPath::thresholds($index);
            $goals = array_map(fn ($n) => $steps[0] + intdiv(($steps[1] - $steps[0]) * $n, 2), range(2, 8));
            yield ['rank_'.$code, 'Ascenso de '.$name,
                "Avanza desde $name II hasta $name V para ganar el marco $reward.",
                'Trayectoria', 'total_xp', $goals, 'XP'];
        }
        foreach (self::GROUPS as $code => [$group, $title, $variety]) {
            $muscle = strtolower($group);
            yield [$code, $title, "Registra series de $muscle.", 'Músculos', $code, self::PRACTICE, 'series'];
            yield ['variety_'.$code, $variety, "Prueba ejercicios distintos de $muscle.", 'Músculos', 'variety_'.$code, self::EXPLORER, 'ejercicios'];
        }
    }

    public static function collect(Player $player, array $report, array $stats, array $adventure): array
    {
        $counts = $stats + $report['medal_counts'] + [
            'rewards' => $adventure['rewards'], 'chests' => $adventure['chests'],
            'balanced' => min($stats['strength'], $stats['resistance'], $stats['agility'], $stats['flexibility']),
            'planned' => DB::table('player_daily_exercises')->where('player_id', $player->id)->distinct()->count('exercise_id'),
            'created' => DB::table('exercises')->where('owner_id', $player->id)->count(),
            'schedule' => $player->weekly_routine ? count(array_unique(array_merge(...$player->weekly_routine))) : 0,
        ];
        $peaks = $player->medal_peaks ?? [];
        $medals = [];
        $secret = 0;
        foreach (self::definitions() as [$code, $name, $criterion, $group, $counter, $goals, $unit]) {
            $current = (int) ($counts[$counter] ?? 0);
            $tier = count(array_filter($goals, fn ($goal) => $current >= $goal));
            $target = $goals[$tier] ?? end($goals);
            $peak = $peaks[$code]['tier'] ?? 0;
            $pending = $tier > $peak;
            if ($group === 'Secretas') {
                $secret++;
                if (! $tier) {
                    $name = 'Secreto '.$secret;
                    $criterion = 'Descubre este logro entrenando y explorando los retos.';
                    $current = 0;
                    $target = 1;
                    $goals = [];
                    $unit = '';
                }
            }
            $medals[] = compact('code', 'name', 'criterion', 'group', 'current', 'target', 'tier', 'goals', 'unit', 'pending') + [
                'rank' => self::RANKS[$tier - 1] ?? null,
                'previous' => $pending ? $peak : ($peaks[$code]['previous'] ?? 0),
                'date' => $pending ? $report['local_date'] : ($tier === $peak ? ($peaks[$code]['date'] ?? null) : null),
            ];
        }

        return $medals;
    }

    /** Called under the player lock. Corrections affect current tiers, never the highest one already shown. */
    public static function celebrate(Player $player, array $medals): array
    {
        $events = array_values(array_filter($medals, fn ($medal) => $medal['pending']));
        if ($events) {
            $peaks = $player->medal_peaks ?? [];
            foreach ($events as $medal) {
                $peaks[$medal['code']] = array_intersect_key($medal, array_flip(['tier', 'previous', 'date']));
            }
            $player->forceFill(['medal_peaks' => $peaks])->save();
        }

        return $events;
    }
}
