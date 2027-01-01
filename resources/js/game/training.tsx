import { CalendarDays, Check, ChevronDown, Clock, Dumbbell, Footprints, Plus, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GameError, gameRequest } from './http';
import type { TrainingCategory, TrainingExercise, TrainingResponse } from './types';

const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const fullDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const categories: Record<TrainingCategory, string> = {
    strength: 'Fuerza', cardio: 'Cardio', mobility: 'Movilidad', agility: 'Agilidad',
};

type ActivityInput = { exercise_code: string; minutes: number; request_id: string };

export default function Training({ onRecorded }: { onRecorded: () => void }) {
    const [data, setData] = useState<TrainingResponse | null>(null);
    const [week, setWeek] = useState<string[][]>([]);
    const [day, setDay] = useState(0);
    const [tab, setTab] = useState<'week' | 'library'>('week');
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState<TrainingCategory | 'all'>('all');
    const [opened, setOpened] = useState<string | null>(null);
    const [selected, setSelected] = useState('');
    const [minutes, setMinutes] = useState('10');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [pending, setPending] = useState<ActivityInput | null>(null);
    const running = useRef(false);

    const fetchTraining = useCallback(async () => {
        const result = await gameRequest<TrainingResponse>('/juego/rutina');
        setData(result);
        return result;
    }, []);

    const load = useCallback(async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await fetchTraining();
            setWeek(result.week);
            setDay(result.weekday - 1);
        } catch {
            setError('No se pudo cargar tu rutina. Intenta de nuevo.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }, [fetchTraining]);

    useEffect(() => { void load(); }, [load]);

    const dirty = data !== null && JSON.stringify(week) !== JSON.stringify(data.week);
    const exerciseFor = (code: string) => data?.catalog.find((exercise) => exercise.code === code);
    const dayExercises = week[day] ?? [];
    const filtered = (data?.catalog ?? []).filter((exercise) => (category === 'all' || exercise.category === category)
        && (exercise.name + ' ' + exercise.muscle_group + ' ' + exercise.equipment).toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
    function updateDay(codes: string[]) {
        setWeek((previous) => previous.map((entry, index) => index === day ? codes : entry));
        setNotice('');
    }

    async function save() {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const result = await gameRequest<{ week: string[][] }>('/juego/rutina', 'PUT', { week });
            setData((previous) => previous ? { ...previous, week: result.week } : previous);
            setWeek(result.week);
            setNotice('Rutina guardada.');
        } catch (err) {
            setError(err instanceof GameError ? err.message : 'No se pudo confirmar el guardado. Reintenta.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    async function record(exercise: TrainingExercise) {
        if (running.current || (pending && pending.exercise_code !== exercise.code)) return;
        const amount = Number(minutes);
        if (!pending && (!Number.isInteger(amount) || amount < 1 || amount > 240)) {
            setError('Ingresa de 1 a 240 minutos.');
            return;
        }
        const input = pending ?? { exercise_code: exercise.code, minutes: amount, request_id: crypto.randomUUID() };
        setPending(input);
        running.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await gameRequest('/juego/actividades', 'POST', input);
            setPending(null);
            setNotice('Actividad guardada. Se actualizó tu progreso.');
            onRecorded();
            try { await fetchTraining(); } catch { setNotice('Actividad guardada. Actualiza la sección para ver el historial.'); }
        } catch (err) {
            if (err instanceof GameError && err.status === 422) setPending(null);
            setError(err instanceof GameError ? err.message : 'No se pudo confirmar la actividad. Reintenta con los mismos datos.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    return <section className="qb-training">
        <div className="qb-collection-heading"><h3>Entrenamiento</h3><CalendarDays size={20}/></div>
        <div className="qb-training-tabs">
            <button type="button" aria-pressed={tab === 'week'} onClick={() => setTab('week')}>Rutina semanal</button>
            <button type="button" aria-pressed={tab === 'library'} onClick={() => setTab('library')}>Ejercicios</button>
        </div>
        {error && <p role="alert" className="qb-alert">{error} {!data && <button onClick={() => void load()}>Reintentar</button>}</p>}
        {notice && <p role="status" className="qb-equipped-label"><Check size={16}/>{notice}</p>}
        {!data && busy && <p className="qb-muted" role="status">Cargando…</p>}
        {data && !data.catalog.length && <p className="qb-alert">Falta cargar el catálogo de ejercicios.</p>}
        {data && tab === 'week' && <>
            <p className="qb-collection-caption">Organiza tu semana. Los días sin ejercicios son de descanso; tu rutina no cambia las misiones diarias todavía.</p>
            <div className="qb-week" aria-label="Día de la semana">{weekdays.map((label, index) => <button type="button" key={label} aria-pressed={day === index} aria-label={fullDays[index]} onClick={() => { setDay(index); setSelected(''); }}>
                <span>{label}</span><strong>{week[index]?.length || '—'}</strong><i className={index === data.weekday - 1 ? 'qb-week-today' : ''}/>
            </button>)}</div>
            <div className="qb-collection-subheading"><h4>{fullDays[day]}{day === data.weekday - 1 ? ' · Hoy' : ''}</h4><span>{dayExercises.length ? dayExercises.length + ' ejercicios' : 'Descanso'}</span></div>
            <div className="qb-collection-list">{dayExercises.length ? dayExercises.map((code) => {
                const exercise = exerciseFor(code);
                return <div key={code} className="qb-routine-entry"><Dumbbell size={19}/><div><strong>{exercise?.name ?? code}</strong><small>{exercise ? categories[exercise.category] + ' · ' + exercise.equipment : 'No disponible'}</small></div>
                    <button type="button" aria-label={'Quitar ' + (exercise?.name ?? code)} onClick={() => updateDay(dayExercises.filter((entry) => entry !== code))} disabled={busy}><X size={19}/></button></div>;
            }) : <div className="qb-training-rest"><Footprints size={22}/><div><strong>Día libre</strong><small>Deja este día para descansar o agrega actividad si lo deseas.</small></div></div>}</div>
            <div className="qb-training-add"><select aria-label="Ejercicio para agregar" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={busy || dayExercises.length >= 10}>
                <option value="">Elegir ejercicio…</option>{data.catalog.filter((entry) => !dayExercises.includes(entry.code)).map((entry) => <option key={entry.code} value={entry.code}>{entry.name}</option>)}
            </select><button type="button" aria-label="Agregar ejercicio" disabled={!selected || busy || dayExercises.length >= 10} onClick={() => { updateDay([...dayExercises, selected]); setSelected(''); }}><Plus size={20}/></button></div>
            <div className="qb-training-actions"><button type="button" className="qb-secondary" onClick={() => { setWeek(data.default_week.map((entry) => [...entry])); setNotice(''); setSelected(''); }} disabled={busy}>Restaurar ejemplo</button>
                <button type="button" className="qb-quest-submit" disabled={busy || !dirty} onClick={() => void save()}>{busy ? 'Guardando…' : 'Guardar rutina'}</button></div>
        </>}
        {data && tab === 'library' && <>
            <div className="qb-training-search"><Search size={18}/><input placeholder="Buscar ejercicio, músculo o equipo" aria-label="Buscar ejercicios" value={query} onChange={(e) => setQuery(e.target.value)}/></div>
            <div className="qb-training-filters">{(['all', 'strength', 'cardio', 'mobility', 'agility'] as const).map((key) => <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)}>{key === 'all' ? 'Todos' : categories[key]}</button>)}</div>
            <p className="qb-collection-caption">{filtered.length} ejercicios</p>
            {pending && <p role="status" className="qb-collection-caption">Hay un registro sin confirmar: vuelve a abrir {exerciseFor(pending.exercise_code)?.name ?? pending.exercise_code} y reintenta.</p>}
            <div className="qb-collection-list">{filtered.map((exercise) => <article className="qb-exercise-entry" key={exercise.code}>
                <button type="button" className="qb-exercise-toggle" aria-expanded={opened === exercise.code} onClick={() => { setOpened(opened === exercise.code ? null : exercise.code); if (!pending) setMinutes('10'); }}>
                    <span className="qb-exercise-icon">{exercise.category === 'strength' ? <Dumbbell size={20}/> : <Footprints size={20}/>}</span><span><strong>{exercise.name}</strong><small>{categories[exercise.category]} · {exercise.muscle_group}</small></span><ChevronDown size={17}/></button>
                {opened === exercise.code && <div className="qb-exercise-detail"><p><strong>Equipo:</strong> {exercise.equipment}</p><p>{exercise.instructions}</p>{exercise.tips && <p><strong>Consejo:</strong> {exercise.tips}</p>}
                    {exercise.alternative && exerciseFor(exercise.alternative) && <button type="button" className="qb-text-button" onClick={() => { setCategory('all'); setQuery(''); setOpened(exercise.alternative); }}>Alternativa: {exerciseFor(exercise.alternative)?.name}</button>}
                    {exercise.category !== 'strength' && <form className="qb-training-log" onSubmit={(e) => { e.preventDefault(); void record(exercise); }}>
                        <label><Clock size={16}/> Minutos realizados<input type="number" min={1} max={240} step={1} required value={pending?.exercise_code === exercise.code ? pending.minutes : minutes} onChange={(e) => setMinutes(e.target.value)} disabled={busy || pending !== null}/></label>
                        <button type="submit" className="qb-quest-submit" disabled={busy || (pending !== null && pending.exercise_code !== exercise.code)}>{pending?.exercise_code === exercise.code ? 'Reintentar registro' : 'Registrar actividad'}</button>
                        <small>Cuenta para tus estadísticas RPG, sin añadir XP diario.</small>
                    </form>}
                    {exercise.category === 'strength' && <p className="qb-collection-caption">Guía de ejercicio. Las series de las misiones se registran en Hoy.</p>}
                </div>}
            </article>)}</div>
            {!filtered.length && <p className="qb-muted">No se encontraron ejercicios.</p>}
            <div className="qb-collection-subheading"><h4>Actividades recientes</h4></div>
            <div className="qb-collection-list">{data.activities.map((activity) => <div className="qb-routine-entry" key={activity.id}><Clock size={18}/><div><strong>{activity.name}</strong><small>{activity.local_date} · {categories[activity.category]}</small></div><strong>{activity.minutes} min</strong></div>)}</div>
            {!data.activities.length && <p className="qb-collection-caption">Aún no registras actividades por minutos.</p>}
        </>}
    </section>;
}
