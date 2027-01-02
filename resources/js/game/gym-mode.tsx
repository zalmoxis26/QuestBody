import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Dumbbell, List, Plus, RefreshCw, Timer, Trash2, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ExercisePicker, { exerciseGroup, ExerciseIcon } from './exercise-picker';
import { gameRequest, GameError } from './http';
import { playGameSound, setSoundEnabled, soundEnabled } from './game-sound';
import { clock, type Control, type Run, RunSummary, useJournal } from './journal';
import GymFields, { recordLabel, type GymHistory, type GymRecord, type GymValues } from './gym-fields';
import { EditEntry, effortLabel } from './set-tools';
import type { Celebrate, XpNotice } from './progress-hud';
import type { AvatarAppearance, MissionResponse, MissionSummary, PlayerProgress, ProgressChange, ProgressHandler, SetCorrection, SetResponse, TodayResponse, TrainingResponse, Unit } from './types';

type Source = 'mission' | 'extra';
type Exercise = MissionSummary['exercise'];
type Item = { key: string; source: Source; exercise: Exercise; mission?: MissionSummary };
type Attempt = {
    item: Item; run: number; requestId: string; position: number; values: GymValues; session?: number;
};

function itemKey(source: Source, code: string) { return source + ':' + code; }

function buildPlan(missions: MissionSummary[], routine: TrainingResponse): Item[] {
    const daily = new Set(missions.map(m => m.exercise.code));
    const items: Item[] = missions.map(mission => ({ key: itemKey('mission', mission.exercise.code), source: 'mission', exercise: mission.exercise, mission }));
    const extras = [...new Set([...routine.today, ...(routine.week[routine.weekday - 1] ?? []).filter(code => !daily.has(code))])];
    for (const code of extras) {
        const exercise = routine.catalog.find(e => e.code === code);
        if (exercise) items.push({ key: itemKey('extra', code), source: 'extra', exercise });
    }
    return items;
}

function missionDone(mission?: MissionSummary) { return mission?.status === 'completed'; }
function itemStatus(item: Item, routine: TrainingResponse | null) {
    if (item.mission) {
        if (missionDone(item.mission)) return 'Completada';
        if (item.mission.status === 'expired') return 'Vencida';
        return item.mission.target_minutes ? item.mission.minutes_done + '/' + item.mission.target_minutes + ' min' : item.mission.sets_done + '/' + item.mission.target_sets + ' series';
    }
    const count = routine?.activities.filter(a => a.local_date === routine.local_date && a.exercise_code === item.exercise.code).length ?? 0;
    return count ? count + ' registro' + (count === 1 ? '' : 's') : 'Extra';
}

export default function GymMode({ unit, progress, notice, onProgress, onAppearance, celebrate, onExit }: {
    unit: Unit; progress: PlayerProgress | null; notice: XpNotice | null; onProgress: ProgressHandler;
    onAppearance: (avatar: AvatarAppearance) => void; celebrate: Celebrate; onExit: () => void;
}) {
    const { report, active, refresh, synced, until, control, controlBusy, controlError } = useJournal();
    const [routine, setRoutine] = useState<TrainingResponse | null>(null);
    const [missions, setMissions] = useState<MissionSummary[]>([]);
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
    const [showLibrary, setShowLibrary] = useState(false);
    const [saveVersion, setSaveVersion] = useState(0);
    const [dockAction, setDockAction] = useState<HTMLDivElement | null>(null);
    const [noticeSeen, setNoticeSeen] = useState<number | null>(null);
    const picker = useRef<HTMLDialogElement>(null);
    const running = useRef(false);
    const historyVersion = useRef(0);
    const planVersion = useRef(0);
    const startId = useRef('');
    const initialFocus = useRef(active?.focus_code && active.focus_source ? itemKey(active.focus_source, active.focus_code) : '');
    const previousTab = useRef<HTMLButtonElement>(null);

    const plan = routine ? buildPlan(missions, routine) : [];
    const current = plan.find(item => item.key === selection) ?? plan.find(item => item.key === initialFocus.current)
        ?? plan.find(item => !missionDone(item.mission) && item.mission?.status !== 'expired') ?? plan[0];
    const currentIndex = current ? plan.indexOf(current) : -1;
    const code = current?.exercise.code;
    const currentMission = current?.mission;
    const locked = busy || controlBusy || loading;
    const disabled = locked || !!pending || !planReady;

    const loadPlan = useCallback(async () => {
        const version = ++planVersion.current;
        setLoading(true);
        try {
            const [today, next] = await Promise.all([
                gameRequest<TodayResponse>('/juego/misiones/hoy', 'POST'),
                gameRequest<TrainingResponse>('/juego/rutina'),
            ]);
            if (today.local_date !== next.local_date) throw Error('Cambió el día.');
            if (version !== planVersion.current) return false;
            setMissions(today.missions); setRoutine(next); setPlanReady(true);
            onProgress(today.progress);
            return true;
        } catch {
            if (version === planVersion.current) { setPlanReady(false); setError('No pudimos actualizar tu rutina. Reintenta.'); }
            return false;
        } finally { if (version === planVersion.current) setLoading(false); }
    }, [onProgress]);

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
        if (!notice) return;
        const timer = window.setTimeout(() => setNoticeSeen(notice.id), 2600);
        return () => clearTimeout(timer);
    }, [notice]);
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
    function openPicker(library = false) {
        setShowLibrary(library); setError('');
        playGameSound('open');
        picker.current?.showModal();
    }

    async function addExercise(exercise: Exercise) {
        if (running.current || disabled) return;
        const existing = plan.find(item => item.exercise.code === exercise.code && item.source === 'extra')
            ?? plan.find(item => item.exercise.code === exercise.code && !missionDone(item.mission));
        if (existing) { await choose(existing); return; }
        running.current = true; setBusy(true); setError('');
        try {
            const fresh = await gameRequest<TrainingResponse>('/juego/rutina');
            if (fresh.today.includes(exercise.code)) {
                await loadPlan();
            } else {
                const next = await gameRequest<{ first_addition: boolean; added: string[] }>('/juego/entrenamiento/hoy', 'PUT',
                    { exercises: [...fresh.today, exercise.code] });
                if (next.added.length) celebrate(next.first_addition ? 'aurora' : 'exercise', '¡Ejercicio agregado!', exercise.name);
                await loadPlan();
            }
            setSelection(itemKey('extra', exercise.code));
            picker.current?.close();
            if (active) await control({ action: 'focus', source: 'extra', code: exercise.code });
            await refresh();
        } catch { setError('No pudimos añadir el ejercicio. Revisa tu lista y reintenta.'); }
        finally { running.current = false; setBusy(false); }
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
    const position = currentMission ? currentMission.sets_done + 1 : current ? countFor(current) + 1 : 1;
    const historyValid = !!history && history.exercise_code === code && history.run_id === (active?.id ?? null) && history.local_date === routine?.local_date;

    async function save(values?: GymValues): Promise<boolean> {
        if (running.current || locked || (!pending && (!values || !active || !current || !historyValid || !planReady))) return false;
        let attempt = pending;
        if (!attempt && active && current && values) {
            attempt = { item: current, run: active.id, requestId: crypto.randomUUID(), position, values, session: current.mission?.session?.id };
        }
        if (!attempt) return false;
        const { item, run, requestId, position: setPosition, values: input } = attempt;
        running.current = true; setBusy(true); setPending(attempt); setError(''); setMessage('');
        let confirmed = false;
        try {
            let result: ProgressChange & { replayed: boolean };
            const payload = { ...input, request_id: requestId, training_run_id: run };
            if (item.mission) {
                let session = attempt.session;
                if (!session) {
                    const opened = await gameRequest<MissionResponse>('/juego/misiones/' + item.mission.id + '/sesion', 'POST');
                    session = opened.mission.session?.id;
                    if (!session) throw new GameError(409, 'Misión no disponible.');
                    attempt = { ...attempt, session }; setPending(attempt);
                }
                const saved = await gameRequest<SetResponse>('/juego/sesiones/' + session + '/series', 'POST', { ...payload, position: setPosition });
                setMissions(items => items.map(m => m.id === saved.mission.id ? saved.mission : m));
                result = saved;
                confirmed = true;
                onProgress(saved.progress, saved.xp_delta, saved.unlocks, saved.replayed ? undefined : saved.reward ? 'mission' : 'set');
            } else {
                result = await gameRequest<ProgressChange & { replayed: boolean }>('/juego/actividades', 'POST', { ...payload, exercise_code: item.exercise.code });
                confirmed = true;
                onProgress(result.progress, result.xp_delta, result.unlocks, result.replayed ? undefined : 'activity');
            }
            setPending(null);
            setMessage(result.replayed ? 'Registro confirmado' : item.mission && result.xp_delta > 0 ? '¡Misión completada! +' + result.xp_delta + ' XP' : result.xp_delta > 0 ? 'Registrado · +' + result.xp_delta + ' XP' : '¡Serie guardada!');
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
            if ('avatar' in result) onAppearance((result as SetCorrection).avatar);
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
            if ('avatar' in result) onAppearance((result as SetCorrection).avatar);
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
    const visibleNotice = notice && notice.id !== noticeSeen && ['mission', 'set', 'xp', 'aurora', 'exercise'].includes(notice.effect ?? 'set') ? notice : null;
    const medals = report?.medals.filter(m => m.pending).length ?? 0;
    const entries = current && historyValid && history.today.filter(row => row.source === current.source) || [];
    const available = current && !missionDone(currentMission) && currentMission?.status !== 'expired';
    const formDisabled = disabled || !historyValid;
    const complete = missions.filter(m => missionDone(m)).length;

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
            {progress && <div className="qg-level"><span>Nv. {progress.level}</span><i><i style={{ width: (100 * progress.level_xp / progress.next_level_cost) + '%' }}/></i>
                <span>{progress.level === 50 ? 'Máx.' : progress.level_xp + '/' + progress.next_level_cost}</span></div>}
            {(error || controlError) && <div className="qg-warning" role="alert">{error || controlError}
                {!pending && <button type="button" disabled={locked} onClick={() => void refreshAll()}><RefreshCw size={15}/> Actualizar</button>}</div>}
            {pending && <div className="qg-warning" role="status"><span>{busy ? 'Guardando registro…' : 'Registro pendiente de confirmar'}</span>
                <button className="qg-primary" type="button" disabled={locked} onClick={() => void save()}>{busy ? 'Guardando…' : 'Confirmar el mismo registro'}</button></div>}
            {summary && <div className="qg-summary"><CircleCheck size={42}/><h2>¡Entrenamiento terminado!</h2>
                <RunSummary run={summary}/>{medals > 0 && <p>{medals} medallas listas para celebrar al volver a QuestBody.</p>}
                <button className="qg-primary" type="button" onClick={exit}>Volver al juego <ArrowRight size={19}/></button></div>}
            {!summary && <>
                <button ref={previousTab} type="button" className="qg-plan-toggle" onClick={() => openPicker()} disabled={disabled || !routine}>
                    <List size={20}/><div><strong>{plan.length ? 'Ejercicio ' + (currentIndex + 1) + ' de ' + plan.length : 'Tu entrenamiento de hoy'}</strong>
                        <small>{complete}/{missions.length} misiones completadas</small></div>
                    <span>Cambiar <ChevronDown size={16}/></span>
                </button>
                {loading && !routine && <p role="status" className="qg-empty">Cargando ejercicios…</p>}
                {routine && !current && <div className="qg-empty"><Dumbbell size={32}/><h2>Sin ejercicios para hoy</h2>
                    <p>Si planeas entrenar, elige un ejercicio de tu biblioteca.</p>
                    <button className="qg-primary" type="button" onClick={() => openPicker(true)} disabled={disabled}><Plus size={19}/> Elegir ejercicio</button></div>}
                {current && <>
                    <div className="qg-exercise">
                        <ExerciseIcon exercise={current.exercise}/>
                        <div><small>{current.source === 'mission' ? 'Misión diaria · ' + itemStatus(current, routine) : 'Ejercicio extra'}</small>
                            <h2>{current.exercise.name}</h2><p>{exerciseGroup(current.exercise)} · {current.exercise.equipment}</p></div>
                    </div>
                    {currentMission && <div className="qg-mission-progress" role="progressbar" aria-label="Progreso de la misión"
                        aria-valuemin={0} aria-valuemax={currentMission.target_minutes ?? currentMission.target_sets}
                        aria-valuenow={Math.min(currentMission.target_minutes ?? currentMission.target_sets, currentMission.target_minutes ? currentMission.minutes_done : currentMission.sets_done)}>
                        <i style={{ width: Math.min(100, currentMission.target_minutes ? 100 * currentMission.minutes_done / currentMission.target_minutes : 100 * currentMission.sets_done / currentMission.target_sets) + '%' }}/>
                    </div>}
                    {historyError && <p className="qg-warning">No pudimos cargar tus series anteriores. <button type="button" onClick={() => code && void loadHistory(code)}>Reintentar</button></p>}
                    <GymFields key={current.key + ':' + saveVersion} history={historyValid ? history : null} unit={unit} strength={current.exercise.category === 'strength'}
                        mission={!!currentMission} available={!!available} position={position} onSave={save} onStart={() => void start()}
                        canLog={!!active} disabled={formDisabled || !historyValid} pending={!!pending} dock={dockAction}/>
                    {currentMission && missionDone(currentMission) && <div className="qg-complete"><CircleCheck size={21}/><strong>Misión completada · +{currentMission.xp_reward} XP</strong>
                        <button disabled={disabled} type="button" onClick={() => void addExercise(current.exercise)}>Agregar serie extra</button></div>}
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
                            {currentIndex + 1 < plan.length ? 'Siguiente ejercicio' : 'Otra actividad'}<ChevronRight size={20}/></button>
                    </div>
                    <details className="qg-technique"><summary>Ver técnica del ejercicio</summary><p>{current.exercise.instructions}</p></details>
                </>}
            </>}
        </div>
        {!summary && <footer className="qg-dock">
            {message && <div className="qg-saved" role="status"><CircleCheck size={17}/>{message}{visibleNotice?.levelUp && <strong> · ¡Nivel {progress?.level}!</strong>}</div>}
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
            {!active && current && !available && <button className="qg-primary" type="button" onClick={() => openPicker(true)} disabled={disabled}>Elegir ejercicio <ArrowRight size={18}/></button>}
        </footer>}
        <dialog className="qg-picker" ref={picker} aria-label="Seleccionar ejercicio" onClose={() => previousTab.current?.focus()} onCancel={event => { if (busy) event.preventDefault(); }}>
            <div className="qg-picker-heading"><div><h2>{showLibrary ? 'Biblioteca' : 'Rutina de hoy'}</h2><small>{showLibrary ? 'Selecciona un ejercicio' : plan.length + ' ejercicios'}</small></div>
                <button type="button" className="qg-icon" aria-label="Cerrar ejercicios" disabled={busy} onClick={() => picker.current?.close()}><X size={21}/></button></div>
            {showLibrary ? routine && <ExercisePicker catalog={routine.catalog} disabled={disabled} onInspect={exercise => void addExercise(exercise)}/> :
                <div className="qg-picker-list">{plan.map(item => <button type="button" key={item.key} data-selected={item.key === current?.key}
                    disabled={disabled} onClick={() => void choose(item)}><ExerciseIcon exercise={item.exercise}/><div><strong>{item.exercise.name}</strong><small>{item.source === 'mission' ? 'Misión · ' : ''}{itemStatus(item, routine)}</small></div>
                    {missionDone(item.mission) ? <CircleCheck size={20}/> : <ChevronRight size={20}/>}</button>)}</div>}
            {error && <p className="qg-warning" role="alert">{error}</p>}
            <button type="button" className="qg-primary" disabled={disabled} onClick={() => { setShowLibrary(v => !v); playGameSound('open'); }}>
                {showLibrary ? <><ArrowLeft size={18}/> Volver a la rutina</> : <><Plus size={18}/> Agregar ejercicio</>}
            </button>
        </dialog>
    </section>;
}
