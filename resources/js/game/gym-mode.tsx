import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Dumbbell, List, RefreshCw, Timer, Trash2, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { exerciseGroup, ExerciseIcon } from './exercise-picker';
import { gameRequest, GameError } from './http';
import { playGameSound, setSoundEnabled, soundEnabled } from './game-sound';
import { clock, type Control, type Run, RunSummary, useJournal } from './journal';
import GymFields, { recordLabel, type GymHistory, type GymRecord, type GymValues } from './gym-fields';
import { EditEntry, effortLabel } from './set-tools';
import type { ProgressChange, ProgressHandler, TrainingResponse, TrainingExercise, Unit } from './types';

type Item = { key: string; source: 'routine'; exercise: TrainingExercise; count: number };
type Attempt = { item: Item; run: number; requestId: string; values: GymValues; date: string };

function buildPlan(routine: TrainingResponse): Item[] {
    const codes = routine.calendar[routine.weekday - 1].codes;
    return codes.flatMap(code => {
        const exercise = routine.catalog.find(e => e.code === code);
        const count = routine.activities.filter(a => a.is_routine && a.local_date === routine.local_date
            && a.exercise_code === code && a.kind !== 'warmup').length;
        return exercise ? [{ key: code, source: 'routine' as const, exercise, count }] : [];
    });
}

function itemStatus(item: Item) {
    return item.count ? item.count + (item.count === 1 ? ' registro' : ' registros') : 'Pendiente';
}

export default function GymMode({ unit, meterRef, onProgress, onExit }: {
    unit: Unit; meterRef: (element: HTMLDivElement | null) => void; onProgress: ProgressHandler;
    onExit: () => void;
}) {
    const { report, active, refresh, synced, until, control, controlBusy, controlError } = useJournal();
    const [routine, setRoutine] = useState<TrainingResponse | null>(null);
    const [selection, setSelection] = useState('');
    const [loading, setLoading] = useState(true);
    const [planReady, setPlanReady] = useState(false);
    const [history, setHistory] = useState<GymHistory | null>(null);
    const [historyError, setHistoryError] = useState(false);
    const [pending, setPending] = useState<Attempt | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [sound, setSound] = useState(soundEnabled);
    const [now, setNow] = useState(Date.now);
    const [summary, setSummary] = useState<Run | null>(null);
    const [saveVersion, setSaveVersion] = useState(0);
    const [dockAction, setDockAction] = useState<HTMLDivElement | null>(null);
    const picker = useRef<HTMLDialogElement>(null);
    const running = useRef(false);
    const historyVersion = useRef(0);
    const planVersion = useRef(0);
    const startId = useRef('');
    const initialFocus = useRef(active?.focus_source === 'routine' ? active.focus_code : null);
    const previousTab = useRef<HTMLButtonElement>(null);

    const plan = routine ? buildPlan(routine) : [];
    const current = plan.find(item => item.key === selection) ?? plan.find(item => item.key === initialFocus.current)
        ?? plan.find(item => !item.count) ?? plan[0];
    const currentIndex = current ? plan.indexOf(current) : -1;
    const code = current?.exercise.code;
    const locked = busy || controlBusy || loading;
    const disabled = locked || !!pending || !planReady;

    const loadPlan = useCallback(async () => {
        const version = ++planVersion.current;
        setLoading(true);
        try {
            const next = await gameRequest<TrainingResponse>('/juego/rutina');
            if (version !== planVersion.current) return false;
            setRoutine(next); setPlanReady(true);
            return true;
        } catch {
            if (version === planVersion.current) { setPlanReady(false); setError('No pudimos actualizar tu rutina. Reintenta.'); }
            return false;
        } finally { if (version === planVersion.current) setLoading(false); }
    }, []);

    const loadHistory = useCallback(async (exerciseCode: string) => {
        const version = ++historyVersion.current;
        setHistory(null); setHistoryError(false);
        try {
            const result = await gameRequest<GymHistory>('/juego/gimnasio/ejercicios/' + encodeURIComponent(exerciseCode) + '/historial');
            if (version === historyVersion.current) setHistory(result);
            return result;
        } catch {
            if (version === historyVersion.current) setHistoryError(true);
            return null;
        }
    }, []);

    useEffect(() => { void loadPlan(); }, [loadPlan, report?.local_date]);
    useEffect(() => {
        if (!code) return;
        void loadHistory(code);
        return () => { ++historyVersion.current; };
    }, [code, active?.id, report?.local_date, loadHistory]);
    useEffect(() => {
        if (!active) return;
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 500);
        return () => window.clearInterval(timer);
    }, [active?.id]);
    useEffect(() => {
        if (!pending) return;
        const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [pending]);

    async function refreshAll() {
        setError('');
        await refresh();
        await loadPlan();
        if (code) await loadHistory(code);
    }
    function exit() {
        if (busy || controlBusy) return;
        if (pending && !window.confirm('Aún falta confirmar un registro. Si sales, comprueba tu historial antes de volver a registrarlo. ¿Salir?')) return;
        playGameSound('close');
        onExit();
    }

    async function choose(item: Item) {
        if (disabled) return;
        setSelection(item.key); setMessage(''); setError('');
        picker.current?.close();
        playGameSound('navigate');
        if (active && (active.focus_code !== item.exercise.code || active.focus_source !== item.source)) {
            await control({ action: 'focus', source: item.source, code: item.exercise.code });
        }
    }
    function openPicker() {
        setError('');
        playGameSound('open');
        picker.current?.showModal();
    }

    async function start() {
        if (running.current || disabled || active || !current) return;
        running.current = true; setBusy(true); setError('');
        try {
            startId.current ||= crypto.randomUUID();
            const result = await gameRequest<{ id: number }>('/juego/entrenamientos', 'POST', { request_id: startId.current });
            startId.current = '';
            setSelection(current.key);
            await gameRequest('/juego/entrenamientos/' + result.id + '/control', 'PUT', {
                action: 'focus', source: current.source, code: current.exercise.code,
            });
            playGameSound('start');
        } catch { setError('No pudimos confirmar el inicio. Verifica la sesión y vuelve a intentar.'); }
        finally { await refresh(); running.current = false; setBusy(false); }
    }

    async function finish() {
        if (!active || running.current || disabled || !window.confirm('¿Finalizar entrenamiento? Tus series quedarán guardadas.')) return;
        running.current = true; setBusy(true); setError('');
        try {
            const id = active.id;
            await gameRequest('/juego/entrenamientos/' + id + '/fin', 'POST');
            const next = await refresh();
            const completed = next?.runs.find(run => run.id === id && run.ended_at);
            if (!completed) { setError('Sesión finalizada. Actualiza para consultar el resumen.'); return; }
            playGameSound('finish'); setSummary(completed);
        } catch { setError('No pudimos confirmar el final. Actualiza la sesión.'); await refresh(); }
        finally { running.current = false; setBusy(false); }
    }

    const countFor = (item: Item) => history?.exercise_code === item.exercise.code ? history.current.filter(row => row.source === item.source).length : 0;
    const position = current ? countFor(current) + 1 : 1;
    const historyValid = !!history && history.exercise_code === code && history.run_id === (active?.id ?? null) && history.local_date === routine?.local_date;

    async function save(values?: GymValues): Promise<boolean> {
        if (running.current || locked || (!pending && (!values || !active || !current || !historyValid || !planReady))) return false;
        let attempt = pending;
        if (!attempt && active && current && values) {
            attempt = { item: current, run: active.id, requestId: crypto.randomUUID(), values, date: routine!.local_date };
        }
        if (!attempt) return false;
        const { item, run, requestId, date, values: input } = attempt;
        running.current = true; setBusy(true); setPending(attempt); setError(''); setMessage('');
        let confirmed = false;
        try {
            const result = await gameRequest<ProgressChange & { replayed: boolean }>('/juego/actividades', 'POST', {
                ...input, request_id: requestId, training_run_id: run, routine_date: date, exercise_code: item.exercise.code,
            });
            confirmed = true;
            onProgress(result.progress, result.xp_delta, result.unlocks, result.replayed ? undefined : 'activity');
            setPending(null);
            setMessage(result.replayed ? 'Registro confirmado' : 'Registrado · +' + result.xp_delta + ' XP');
            await Promise.all([refresh(), loadPlan(), loadHistory(item.exercise.code)]);
            setSaveVersion(v => v + 1);
            return true;
        } catch (err) {
            if (confirmed) {
                setPending(null);
                setError('Registro guardado. Actualiza para consultar tus series.');
                return true;
            }
            if (err instanceof GameError && [400, 403, 404, 409, 422].includes(err.status)) {
                setPending(null);
                setError('El registro no se guardó o cambió en otro dispositivo. Revisa los datos actualizados.');
                await Promise.all([refresh(), loadPlan(), loadHistory(item.exercise.code)]);
            } else {
                setError('Falta confirmar el registro. Reintenta el mismo intento para evitar duplicados.');
            }
            return false;
        } finally { running.current = false; setBusy(false); }
    }

    async function corrected(result: ProgressChange) {
        running.current = true; setBusy(true);
        try {
            onProgress(result.progress, result.xp_delta, result.unlocks, 'edit');
            setMessage('Registro corregido');
            await refreshAll();
        } finally { running.current = false; setBusy(false); }
    }

    async function remove(row: GymRecord) {
        if (disabled || running.current || !window.confirm('¿Eliminar este registro y ajustar tu XP?')) return;
        running.current = true; setBusy(true); setError('');
        try {
            const path = row.session_id === null ? '/juego/actividades/' : '/juego/sesiones/' + row.session_id + '/series/';
            const result = await gameRequest<ProgressChange>(path + row.id, 'DELETE');
            onProgress(result.progress, result.xp_delta, [], 'remove');
            setMessage('Registro eliminado');
            await refreshAll();
        } catch { setError('No pudimos confirmar la eliminación. Actualiza tu registro.'); }
        finally { running.current = false; setBusy(false); }
    }

    async function rest(input: Control) {
        playGameSound(input.action === 'rest' ? 'pause' : input.action === 'stop' ? 'resume' : input.action === 'extend' ? 'extend' : 'tick');
        await control(input);
    }

    const elapsed = active ? clock(active.seconds + Math.max(0, now - synced) / 1000) : '00:00';
    const remaining = Math.max(0, Math.ceil((until - now) / 1000));
    const medals = report?.medals.filter(m => m.pending).length ?? 0;
    const entries = current && historyValid && history.today.filter(row => row.source === current.source) || [];
    const formDisabled = disabled || !historyValid;
    const complete = plan.filter(item => item.count > 0).length;

    return <section className="qg-mode" aria-label="Modo gimnasio">
        <header className="qg-header">
            <button className="qg-icon" type="button" onClick={exit} aria-label="Salir del modo gimnasio" disabled={busy || controlBusy}><ArrowLeft size={23}/></button>
            <div className="qg-header-copy"><strong>Modo gimnasio</strong><small>{active ? 'Entrenamiento activo' : summary ? 'Sesión terminada' : 'Listo para entrenar'}</small></div>
            <button type="button" className="qg-icon" aria-label={sound ? 'Silenciar sonidos' : 'Activar sonidos'} onClick={() => {
                setSoundEnabled(!sound); setSound(!sound); if (!sound) playGameSound('select');
            }}>{sound ? <Volume2 size={20}/> : <VolumeX size={20}/>}</button>
            {active && <button type="button" className="qg-finish" disabled={disabled} onClick={() => void finish()}>Finalizar</button>}
        </header>
        <div className="qg-content">
            <div className="qg-stats">
                <div><Timer size={17}/><strong>{elapsed}</strong><small>Tiempo</small></div>
                <div><Dumbbell size={17}/><strong>{active?.sets ?? 0}</strong><small>Series</small></div>
                <div><Zap size={17}/><strong>+{active?.xp ?? 0}</strong><small>XP sesión</small></div>
            </div>
            <div className="qg-meter" ref={meterRef}/>
            {(error || controlError) && <div className="qg-warning" role="alert">{error || controlError}
                {!pending && <button type="button" disabled={locked} onClick={() => void refreshAll()}><RefreshCw size={15}/> Actualizar</button>}</div>}
            {pending && <div className="qg-warning" role="status"><span>{busy ? 'Guardando registro…' : 'Registro pendiente de confirmar'}</span>
                <button className="qg-primary" type="button" disabled={locked} onClick={() => void save()}>{busy ? 'Guardando…' : 'Confirmar el mismo registro'}</button></div>}
            {summary && <div className="qg-summary"><CircleCheck size={42}/><h2>¡Entrenamiento terminado!</h2>
                <RunSummary run={summary}/>{medals > 0 && <p>{medals} medallas listas para celebrar al volver a QuestBody.</p>}
                <button className="qg-primary" type="button" onClick={exit}>Volver al juego <ArrowRight size={19}/></button></div>}
            {!summary && <>
                <button ref={previousTab} type="button" className="qg-plan-toggle" onClick={() => openPicker()} disabled={disabled || !plan.length}>
                    <List size={20}/><div><strong>{plan.length ? 'Ejercicio ' + (currentIndex + 1) + ' de ' + plan.length : 'Tu entrenamiento de hoy'}</strong>
                        <small>{complete}/{plan.length} ejercicios realizados</small></div>
                    <span>Cambiar <ChevronDown size={16}/></span>
                </button>
                {loading && !routine && <p role="status" className="qg-empty">Cargando ejercicios…</p>}
                {routine && !current && <div className="qg-empty"><Dumbbell size={32}/><h2>Sin ejercicios para hoy</h2>
                    <p>Programa tu rutina desde Entrenar → Calendario.</p>
                    <button className="qg-primary" type="button" onClick={exit}>Volver a QuestBody</button></div>}
                {current && <>
                    <div className="qg-exercise">
                        <ExerciseIcon exercise={current.exercise}/>
                        <div><small>{'Rutina · ' + itemStatus(current)}</small>
                            <h2>{current.exercise.name}</h2><p>{exerciseGroup(current.exercise)} · {current.exercise.equipment}</p></div>
                    </div>
                    {historyError && <p className="qg-warning">No pudimos cargar tus series anteriores. <button type="button" onClick={() => code && void loadHistory(code)}>Reintentar</button></p>}
                    <GymFields key={current.key + ':' + saveVersion} history={historyValid ? history : null} unit={unit} strength={current.exercise.category === 'strength'}
                        mission={false} available position={position} onSave={save} onStart={() => void start()}
                        canLog={!!active} disabled={formDisabled || !historyValid} pending={!!pending} dock={dockAction}/>
                    <div className="qg-log">
                        <h3>Registrado hoy <small>{entries.length} {entries.length === 1 ? 'registro' : 'registros'}</small></h3>
                        {entries.map((row, i) => <div key={row.source + row.id} className="qg-log-row"><Check size={16}/><span>{i + 1}</span>
                            <div><strong>{recordLabel(row)}</strong>{effortLabel(row) && <small>{effortLabel(row)}</small>}</div>
                            <EditEntry entry={row} session={row.session_id ?? undefined} name={current.exercise.name + ' · ' + (i + 1)} saved={result => void corrected(result)} disabled={disabled}/>
                            <button type="button" className="qg-icon" aria-label={'Eliminar registro ' + (i + 1)} disabled={disabled} onClick={() => void remove(row)}><Trash2 size={16}/></button>
                        </div>)}
                        {!entries.length && <small>{historyValid ? 'Todavía no tienes registros de este tipo.' : 'Consultando tus registros…'}</small>}
                    </div>
                    <div className="qg-nav">
                        <button type="button" disabled={disabled || currentIndex <= 0} onClick={() => void choose(plan[currentIndex - 1])}><ChevronLeft size={20}/> Anterior</button>
                        <button type="button" disabled={disabled} onClick={() => currentIndex + 1 < plan.length ? void choose(plan[currentIndex + 1]) : openPicker()}>
                            {currentIndex + 1 < plan.length ? 'Siguiente ejercicio' : 'Ver rutina'}<ChevronRight size={20}/></button>
                    </div>
                    <details className="qg-technique"><summary>Ver técnica del ejercicio</summary><p>{current.exercise.instructions}</p></details>
                </>}
            </>}
        </div>
        {!summary && <footer className="qg-dock">
            {message && <div className="qg-saved" role="status"><CircleCheck size={17}/>{message}</div>}
            {!!medals && <div className="qg-awards"><Zap size={13}/>{medals} {medals === 1 ? 'medalla pendiente' : 'medallas pendientes'} de celebrar al salir</div>}
            {active && <>
                <div className="qg-rest">
                    <div><span>{remaining ? 'Descanso restante' : 'Descanso'}</span><strong data-running={!!remaining}>{remaining ? clock(remaining) : active.rest_target ? clock(active.rest_target) : 'Manual'}</strong></div>
                    {remaining ? <><button type="button" disabled={disabled || remaining > 585} onClick={() => void rest({ action: 'extend' })}>+15 s</button>
                        <button type="button" disabled={disabled} className="qg-rest-main" onClick={() => void rest({ action: 'stop' })}>Continuar</button></>
                        : <button type="button" disabled={disabled} className="qg-rest-main" onClick={() => void rest({ action: 'rest' })}><Timer size={18}/> Descansar</button>}
                </div>
                <div className="qg-presets" aria-label="Ajustar descanso automático">{[0,30,60,90,120,180].map(value => <button key={value} type="button"
                    aria-pressed={active.rest_target === value} disabled={disabled} onClick={() => void rest({ action: 'target', seconds: value })}>{value ? clock(value) : 'Off'}</button>)}</div>
            </>}
            <div className="qg-dock-action" ref={setDockAction}/>
        </footer>}
        <dialog className="qg-picker" ref={picker} aria-label="Seleccionar ejercicio" onClose={() => previousTab.current?.focus()} onCancel={event => { if (busy) event.preventDefault(); }}>
            <div className="qg-picker-heading"><div><h2>Rutina de hoy</h2><small>{plan.length} ejercicios</small></div>
                <button type="button" className="qg-icon" aria-label="Cerrar ejercicios" disabled={busy} onClick={() => picker.current?.close()}><X size={21}/></button></div>
                <div className="qg-picker-list">{plan.map(item => <button type="button" key={item.key} data-selected={item.key === current?.key}
                    disabled={disabled} onClick={() => void choose(item)}><ExerciseIcon exercise={item.exercise}/><div><strong>{item.exercise.name}</strong><small>{itemStatus(item)}</small></div>
                    {item.count > 0 ? <CircleCheck size={20}/> : <ChevronRight size={20}/>}</button>)}</div>
            {error && <p className="qg-warning" role="alert">{error}</p>}
        </dialog>
    </section>;
}
