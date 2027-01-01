import { CalendarDays, Check, ChevronDown, Clock, Dumbbell, Footprints, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ExercisePicker, { exerciseGroup } from './exercise-picker';
import { playGameSound } from './game-sound';
import { GameError, gameRequest } from './http';
import type { ActivityRecord, PlayerProgress, ProgressChange, TrainingExercise, TrainingResponse, Unit } from './types';

const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const fullDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
type ActivityInput = { exercise_code: string; request_id: string; minutes?: number; reps?: number; load?: string; unit?: Unit };

function ActivityForm({ exercise, unit, busy, pending, onRecord }: {
    exercise: TrainingExercise; unit: Unit; busy: boolean; pending: ActivityInput | null; onRecord: (input: ActivityInput) => Promise<void>;
}) {
    const [minutes, setMinutes] = useState('10');
    const [weight, setWeight] = useState('');
    const [reps, setReps] = useState('10');
    const strength = exercise.category === 'strength';
    const samePending = pending?.exercise_code === exercise.code;
    const valid = strength ? weight.trim() !== '' && /^\d+(\.\d{1,2})?$/.test(weight) && Number(weight) <= 99999999.99
        && Number.isInteger(Number(reps)) && Number(reps) >= 1 && Number(reps) <= 10000
        : Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 240;
    const xp = strength ? 10 : Math.min(60, Math.max(0, Number(minutes) || 0));
    return <form className="qb-training-log" onSubmit={(event) => {
        event.preventDefault();
        if (busy || (pending && !samePending) || (!samePending && !valid)) return;
        playGameSound('select');
        const input: ActivityInput = pending ?? { exercise_code: exercise.code, request_id: crypto.randomUUID(),
            ...(strength ? { reps: Number(reps), load: weight, unit } : { minutes: Number(minutes) }) };
        void onRecord(input);
    }}>
        {strength ? <div className="qb-quest-fields">
            <label>Peso ({unit})<input type="number" inputMode="decimal" min="0" max="99999999.99" step=".01" required value={samePending ? pending?.load : weight} placeholder="0" disabled={busy || pending !== null} onChange={(e) => setWeight(e.target.value)}/></label>
            <label>Repeticiones<input type="number" inputMode="numeric" min="1" max="10000" required value={samePending ? pending?.reps : reps} disabled={busy || pending !== null} onChange={(e) => setReps(e.target.value)}/></label>
        </div> : <label><Clock size={16}/> Minutos realizados<input type="number" min="1" max="240" step="1" inputMode="numeric" required value={samePending ? pending?.minutes : minutes} disabled={busy || pending !== null} onChange={(e) => setMinutes(e.target.value)}/></label>}
        <button type="submit" className="qb-quest-submit" disabled={busy || (pending !== null && !samePending) || (!samePending && !valid)}>{samePending ? 'Reintentar registro' : strength ? 'Registrar serie' : 'Registrar actividad'} <span>+{samePending && !strength ? Math.min(60, pending?.minutes ?? 0) : xp} XP</span></button>
    </form>;
}

function RecordRow({ entry, busy, remove }: { entry: ActivityRecord; busy: boolean; remove: (entry: ActivityRecord) => void }) {
    return <div className="qb-log-entry"><Check size={16}/><div><strong>{entry.name}</strong><small>{entry.category === 'strength' ? entry.load + ' ' + entry.unit + ' × ' + entry.reps + ' reps' : entry.minutes + ' min'} · {entry.local_date}</small></div><span>+{entry.xp} XP</span><button type="button" className="qb-delete-log" aria-label={'Eliminar registro de ' + entry.name} disabled={busy} onClick={() => remove(entry)}><Trash2 size={17}/></button></div>;
}

export default function Training({ mode, visible, unit, onProgress }: {
    mode: 'today' | 'training'; visible: boolean; unit: Unit; onProgress: (progress: PlayerProgress, delta?: number) => void;
}) {
    const [data, setData] = useState<TrainingResponse | null>(null);
    const [week, setWeek] = useState<string[][]>([]);
    const [todayDraft, setTodayDraft] = useState<string[]>([]);
    const [day, setDay] = useState(0);
    const [tab, setTab] = useState<'week' | 'library'>('week');
    const [pickerOpen, setPickerOpen] = useState(false);
    const [todayPicker, setTodayPicker] = useState(false);
    const [opened, setOpened] = useState<string | null>(null);
    const [inspected, setInspected] = useState<TrainingExercise | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [pending, setPending] = useState<ActivityInput | null>(null);
    const running = useRef(false);
    const initialized = useRef(false);

    const fetchTraining = useCallback(async () => {
        const result = await gameRequest<TrainingResponse>('/juego/rutina');
        setData(result);
        if (!initialized.current) {
            initialized.current = true;
            setWeek(result.week);
            setDay(result.weekday - 1);
        }
        return result;
    }, []);

    const load = useCallback(async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError('');
        try { await fetchTraining(); }
        catch { setError('No pudimos cargar tus ejercicios. Reintenta.'); }
        finally { running.current = false; setBusy(false); }
    }, [fetchTraining]);

    useEffect(() => {
        if (!visible) return;
        void load();
        const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [load, visible, mode]);

    const dirty = data !== null && JSON.stringify(week) !== JSON.stringify(data.week);
    const exerciseFor = (code: string) => data?.catalog.find((exercise) => exercise.code === code);
    const dayExercises = week[day] ?? [];
    const todayCodes = data?.today ?? [];
    const todaysLogs = data?.activities.filter((entry) => entry.local_date === data.local_date) ?? [];
    function updateDay(codes: string[]) {
        setWeek((previous) => previous.map((entry, index) => index === day ? codes : entry));
        setNotice('');
    }
    function toggleCode(codes: string[], code: string) {
        return codes.includes(code) ? codes.filter((entry) => entry !== code) : [...codes, code];
    }

    async function saveRoutine() {
        if (running.current) return;
        running.current = true;
        setBusy(true); setError(''); setNotice(''); playGameSound('select');
        try {
            const result = await gameRequest<{ week: string[][] }>('/juego/rutina', 'PUT', { week });
            setData((previous) => previous ? { ...previous, week: result.week } : previous);
            setWeek(result.week);
            setPickerOpen(false);
            setNotice('Rutina guardada.');
            playGameSound('save');
        } catch { setError('No se pudo confirmar el guardado. Reintenta.'); }
        finally { running.current = false; setBusy(false); }
    }

    async function saveToday(codes: string[]) {
        if (running.current) return;
        running.current = true;
        setBusy(true); setError(''); setNotice(''); playGameSound('select');
        try {
            const result = await gameRequest<{ today: string[]; local_date: string }>('/juego/entrenamiento/hoy', 'PUT', { exercises: codes });
            setData((previous) => previous ? { ...previous, today: result.today, local_date: result.local_date } : previous);
            setTodayDraft(result.today);
            setTodayPicker(false);
            setNotice('Lista de hoy actualizada.');
            playGameSound('save');
        } catch { setError('No pudimos guardar los ejercicios de hoy. Reintenta.'); }
        finally { running.current = false; setBusy(false); }
    }

    async function record(input: ActivityInput) {
        if (running.current) return;
        setPending(input);
        running.current = true;
        setBusy(true); setError(''); setNotice('');
        try {
            const result = await gameRequest<ProgressChange & { replayed: boolean }>('/juego/actividades', 'POST', input);
            setPending(null);
            onProgress(result.progress, result.xp_delta);
            setNotice(result.replayed ? 'Registro confirmado.' : 'Actividad guardada. +' + result.xp_delta + ' XP');
            try { await fetchTraining(); } catch { setNotice('Actividad guardada. Actualiza para consultar tus registros.'); }
        } catch (err) {
            if (err instanceof GameError && [409, 422].includes(err.status)) setPending(null);
            setError(err instanceof GameError ? err.message : 'No se pudo confirmar. Reintenta el mismo registro.');
        } finally { running.current = false; setBusy(false); }
    }

    async function remove(entry: ActivityRecord) {
        if (running.current || !window.confirm('¿Eliminar este registro y descontar ' + entry.xp + ' XP?')) return;
        playGameSound('select');
        running.current = true;
        setBusy(true); setError(''); setNotice('');
        try {
            const result = await gameRequest<ProgressChange>('/juego/actividades/' + entry.id, 'DELETE');
            onProgress(result.progress, result.xp_delta);
            setData((previous) => previous ? { ...previous, activities: previous.activities.filter((item) => item.id !== entry.id) } : previous);
            setNotice('Registro eliminado.');
        } catch { setError('No se pudo confirmar la eliminación. Reintenta.'); }
        finally { running.current = false; setBusy(false); }
    }

    return <section className="qb-training">
        <div className="qb-collection-heading"><h3>{mode === 'today' ? 'Ejercicios extra de hoy' : 'Entrenamiento'}</h3>{mode === 'today' ? <Dumbbell size={20}/> : <CalendarDays size={20}/>}</div>
        {mode === 'training' && <div className="qb-training-tabs">
            <button type="button" aria-pressed={tab === 'week'} onClick={() => { playGameSound('select'); setTab('week'); }}>Rutina semanal</button>
            <button type="button" aria-pressed={tab === 'library'} onClick={() => { playGameSound('select'); setTab('library'); }}>Ejercicios e historial</button>
        </div>}
        {error && <p role="alert" className="qb-alert">{error} {!data && <button onClick={() => void load()}>Reintentar</button>}</p>}
        {notice && <p role="status" className="qb-equipped-label"><Check size={16}/>{notice}</p>}
        {!data && busy && <p className="qb-muted" role="status">Cargando…</p>}
        {data && !data.catalog.length && <p className="qb-alert">Falta cargar el catálogo de ejercicios.</p>}
        {pending && <p role="status" className="qb-collection-caption">Registro sin confirmar: vuelve a abrir {exerciseFor(pending.exercise_code)?.name ?? pending.exercise_code} para reintentar.</p>}
        {data && mode === 'today' && <>
            <div className="qb-today-extra-top"><div><strong>{todayCodes.length} ejercicios adicionales</strong><small>{todaysLogs.length} registros · +{todaysLogs.reduce((sum, item) => sum + item.xp, 0)} XP hoy</small></div><button type="button" className="qb-add-exercise" disabled={busy} onClick={() => { playGameSound('select'); setTodayDraft([...todayCodes]); setTodayPicker(!todayPicker); }}><Plus size={19}/> Agregar</button></div>
            {!!data.week[data.weekday - 1]?.length && <button type="button" className="qb-secondary qb-import-routine" disabled={busy} onClick={() => {
                playGameSound('select'); setTodayDraft(Array.from(new Set([...todayCodes, ...data.week[data.weekday - 1]])).slice(0, 30)); setTodayPicker(true);
            }}><CalendarDays size={17}/> Cargar rutina del día</button>}
            {todayPicker && <div className="qb-picker-panel"><div className="qb-picker-title"><h4>Elige ejercicios para hoy</h4><button type="button" aria-label="Cerrar selección" onClick={() => { playGameSound('select'); setTodayPicker(false); }}><X size={20}/></button></div>
                <ExercisePicker catalog={data.catalog} selected={todayDraft} disabled={busy} onToggle={(code) => setTodayDraft((previous) => toggleCode(previous, code))}/>
                <button type="button" className="qb-quest-submit qb-picker-save" disabled={busy} onClick={() => void saveToday(todayDraft)}>Confirmar {todayDraft.length} ejercicios <Check size={19}/></button>
            </div>}
            {!todayCodes.length && !todayPicker && <div className="qb-training-rest"><Dumbbell size={23}/><div><strong>¿Entrenaste algo más?</strong><small>Agrega ejercicios y registra tus series o minutos. Cada registro suma XP.</small></div></div>}
            <div className="qb-collection-list">{todayCodes.map((code) => {
                const exercise = exerciseFor(code);
                if (!exercise) return null;
                const logs = todaysLogs.filter((entry) => entry.exercise_code === code);
                return <article className="qb-exercise-entry" key={code}><button type="button" className="qb-exercise-toggle" aria-expanded={opened === code} onClick={() => { playGameSound('select'); setOpened(opened === code ? null : code); }}>
                    <span className="qb-exercise-icon"><Dumbbell size={20}/></span><span><strong>{exercise.name}</strong><small>{exerciseGroup(exercise)} · {logs.length} registros</small></span><span className="qb-daily-xp">+{logs.reduce((sum, log) => sum + log.xp, 0)} XP</span><ChevronDown size={17}/>
                </button>{opened === code && <div className="qb-exercise-detail">
                    <p>{exercise.equipment}</p><details><summary>Ver técnica</summary><p>{exercise.instructions}</p></details>
                    {logs.map((entry) => <RecordRow key={entry.id} entry={entry} busy={busy} remove={(value) => void remove(value)}/>)}
                    <ActivityForm exercise={exercise} unit={unit} busy={busy} pending={pending} onRecord={record}/>
                    <button type="button" className="qb-text-button" disabled={busy} onClick={() => { if (window.confirm('¿Quitar de la lista de hoy? Los registros guardados se conservan en el historial.')) void saveToday(todayCodes.filter((item) => item !== code)); }}><X size={17}/> Quitar de la lista de hoy</button>
                </div>}</article>;
            })}</div>
            {todaysLogs.some((entry) => !todayCodes.includes(entry.exercise_code)) && <><h4>Otros registros de hoy</h4>{todaysLogs.filter((entry) => !todayCodes.includes(entry.exercise_code)).map((entry) => <RecordRow key={entry.id} entry={entry} busy={busy} remove={(value) => void remove(value)}/>)}</>}
        </>}
        {data && mode === 'training' && tab === 'week' && <>
            <div className="qb-week" aria-label="Día de la semana">{weekdays.map((label, index) => <button type="button" key={label} aria-pressed={day === index} aria-label={fullDays[index]} onClick={() => { playGameSound('select'); setDay(index); setPickerOpen(false); }}>
                <span>{label}</span><strong>{week[index]?.length || '—'}</strong><i className={index === data.weekday - 1 ? 'qb-week-today' : ''}/>
            </button>)}</div>
            <div className="qb-collection-subheading"><h4>{fullDays[day]}{day === data.weekday - 1 ? ' · Hoy' : ''}</h4><button type="button" className="qb-add-exercise" onClick={() => { playGameSound('select'); setPickerOpen(!pickerOpen); }} disabled={busy}><Plus size={18}/> Agregar</button></div>
            <div className="qb-collection-list">{dayExercises.length ? dayExercises.map((code) => {
                const exercise = exerciseFor(code);
                return <div key={code} className="qb-routine-entry"><Dumbbell size={19}/><div><strong>{exercise?.name ?? code}</strong><small>{exercise ? exerciseGroup(exercise) + ' · ' + exercise.equipment : 'No disponible'}</small></div>
                    <button type="button" aria-label={'Quitar ' + (exercise?.name ?? code)} onClick={() => { playGameSound('remove'); updateDay(dayExercises.filter((entry) => entry !== code)); }} disabled={busy}><X size={19}/></button></div>;
            }) : <div className="qb-training-rest"><Footprints size={22}/><div><strong>Día de descanso</strong><small>Agrega ejercicios si quieres cambiar el plan.</small></div></div>}</div>
            {pickerOpen && <div className="qb-picker-panel"><div className="qb-picker-title"><h4>Ejercicios para {fullDays[day]}</h4><button type="button" onClick={() => { playGameSound('select'); setPickerOpen(false); }} aria-label="Cerrar selección"><Check size={20}/></button></div>
                <ExercisePicker catalog={data.catalog} selected={dayExercises} max={10} disabled={busy} onToggle={(code) => updateDay(toggleCode(dayExercises, code))}/></div>}
            <div className="qb-training-actions"><button type="button" className="qb-secondary" onClick={() => { playGameSound('select'); setWeek(data.default_week.map((entry) => [...entry])); setNotice(''); }} disabled={busy}>Restaurar ejemplo</button>
                <button type="button" className="qb-quest-submit" disabled={busy || !dirty} onClick={() => void saveRoutine()}>{busy ? 'Guardando…' : 'Guardar rutina'}</button></div>
            {dirty && <p className="qb-collection-caption">Cambios sin guardar.</p>}
        </>}
        {data && mode === 'training' && tab === 'library' && <>
            <ExercisePicker catalog={data.catalog} onInspect={(exercise) => setInspected(exercise)}/>
            {inspected && <div className="qb-picker-panel" key={inspected.code}><div className="qb-picker-title"><h4>{inspected.name}</h4><button type="button" aria-label="Cerrar ejercicio" onClick={() => { playGameSound('select'); setInspected(null); }}><X size={20}/></button></div>
                <div className="qb-exercise-detail"><p><strong>Equipo:</strong> {inspected.equipment}</p><p>{inspected.instructions}</p>{inspected.tips && <p><strong>Consejo:</strong> {inspected.tips}</p>}
                    {inspected.alternative && exerciseFor(inspected.alternative) && <button type="button" className="qb-text-button" onClick={() => { playGameSound('select'); setInspected(exerciseFor(inspected.alternative!) ?? null); }}>Alternativa: {exerciseFor(inspected.alternative)?.name}</button>}
                    <ActivityForm exercise={inspected} unit={unit} busy={busy} pending={pending} onRecord={record}/>
                </div></div>}
            <div className="qb-collection-subheading"><h4>Historial de actividades</h4><span>{data.activities.length}</span></div>
            <div className="qb-collection-list">{data.activities.map((entry) => <RecordRow key={entry.id} entry={entry} busy={busy} remove={(value) => void remove(value)}/>)}</div>
            {!data.activities.length && <p className="qb-collection-caption">Aún no tienes actividades extra registradas.</p>}
        </>}
    </section>;
}
