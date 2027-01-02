import type { MissionSummary, TrainingExercise } from './types';

export const routineGroups = ['Pecho', 'Espalda', 'Brazos', 'Piernas', 'Hombros', 'Abdomen', 'Cardio', 'Movilidad', 'Agilidad'] as const;
export type RoutineGroup = typeof routineGroups[number];
export const routineDayLimit = 10;
export const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function exerciseGroup(exercise: Pick<MissionSummary['exercise'], 'category' | 'muscle_group'>): RoutineGroup {
    if (exercise.category === 'cardio') return 'Cardio';
    if (exercise.category === 'mobility') return 'Movilidad';
    if (exercise.category === 'agility') return 'Agilidad';
    const muscle = normalize(exercise.muscle_group.split(',')[0]);
    if (/pecho/.test(muscle)) return 'Pecho';
    if (/espalda/.test(muscle)) return 'Espalda';
    if (/biceps|triceps|antebrazo|brazo/.test(muscle)) return 'Brazos';
    if (/hombro/.test(muscle)) return 'Hombros';
    if (/abdomen|core/.test(muscle)) return 'Abdomen';
    return 'Piernas';
}

// Prefer complementary movements from the existing library. These are suggestions,
// and each selected exercise remains individually editable.
const suggestions: Record<RoutineGroup, string[]> = {
    Pecho: ['bench_press', 'incline_press', 'pec_deck', 'chest_press', 'qb-cruces-en-polea-alta', 'qb-flexiones-clasicas'],
    Espalda: ['lat_pulldown', 'seated_row', 'one_arm_row', 'qb-pullover-en-maquina', 'qb-remo-con-apoyo-de-pecho', 'qb-dominadas-asistidas'],
    Brazos: ['dumbbell_curl', 'triceps_pushdown', 'hammer_curl', 'overhead_triceps', 'preacher_curl', 'qb-extension-de-triceps-en-maquina'],
    Piernas: ['leg_press', 'leg_curl', 'hip_thrust', 'calf_raise', 'leg_extension', 'qb-desplante-hacia-atras'],
    Hombros: ['shoulder_press', 'lateral_raise', 'face_pull', 'qb-pajaros-con-mancuernas', 'qb-elevacion-lateral-en-polea', 'qb-elevaciones-en-y'],
    Abdomen: ['crunch', 'qb-dead-bug', 'qb-crunch-inverso', 'qb-press-pallof', 'qb-bird-dog', 'qb-elevacion-de-piernas-tumbado'],
    Cardio: ['walking', 'cycling', 'elliptical', 'qb-remo-ergometro', 'qb-caminata-con-inclinacion', 'qb-baile-aerobico'],
    Movilidad: ['hip_mobility', 'shoulder_mobility', 'ankle_mobility', 'qb-rotaciones-toracicas', 'qb-gato-y-vaca', 'qb-movilidad-de-muneca'],
    Agilidad: ['balance', 'side_steps', 'qb-escalera-de-agilidad', 'qb-pasos-en-cuadricula', 'qb-marcha-cruzada', 'qb-desplazamiento-en-ocho'],
};

export type RoutineHistoryDay = { date: string; codes: string[] };

type CatalogExercise = Pick<TrainingExercise, 'code' | 'name' | 'category' | 'muscle_group'>;

export function groupCount(catalog: CatalogExercise[], selected: string[], group: RoutineGroup) {
    const codes = new Set(selected);
    return catalog.filter(exercise => codes.has(exercise.code) && exerciseGroup(exercise) === group).length;
}

// Ignore the target day itself and future records; a group can include exercises
// from both daily missions and extras. A custom earlier calendar day is useful
// when the player has not yet logged a workout for this group.
export function previousRoutine(catalog: CatalogExercise[], group: RoutineGroup, targetDate: string,
    history: RoutineHistoryDay[], planned: RoutineHistoryDay[]) {
    const matching = new Set(catalog.filter(exercise => exerciseGroup(exercise) === group).map(exercise => exercise.code));
    for (const [source, days] of [['history', history], ['plan', planned]] as const) {
        const previous = days.filter(day => day.date < targetDate && day.codes.some(code => matching.has(code)))
            .sort((a, b) => b.date.localeCompare(a.date))[0];
        if (previous) {
            return { source, date: previous.date, codes: [...new Set(previous.codes.filter(code => matching.has(code)))] };
        }
    }
    return null;
}

export function fillRoutineGroup(catalog: CatalogExercise[], selected: string[], group: RoutineGroup, target: 4 | 6, previousCodes: string[] = []) {
    const existing = groupCount(catalog, selected, group);
    const wanted = Math.max(0, target - existing);
    const capacity = Math.max(0, routineDayLimit - selected.length);
    const preferred = [...new Set([...previousCodes, ...suggestions[group]])];
    const order = new Map(preferred.map((code, i) => [code, i]));
    const used = new Set(selected);
    const candidates = catalog.filter(exercise => exerciseGroup(exercise) === group && !used.has(exercise.code))
        .sort((a, b) => (order.get(a.code) ?? preferred.length) - (order.get(b.code) ?? preferred.length)
            || a.name.localeCompare(b.name, 'es') || a.code.localeCompare(b.code));
    const added: string[] = [];
    for (const candidate of candidates) {
        if (added.length >= Math.min(wanted, capacity)) break;
        if (used.has(candidate.code)) continue;
        used.add(candidate.code);
        added.push(candidate.code);
    }

    return {
        codes: [...selected, ...added], added,
        count: existing + added.length, target,
        limited: existing + added.length < target && selected.length + added.length === routineDayLimit,
    };
}
