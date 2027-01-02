import { EditEntry, EffortFields, effortLabel, PreviousEntry } from './set-tools';
import { RoutinePresets, NewExercise } from './routine-tools';
import { useJournal } from './journal';
import type { Effort, Goal } from './types';
import { CalendarDays, Check, ChevronDown, Clock, Dumbbell, Footprints, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ReorderList from './reorder-list';
import RoutineCalendar, { DayMark, statusText } from './routine-calendar';
import RoutineQuickFill from './routine-quick-fill';
import { routineDayLimit } from './routine-fill';
import ExercisePicker, { EquipmentBadge, exerciseGroup, ExerciseIcon } from './exercise-picker';
import type { Celebrate } from './progress-hud';
import { playGameSound } from './game-sound';
import { GameError, gameRequest } from './http';
import type { ActivityRecord, ProgressHandler, ProgressChange, TrainingExercise, TrainingResponse, Unit } from './types';

const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
function exerciseCount(n: number) { return n === 1 ? '1 ejercicio' : n + ' ejercicios'; }
function logCount(n: number) { return n === 1 ? '1 registro' : n + ' registros'; }

const fullDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
type ActivityInput = Effort & { exercise_code: string; request_id: string; minutes?: number; reps?: number; load?: string; unit?: Unit };

function ActivityForm({ exercise, unit, busy, pending, onRecord }: {
    exercise: TrainingExercise; unit: Unit; busy: boolean; pending: ActivityInput | null; onRecord: (input: ActivityInput) => Promise<void>;
}) {
    const [effort, setEffort] = useState<Effort>({});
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
        const input: ActivityInput = pending ?? { ...effort, exercise_code: exercise.code, request_id: crypto.randomUUID(),
            ...(strength ? { reps: Number(reps), load: weight, unit } : { minutes: Number(minutes) }) };
        void onRecord(input);
    }}>
        <PreviousEntry code={exercise.code} unit={unit} disabled={busy || !!pending} onUse={(load, count, mins) => {
            setWeight(load); setReps(count); setMinutes(mins);
        }}/>
        {strength ? <div className="qb-quest-fields">
            <label>Peso ({unit})<input type="number" inputMode="decimal" min="0" max="99999999.99" step=".01" required value={samePending ? pending?.load : weight} placeholder="0" disabled={busy || pending !== null} onChange={(e) => setWeight(e.target.value)}/></label>
            <label>Repeticiones<input type="number" inputMode="numeric" min="1" max="10000" required value={samePending ? pending?.reps : reps} disabled={busy || pending !== null} onChange={(e) => setReps(e.target.value)}/></label>
        </div> : <label><Clock size={16}/> Minutos realizados<input type="number" min="1" max="240" step="1" inputMode="numeric" required value={samePending ? pending?.minutes : minutes} disabled={busy || pending !== null} onChange={(e) => setMinutes(e.target.value)}/></label>}
        <EffortFields value={effort} change={setEffort} disabled={busy || !!pending} timed={!strength}/>
        <button type="submit" className="qb-quest-submit" disabled={busy || (pending !== null && !samePending) || (!samePending && !valid)}>{samePending ? 'Reintentar registro' : strength ? 'Registrar serie' : 'Registrar actividad'} <span>+{samePending && !strength ? Math.min(60, pending?.minutes ?? 0) : xp} XP</span></button>
    </form>;
}

function RecordRow({ entry, busy, remove, edited }: { edited: (result: ProgressChange) => void; entry: ActivityRecord; busy: boolean; remove: (entry: ActivityRecord) => void }) {
    return <div className="qb-log-entry"><Check size={16}/><div><strong>{entry.name}</strong><small>{entry.category === 'strength' ? entry.load + ' ' + entry.unit + ' × ' + entry.reps + ' reps' : entry.minutes + ' min'} · {entry.local_date}</small><small>{effortLabel(entry)}</small></div><span>+{entry.xp} XP</span>
        <EditEntry name={entry.name} entry={entry} saved={edited} disabled={busy}/><button type="button" className="qb-delete-log" aria-label={'Eliminar registro de ' + entry.name} disabled={busy} onClick={() => remove(entry)}><Trash2 size={17}/></button></div>;
}

type Additions = { added: string[]; first_addition: boolean };

export default function Training({ celebrate, mode, visible, goal, unit, onProgress, onRoutineSaved, dailyCodes }: {
    celebrate: Celebrate; goal: Goal; mode: 'today' | 'training'; visible: boolean; unit: Unit; onProgress: ProgressHandler; onRoutineSaved: () => void; dailyCodes: string[];
}) {
    const { active, selectExercise, locate, controlBusy, refresh: refreshPanel } = useJournal();
    const [data, setData] = useState<TrainingResponse | null>(null);
    const [week, setWeek] = useState<string[][]>([]);
    const [todayDraft, setTodayDraft] = useState<string[]>([]);
    const [day, setDay] = useState(0);
    const [tab, setTab] = useState<'week' | 'month' | 'library'>('week');
    const [pickerOpen, setPickerOpen] = useState(false);
    const [quickTarget, setQuickTarget] = useState<4 | 6>(4);
    const [todayPicker, setTodayPicker] = useState(false);
    const [opened, setOpened] = useState<string | null>(null);
    const [inspected, setInspected] = useState<TrainingExercise | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [pending, setPending] = useState<ActivityInput | null>(null);
    const running = useRef(false);
    const picker = useRef<HTMLDivElement>(null);
    const openedEntry = useRef<HTMLElement>(null);
    const inspectedEntry = useRef<HTMLDivElement>(null);
    const lastWeek = useRef<string[][] | null>(null);
    const lastDate = useRef('');

    const fetchTraining = useCallback(async () => {
        const result = await gameRequest<TrainingResponse>('/juego/rutina');
        setData(result);
        const saved = lastWeek.current;
        setWeek(draft => !saved || JSON.stringify(draft) === JSON.stringify(saved) ? result.week : draft);
        lastWeek.current = result.week;
        if (lastDate.current !== result.local_date) {
            lastDate.current = result.local_date;
            setDay(result.weekday - 1);
            setTodayPicker(false);
            setOpened(null);
        }
        return result;
    }, []);

    const load = useCallback(async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError('');
        try { await fetchTraining(); }
        catch (err) {
            setError(err instanceof GameError ? [401, 419].includes(err.status) ? err.message
                : 'No se pudo leer el calendario (HTTP ' + err.status + ').' : 'No hubo respuesta del calendario. Revisa tu conexión.');
        }
        finally { running.current = false; setBusy(false); }
    }, [fetchTraining]);

    useEffect(() => {
        if (!visible) return;
        void load();
        const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [load, visible, mode, dailyCodes]);
    useEffect(() => {
        if (mode === 'today') setTab('week');
        setNotice('');
    }, [mode]);

    useEffect(() => {
        if (todayPicker || pickerOpen) picker.current?.scrollIntoView({ block: 'start' });
    }, [todayPicker, pickerOpen]);
    useEffect(() => {
        if (opened) openedEntry.current?.scrollIntoView({ block: 'start' });
    }, [opened]);
    useEffect(() => {
        if (inspected) inspectedEntry.current?.scrollIntoView({ block: 'start' });
    }, [inspected]);

    const activeDays = week.filter(d => d.length).length;
    const dirty = data !== null && JSON.stringify(week) !== JSON.stringify(data.week);
    const exerciseFor = (code: string) => data?.catalog.find((exercise) => exercise.code === code);
    const dayExercises = week[day] ?? [];
    const todayCodes = data?.today ?? [];
    const extras = (data?.calendar[data.weekday - 1].codes ?? []).filter(code => !dailyCodes.includes(code) && !todayCodes.includes(code));
    const calendarDates = weekdays.map((_, index) => {
        if (!data) return '';
        const date = new Date(data.local_date + 'T12:00:00Z');
        date.setUTCDate(date.getUTCDate() + index + 1 - data.weekday);
        return date.toISOString().slice(0, 10);
    });
    const dates = calendarDates.map(date => date ? Number(date.slice(-2)) : '');
    const todaysLogs = data?.activities.filter((entry) => !entry.is_routine && entry.local_date === data.local_date) ?? [];
    const handledLocate = useRef(0);
    useEffect(() => {
        if (mode !== 'today' || !locate || locate.source !== 'extra' || handledLocate.current === locate.token || !data?.today.includes(locate.code)) return;
        handledLocate.current = locate.token;
        setOpened(locate.code);
        requestAnimationFrame(() => openedEntry.current?.scrollIntoView({ block: 'start' }));
    }, [locate, mode, data]);
    function updateDay(codes: string[]) {
        setWeek((previous) => previous.map((entry, index) => index === day ? codes : entry));
        setNotice('');
    }
    function toggleCode(codes: string[], code: string) {
        return codes.includes(code) ? codes.filter((entry) => entry !== code) : [...codes, code];
    }

    function congratulate({ added, first_addition }: Additions, where: string, name?: string) {
        if (!added.length) { playGameSound('save'); return; }
        const what = added.length > 1 ? exerciseCount(added.length) : name ?? exerciseFor(added[0])?.name ?? 'Ejercicio';
        const detail = what + ' · ' + where;
        if (first_addition) {
            celebrate('aurora', '¡Primer ejercicio agregado!', detail + ' · Desbloqueaste el marco Aurora');
        } else {
            celebrate('exercise', added.length > 1 ? '¡Muy bien! Ejercicios agregados' : '¡Bien hecho! Ejercicio agregado', detail);
        }
    }

    async function saveRoutine() {
        if (running.current) return;
        running.current = true;
        setBusy(true); setError(''); setNotice(''); playGameSound('select');
        try {
            const result = await gameRequest<Additions & { week: string[][] }>('/juego/rutina', 'PUT', { week });
            setData((previous) => previous ? { ...previous, week: result.week, has_custom_week: true } : previous);
            lastWeek.current = result.week;
            setWeek(result.week);
            setPickerOpen(false);
            onRoutineSaved();
            await fetchTraining();
            setNotice('Semana guardada. Conservamos tus misiones iniciadas.');
            window.scrollTo({ top: 0, behavior: 'instant' });
            congratulate(result, 'Semana');
        } catch { setError('No se pudo confirmar el guardado. Reintenta.'); }
        finally { running.current = false; setBusy(false); }
    }

    async function saveToday(codes: string[]) {
        if (running.current) return;
        running.current = true;
        setBusy(true); setError(''); setNotice(''); playGameSound('select');
        try {
            const result = await gameRequest<Additions & { today: string[]; local_date: string }>('/juego/entrenamiento/hoy', 'PUT', { exercises: codes });
            setData((previous) => previous ? { ...previous, today: result.today, local_date: result.local_date } : previous);
            setTodayDraft(result.today);
            setTodayPicker(false);
            const { added } = result;
            if (added.length) setOpened(added[0]);
            if (added.length && active) selectExercise(added[0], 'extra');
            setNotice(added.length ? (added.length === 1 ? 'Ejercicio agregado' : added.length + ' ejercicios agregados') + ' a Hoy.' : 'Lista de hoy actualizada.');
            congratulate(result, 'Hoy');
            void refreshPanel();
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
            onProgress(result.progress, result.xp_delta, result.unlocks, result.replayed ? undefined : 'activity');
            if (result.replayed) { setNotice('Registro confirmado.'); void refreshPanel(); }
            else void refreshPanel();
            try { await fetchTraining(); } catch { setNotice('Actividad guardada. Actualiza para consultar tus registros.'); }
        } catch (err) {
            if (err instanceof GameError && [409, 422].includes(err.status)) setPending(null);
            setError(err instanceof GameError ? err.message : 'No se pudo confirmar. Reintenta el mismo registro.');
        } finally { running.current = false; setBusy(false); }
    }

    function edited(result: ProgressChange) {
        onProgress(result.progress, result.xp_delta, [], 'edit');
        setNotice('Registro actualizado.');
        void load();
    }

    async function remove(entry: ActivityRecord) {
        if (running.current || !window.confirm('¿Eliminar este registro y descontar ' + entry.xp + ' XP?')) return;
        playGameSound('select');
        running.current = true;
        setBusy(true); setError(''); setNotice('');
        try {
            const result = await gameRequest<ProgressChange>('/juego/actividades/' + entry.id, 'DELETE');
            onProgress(result.progress, result.xp_delta, [], 'remove');
            setData((previous) => previous ? { ...previous, activities: previous.activities.filter((item) => item.id !== entry.id) } : previous);
            setNotice('Registro eliminado.');
        } catch { setError('No se pudo confirmar la eliminación. Reintenta.'); }
        finally { running.current = false; setBusy(false); }
    }

    return <section className="qb-training">
        <div className="qb-section-title">
            <div><span className="qb-kicker">{mode === 'today' ? 'Registro libre' : 'Entrenar'}</span>
            <h2>{mode === 'today' ? 'Ejercicios extra' : tab === 'week' ? 'Mi semana' : 'Biblioteca'}</h2></div>
            {mode === 'today' && data && <button type="button" className="qb-add-exercise" disabled={busy} aria-expanded={todayPicker} onClick={() => { playGameSound(todayPicker ? 'close' : 'open'); setTodayDraft([...todayCodes]); setTodayPicker(!todayPicker); }}>
                {todayPicker ? <><X size={17}/> Cerrar</> : <><Plus size={18}/> Agregar</>}
            </button>}
            {mode === 'training' && data && <span className="qb-week-total">{activeDays === 1 ? '1 día activo' : activeDays + ' días activos'}</span>}
        </div>
        {mode === 'training' && <div className="qb-training-tabs">
            <button type="button" aria-pressed={tab === 'week'} onClick={() => { playGameSound('navigate'); setTab('week'); }}>Rutina semanal</button>
            <button type="button" aria-pressed={tab === 'month'} onClick={() => { playGameSound('navigate'); setTab('month'); setNotice(''); }}>Calendario</button>
            <button type="button" aria-pressed={tab === 'library'} onClick={() => { playGameSound('navigate'); setTab('library'); }}>Ejercicios e historial</button>
        </div>}
        {error && <p role="alert" className="qb-alert">{error} <button type="button" disabled={busy} onClick={() => void load()}>Actualizar</button></p>}
        {notice && <p role="status" className="qb-equipped-label qb-confirmation"><Check size={16}/>{notice}</p>}
        {!data && busy && <p className="qb-muted" role="status">Cargando…</p>}
        {data && !data.catalog.length && <p className="qb-alert">Falta cargar el catálogo de ejercicios.</p>}
        {pending && <p role="status" className="qb-collection-caption">Registro sin confirmar: vuelve a abrir {exerciseFor(pending.exercise_code)?.name ?? pending.exercise_code} para reintentar.</p>}
        {data && mode === 'today' && <>
            {(todayCodes.length > 0 || todaysLogs.length > 0) && <div className="qb-today-extra-top"><span>{exerciseCount(todayCodes.length)} · {logCount(todaysLogs.length)}</span><strong>+{todaysLogs.reduce((sum, item) => sum + item.xp, 0)} XP</strong></div>}
            {!!extras.length && !todayPicker && <button type="button" className="qb-secondary qb-import-routine" disabled={busy || todayCodes.length >= 30} onClick={() => {
                playGameSound('select'); setTodayDraft([...todayCodes, ...extras].slice(0, 30)); setTodayPicker(true);
            }}><CalendarDays size={17}/> Agregar extras de mi rutina ({extras.length})</button>}
            {todayPicker && <div ref={picker} className="qb-picker-panel"><div className="qb-picker-title"><h4>Elige ejercicios para hoy</h4><button type="button" aria-label="Cerrar selección" onClick={() => { playGameSound('close'); setTodayPicker(false); }}><X size={20}/></button></div>
                <ExercisePicker catalog={data.catalog} selected={todayDraft} disabled={busy} onToggle={(code) => setTodayDraft((previous) => toggleCode(previous, code))}/>
                <button type="button" className="qb-quest-submit qb-picker-save" disabled={busy} onClick={() => void saveToday(todayDraft)}>Confirmar {exerciseCount(todayDraft.length)} <Check size={19}/></button>
            </div>}
            {!todayCodes.length && !todayPicker && <div className="qb-training-rest"><Dumbbell size={23}/><div><strong>¿Entrenaste algo más?</strong><small>Gana 10 XP por serie o 1 XP por minuto, hasta 60 XP por actividad de tiempo.</small></div></div>}
            {todayCodes.length > 1 && <p className="qh-sort-hint">Arrastra para ordenar tus extras. Se guardan al soltar.</p>}
            <ReorderList className="qb-collection-list" entries={todayCodes.map(code => ({ key: code, label: exerciseFor(code)?.name ?? code }))}
                disabled={busy || !!pending || todayPicker} change={codes => void saveToday(codes)} render={code => {
                const exercise = exerciseFor(code);
                if (!exercise) return null;
                const logs = todaysLogs.filter((entry) => entry.exercise_code === code);
                const current = active?.focus_code === code && active.focus_source === 'extra';
                return <article ref={opened === code ? openedEntry : undefined} className="qb-exercise-entry" data-current-exercise={current || undefined}><button type="button" className="qb-exercise-toggle" aria-expanded={opened === code} onClick={() => {
                    playGameSound(opened === code ? 'close' : 'open'); if (opened !== code) selectExercise(code, 'extra'); setOpened(opened === code ? null : code);
                }}>
                    <ExerciseIcon exercise={exercise}/><span><strong>{exercise.name}</strong><small>{exerciseGroup(exercise)} · {logCount(logs.length)}</small><EquipmentBadge exercise={exercise}/>{current && <small className="qh-current-tag">Ejercicio actual</small>}</span><span className="qb-daily-xp">+{logs.reduce((sum, log) => sum + log.xp, 0)} XP</span><ChevronDown size={17}/>
                </button>{opened === code && <div className="qb-exercise-detail">
                    <p>{exercise.equipment}</p>{active && !current && <button className="qh-focus-action" type="button" disabled={controlBusy || busy} onClick={() => selectExercise(code, 'extra')}>Elegir como ejercicio actual</button>}<details><summary>Ver técnica</summary><p>{exercise.instructions}</p></details>
                    {logs.map((entry) => <RecordRow edited={edited} key={entry.id} entry={entry} busy={busy} remove={(value) => void remove(value)}/>)}
                    <ActivityForm exercise={exercise} unit={unit} busy={busy} pending={pending} onRecord={record}/>
                    <button type="button" className="qb-text-button" disabled={busy} onClick={() => { if (window.confirm('¿Quitar de la lista de hoy? Los registros guardados se conservan en el historial.')) void saveToday(todayCodes.filter((item) => item !== code)); }}><X size={17}/> Quitar de la lista de hoy</button>
                </div>}</article>;
            }}/>
            {todaysLogs.some((entry) => !todayCodes.includes(entry.exercise_code)) && <><h4>Otros registros de hoy</h4>{todaysLogs.filter((entry) => !todayCodes.includes(entry.exercise_code)).map((entry) => <RecordRow edited={edited} key={entry.id} entry={entry} busy={busy} remove={(value) => void remove(value)}/>)}</>}
        </>}
        {data && mode === 'training' && tab === 'month' && <RoutineCalendar data={data} initial={calendarDates[day]}
            saved={async () => { onRoutineSaved(); await fetchTraining(); }}/>}
        {data && mode === 'training' && tab === 'week' && <>
            <RoutinePresets goal={goal} disabled={busy} catalog={data.catalog} apply={draft => {
                setWeek(draft); setDay(draft.findIndex(items => items.length > 0));
                setPickerOpen(false); setNotice('Plantilla lista. Revisa los días y pulsa Guardar semana.');
            }}/>
            <div className="qb-week" aria-label="Día de la semana">{weekdays.map((label, index) => <button type="button" key={label} data-status={data.calendar[index].status} aria-pressed={day === index} aria-current={index === data.weekday - 1 ? 'date' : undefined} aria-label={fullDays[index] + ', ' + exerciseCount(week[index]?.length ?? 0) + ', ' + statusText(data.calendar[index])} onClick={() => { playGameSound('tick'); setDay(index); setPickerOpen(false); }}>
                <span>{label}</span><strong>{dates[index]}</strong><DayMark day={data.calendar[index]}/>
            </button>)}</div>
            <p className="qb-collection-caption">{statusText(data.calendar[day])} · {data.calendar[day].custom ? 'Esta fecha tiene su propio plan.' : 'Semana base · se repite cada semana.'}
                {' '}<button type="button" className="qb-text-button" onClick={() => setTab('month')}>Ver fecha</button></p>
            <div className="qb-collection-subheading"><h4>{fullDays[day]}{day === data.weekday - 1 ? ' · Hoy' : ''}</h4><button type="button" className="qb-add-exercise" aria-expanded={pickerOpen} onClick={() => { playGameSound(pickerOpen ? 'close' : 'open'); setPickerOpen(!pickerOpen); }} disabled={busy}>{pickerOpen ? <><X size={18}/> Cerrar</> : <><Plus size={18}/> Manual</>}</button></div>
            <RoutineQuickFill key={day} catalog={data.catalog} codes={dayExercises} target={quickTarget} setTarget={setQuickTarget}
                disabled={busy} change={updateDay} targetDate={calendarDates[day]}
                history={data.routine_history ?? []}
                planned={week.flatMap((codes, index) => data.has_custom_week || JSON.stringify(codes) !== JSON.stringify(data.default_week[index])
                    ? [{ date: calendarDates[index], codes }] : [])}/>
            {dayExercises.length > 0 && <p className="qb-collection-caption">Arrastra el asa o usa las flechas. El gimnasio sigue este orden. Los primeros tres también generan misiones en Hoy.</p>}
            {dayExercises.length ? <ReorderList className="qb-collection-list" entries={dayExercises.map(code => ({ key: code, label: exerciseFor(code)?.name ?? code }))}
                disabled={busy} change={updateDay} render={code => {
                    const exercise = exerciseFor(code);
                    const label = exercise?.name ?? code;
                    const index = dayExercises.indexOf(code);
                    return <div className="qb-routine-entry">
                        {exercise && <ExerciseIcon exercise={exercise}/>}
                        <div><strong>{label}</strong><small><b>Ejercicio {index + 1}</b> · {exercise ? exerciseGroup(exercise) : 'No disponible'}</small>{exercise && <EquipmentBadge exercise={exercise}/>}</div>
                        <button type="button" aria-label={'Quitar ' + label} onClick={() => { playGameSound('remove'); updateDay(dayExercises.filter(entry => entry !== code)); }} disabled={busy}><X size={19}/></button>
                    </div>;
                }}/> : <div className="qb-training-rest"><Footprints size={22}/><div><strong>Día de descanso</strong><small>Agrega ejercicios si quieres cambiar el plan.</small></div></div>}
            {pickerOpen && <div ref={picker} className="qb-picker-panel"><div className="qb-picker-title"><h4>Ejercicios para {fullDays[day]}</h4><button type="button" onClick={() => { playGameSound('select'); setPickerOpen(false); }} aria-label="Cerrar selección"><Check size={20}/></button></div>
                <ExercisePicker catalog={data.catalog} selected={dayExercises} max={routineDayLimit} disabled={busy} onToggle={(code) => updateDay(toggleCode(dayExercises, code))}/></div>}
            <div className={'qb-training-actions' + (dirty ? ' qb-dirty' : '')}><button type="button" className="qb-secondary" onClick={() => { playGameSound('select'); setWeek(data.default_week.map((entry) => [...entry])); setNotice(''); }} disabled={busy}>Plan inicial</button>
                <button type="button" className="qb-quest-submit" disabled={busy || !dirty} onClick={() => void saveRoutine()}>{busy ? 'Guardando…' : 'Guardar semana'}</button></div>
            {dirty && <p className="qb-collection-caption">Cambios sin guardar.</p>}
        </>}
        {data && mode === 'training' && tab === 'library' && <>
            <NewExercise created={async (code, name, first) => {
                congratulate({ added: [code], first_addition: first }, 'Biblioteca', name);
                void refreshPanel();
                const result = await fetchTraining();
                setInspected(result.catalog.find(item => item.code === code) ?? null);
                setNotice('Ya puedes elegir tu ejercicio en Hoy y en el calendario.');
            }}/>
            <ExercisePicker catalog={data.catalog} onInspect={(exercise) => setInspected(exercise)}/>
            {inspected && <div ref={inspectedEntry} className="qb-picker-panel" key={inspected.code}><div className="qb-picker-title"><h4>{inspected.name}</h4><button type="button" aria-label="Cerrar ejercicio" onClick={() => { playGameSound('select'); setInspected(null); }}><X size={20}/></button></div>
                <div className="qb-exercise-detail"><p><strong>Equipo:</strong> {inspected.equipment}</p><p>{inspected.instructions}</p>{inspected.tips && <p><strong>Consejo:</strong> {inspected.tips}</p>}
                    {inspected.alternative && exerciseFor(inspected.alternative) && <button type="button" className="qb-text-button" onClick={() => { playGameSound('select'); setInspected(exerciseFor(inspected.alternative!) ?? null); }}>Alternativa: {exerciseFor(inspected.alternative)?.name}</button>}
                    <ActivityForm exercise={inspected} unit={unit} busy={busy} pending={pending} onRecord={record}/>
                </div></div>}
            <div className="qb-collection-subheading"><h4>Historial de actividades</h4><span>{data.activities.length}</span></div>
            <div className="qb-collection-list">{data.activities.map((entry) => <RecordRow edited={edited} key={entry.id} entry={entry} busy={busy} remove={(value) => void remove(value)}/>)}</div>
            {!data.activities.length && <p className="qb-collection-caption">Aún no tienes actividades extra registradas.</p>}
        </>}
    </section>;
}
