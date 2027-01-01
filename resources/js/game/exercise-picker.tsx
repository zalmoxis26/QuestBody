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
    const filtered = useMemo(() => catalog.filter((exercise) => (group === 'Todos' || exerciseGroup(exercise) === group)
        && normalize(exercise.name + ' ' + exercise.muscle_group + ' ' + exercise.equipment).includes(normalize(query.trim()))), [catalog, query, group]);
    return <div className="qb-picker">
        <label className="qb-picker-search"><Search size={18}/><input type="search" aria-label="Buscar ejercicio o equipo" value={query} placeholder="Buscar ejercicio o equipo" onChange={(e) => setQuery(e.target.value)}/></label>
        <div className="qb-muscle-chips" aria-label="Grupo muscular">{groups.map((item) => <button key={item} type="button" aria-pressed={group === item} onClick={() => { playGameSound('select'); setGroup(item); }}>{item}<small>{catalog.filter((exercise) => item === 'Todos' || exerciseGroup(exercise) === item).length}</small></button>)}</div>
        <div className="qb-picker-count"><span>{filtered.length === 1 ? '1 ejercicio' : filtered.length + ' ejercicios'}</span>{selected && <strong>{selected.length}/{max} seleccionados</strong>}</div>
        <div className="qb-picker-list">{filtered.map((exercise) => {
            const active = selected?.includes(exercise.code) ?? false;
            return <button className={'qb-exercise-option' + (active ? ' qb-selected-exercise' : '')} type="button" key={exercise.code}
                aria-pressed={onToggle ? active : undefined} disabled={disabled || (!!onToggle && !active && (selected?.length ?? 0) >= max)}
                onClick={() => { playGameSound(onToggle ? active ? 'remove' : 'add' : 'select'); if (onToggle) onToggle(exercise.code); else onInspect?.(exercise); }}>
                <ExerciseIcon exercise={exercise}/><span className="qb-exercise-name"><strong>{exercise.name}</strong><small>{exerciseGroup(exercise)} · {exercise.equipment}</small></span>
                {onToggle ? <span className="qb-picker-check">{active ? <Check size={19}/> : <Plus size={19}/>}</span> : <span className="qb-picker-check"><ChevronRight size={19}/></span>}
            </button>;
        })}</div>
        {!filtered.length && <p className="qb-muted">No encontramos ejercicios con esos filtros.</p>}
    </div>;
}
