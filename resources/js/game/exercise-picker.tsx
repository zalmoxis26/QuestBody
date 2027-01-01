import { Activity, BicepsFlexed, Check, ChevronRight, Dumbbell, Footprints, HeartPulse, MoveUp, PersonStanding, Plus, Search, Shield, Waypoints, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { playGameSound } from './game-sound';
import type { MissionSummary, TrainingExercise } from './types';

const groups = ['Todos', 'Pecho', 'Espalda', 'Brazos', 'Piernas', 'Hombros', 'Abdomen', 'Cardio', 'Movilidad', 'Agilidad'] as const;
type Group = typeof groups[number];
const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function exerciseGroup(exercise: Pick<MissionSummary['exercise'], 'category' | 'muscle_group'>): Group {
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

const equipmentGroups = ['Todos', 'Máquinas', 'Peso libre', 'Peso corporal', 'Bandas', 'Otros'] as const;
type EquipmentGroup = typeof equipmentGroups[number];
type Equipment = Exclude<EquipmentGroup, 'Todos'>;

export function equipmentGroup(exercise: Pick<TrainingExercise, 'equipment'>): Equipment {
    const value = normalize(exercise.equipment);
    if (/maquina|polea|smith|pec deck|prensa|caminadora|eliptica|remadora|air bike|bicicleta estatica|bicicleta reclinada|escaladora/.test(value)) return 'Máquinas';
    if (/banda|elastico/.test(value)) return 'Bandas';
    if (/mancuerna|pesa rusa|kettlebell|barra(?!s? (fija|paralela))|\bdisco\b/.test(value)) return 'Peso libre';
    if (/peso corporal|sin equipo|ninguno|barra fija|paralela|suspension|banco|colchoneta|pared|apoyo|cajon|plataforma|silla romana|soportes|espacio/.test(value)) return 'Peso corporal';
    return 'Otros';
}

export function EquipmentBadge({ exercise }: { exercise: Pick<TrainingExercise, 'equipment'> }) {
    const group = equipmentGroup(exercise);
    return <span className="qh-equipment-tag" data-equipment={group}>{group}</span>;
}

const icons = {
    Todos: Dumbbell, Pecho: Shield, Espalda: Waypoints, Brazos: BicepsFlexed, Piernas: Footprints,
    Hombros: MoveUp, Abdomen: Activity, Cardio: HeartPulse, Movilidad: PersonStanding, Agilidad: Zap,
};

export function ExerciseIcon({ exercise }: { exercise: MissionSummary['exercise'] }) {
    const group = exerciseGroup(exercise);
    const Icon = icons[group];
    return <span className="qb-exercise-icon" data-muscle={group} aria-hidden="true"><Icon size={20}/></span>;
}

export default function ExercisePicker({ catalog, selected, onToggle, disabled = false, max = 30, onInspect }: {
    catalog: TrainingExercise[]; selected?: string[]; onToggle?: (code: string) => void; disabled?: boolean; max?: number; onInspect?: (exercise: TrainingExercise) => void;
}) {
    const [group, setGroup] = useState<Group>('Todos');
    const [query, setQuery] = useState('');
    const [equipment, setEquipment] = useState<EquipmentGroup>('Todos');
    const matched = useMemo(() => catalog.filter(exercise =>
        normalize(exercise.name + ' ' + exercise.muscle_group + ' ' + exercise.equipment + ' ' + equipmentGroup(exercise)).includes(normalize(query.trim()))), [catalog, query]);
    const inMuscle = matched.filter(exercise => group === 'Todos' || exerciseGroup(exercise) === group);
    const filtered = inMuscle.filter(exercise => equipment === 'Todos' || equipmentGroup(exercise) === equipment);
    const muscleCount = (item: Group) => matched.filter(exercise => (item === 'Todos' || exerciseGroup(exercise) === item)
        && (equipment === 'Todos' || equipmentGroup(exercise) === equipment)).length;
    return <div className="qb-picker">
        <label className="qb-picker-search"><Search size={18}/><input type="search" aria-label="Buscar ejercicio o equipo" value={query} placeholder="Buscar ejercicio o equipo" onChange={(e) => setQuery(e.target.value)}/></label>
        <div className="qb-muscle-chips" aria-label="Grupo muscular">{groups.map((item) => <button key={item} type="button" aria-pressed={group === item} onClick={() => { playGameSound('select'); setGroup(item); }}>{item}<small>{muscleCount(item)}</small></button>)}</div>
        <div className="qh-equipment-filter"><small>Tipo de equipo</small><div className="qh-pills" role="group" aria-label="Tipo de equipo">{equipmentGroups.map(item =>
            <button type="button" key={item} aria-pressed={equipment === item} onClick={() => { playGameSound('select'); setEquipment(item); }}>
                {item}<span>{item === 'Todos' ? inMuscle.length : inMuscle.filter(exercise => equipmentGroup(exercise) === item).length}</span>
            </button>)}</div></div>
        <div className="qb-picker-count"><span>{filtered.length === 1 ? '1 ejercicio' : filtered.length + ' ejercicios'}</span>{selected && <strong>{selected.length}/{max} seleccionados</strong>}</div>
        <div className="qb-picker-list">{filtered.map((exercise) => {
            const active = selected?.includes(exercise.code) ?? false;
            return <button className={'qb-exercise-option' + (active ? ' qb-selected-exercise' : '')} type="button" key={exercise.code}
                aria-pressed={onToggle ? active : undefined} disabled={disabled || (!!onToggle && !active && (selected?.length ?? 0) >= max)}
                onClick={() => { playGameSound(onToggle ? active ? 'remove' : 'add' : 'select'); if (onToggle) onToggle(exercise.code); else onInspect?.(exercise); }}>
                <ExerciseIcon exercise={exercise}/><span className="qb-exercise-name"><strong>{exercise.name}</strong><small>{exerciseGroup(exercise)} · {exercise.equipment}</small><EquipmentBadge exercise={exercise}/></span>
                {onToggle ? <span className="qb-picker-check">{active ? <Check size={19}/> : <Plus size={19}/>}</span> : <span className="qb-picker-check"><ChevronRight size={19}/></span>}
            </button>;
        })}</div>
        {!filtered.length && <p className="qb-muted">No encontramos ejercicios con esos filtros.</p>}
    </div>;
}
