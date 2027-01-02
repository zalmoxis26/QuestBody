import { CalendarPlus, Plus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { gameRequest } from './http';
import { playGameSound } from './game-sound';
import type { Goal, TrainingExercise } from './types';

const goals = { fuerza: 'Fuerza', resistencia: 'Resistencia', bienestar: 'Bienestar' };
const templates: Record<Goal, string[][]> = {
    fuerza: [
        ['leg_press', 'chest_press', 'seated_row'],
        ['leg_curl', 'lat_pulldown', 'shoulder_press'],
        ['hip_thrust', 'bench_press', 'one_arm_row'],
        ['dumbbell_curl', 'triceps_pushdown', 'lateral_raise'],
        ['hack_squat', 'calf_raise', 'crunch'],
    ],
    resistencia: [
        ['walking', 'hip_mobility', 'calf_raise'],
        ['cycling', 'leg_curl', 'ankle_mobility'],
        ['elliptical', 'seated_row', 'shoulder_mobility'],
        ['walking', 'balance', 'side_steps'],
        ['cycling', 'glute_bridge', 'hip_mobility'],
    ],
    bienestar: [
        ['walking', 'hip_mobility', 'balance'],
        ['shoulder_mobility', 'glute_bridge', 'ankle_mobility'],
        ['cycling', 'side_steps', 'hip_mobility'],
        ['walking', 'balance', 'shoulder_mobility'],
        ['ankle_mobility', 'hip_mobility', 'side_steps'],
    ],
};
const schedules = [[0, 3], [0, 2, 4], [0, 1, 3, 5], [0, 1, 2, 4, 5]];
const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function RoutinePresets({ goal, disabled, catalog, apply }: {
    goal: Goal; disabled: boolean; catalog: TrainingExercise[]; apply: (draft: string[][]) => void;
}) {
    const [focus, setFocus] = useState(goal);
    const [schedule, setSchedule] = useState(schedules[1]);
    const root = useRef<HTMLDetailsElement>(null);
    const draft = days.map((_, index) => templates[focus][schedule.indexOf(index)] ?? []);
    const names = new Map(catalog.map(item => [item.code, item.name]));
    const available = draft.flat().every(code => names.has(code));
    return <details className="qh-card qh-presets" ref={root}>
        <summary><CalendarPlus size={18}/> Rutinas por objetivo <small>{schedule.length} días</small></summary>
        <div className="qh-form">
            <div className="qh-pills">{(Object.keys(goals) as Goal[]).map(key => <button type="button" key={key} aria-pressed={focus === key}
                onClick={() => { playGameSound('filter'); setFocus(key); }}>{goals[key]}</button>)}</div>
            <div className="qh-pills">{schedules.map(item => <button key={item.length} type="button" aria-pressed={schedule === item}
                onClick={() => { playGameSound('tick'); setSchedule(item); }}>{item.length} días</button>)}</div>
            {schedule.map(index => <div className="qh-row" key={index}><b>{days[index]}</b><small>{draft[index].map(code => names.get(code) ?? 'Sin catálogo').join(' · ')}</small></div>)}
            <small>{available ? 'Sustituye el borrador. Puedes cambiar los ejercicios antes de guardar la semana.' : 'Actualiza el catálogo para usar esta rutina.'}</small>
            <button type="button" className="qh-btn" disabled={disabled || !available} onClick={() => {
                playGameSound('add'); apply(draft.map(day => [...day])); if (root.current) root.current.open = false;
            }}>Usar como borrador</button>
        </div>
    </details>;
}

export function NewExercise({ created }: { created: (code: string, name: string, first: boolean) => Promise<void> }) {
    const root = useRef<HTMLDetailsElement>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [category, setCategory] = useState('strength');
    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const form = event.currentTarget;
        setBusy(true); setError('');
        const input = Object.fromEntries(new FormData(form));
        try {
            const result = await gameRequest<{ code: string; first_addition: boolean }>('/juego/ejercicios', 'POST', input);
            form.reset(); setCategory('strength');
            try {
                await created(result.code, String(input.name).trim(), result.first_addition);
                if (root.current) root.current.open = false;
            } catch { setError('Se guardó el ejercicio. Actualiza la biblioteca para consultarlo.'); }
        } catch { setError('No pudimos confirmar el ejercicio. Revisa los campos y la biblioteca antes de reintentar.'); }
        finally { setBusy(false); }
    }
    return <details className="qh-card qh-presets" ref={root}>
        <summary><Plus size={18}/> Crear ejercicio <small>Solo para ti</small></summary>
        <form className="qh-form" onSubmit={save}>
            <label>Nombre<input required name="name" maxLength={80} placeholder="Ej. Remo con banda"/></label>
            <div className="qh-pair">
                <label>Tipo<select name="category" value={category} onChange={e => setCategory(e.target.value)}>
                    <option value="strength">Fuerza</option><option value="cardio">Cardio</option><option value="mobility">Movilidad</option><option value="agility">Agilidad</option>
                </select></label>
                {category === 'strength' ? <label>Grupo muscular<select name="muscle_group">
                    {['Pecho','Espalda','Brazos','Piernas','Hombros','Abdomen'].map(name => <option key={name}>{name}</option>)}
                </select></label> : <input type="hidden" name="muscle_group" value="Cuerpo completo"/>}
            </div>
            <label>Equipo<input name="equipment" maxLength={80} required defaultValue="Sin equipo"/></label>
            <label>Instrucciones opcionales<textarea rows={3} maxLength={800} name="instructions"/></label>
            {error && <p role="alert" className="qb-alert">{error}</p>}
            <button type="submit" className="qh-btn" disabled={busy}>{busy ? 'Guardando…' : 'Guardar en mi biblioteca'}</button>
        </form>
    </details>;
}
