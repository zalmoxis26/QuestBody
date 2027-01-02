import { EditEntry, EffortFields, effortLabel, PreviousEntry } from './set-tools';
import { useJournal } from './journal';
import type { Effort, ProgressChange } from './types';
import { CalendarDays, CheckCircle2, ChevronDown, Moon, Trash2, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import ReorderList from './reorder-list';
import { EquipmentBadge, ExerciseIcon, exerciseGroup } from './exercise-picker';
import { playGameSound } from './game-sound';
import { GameError, gameRequest } from './http';
import type { AvatarAppearance, MissionResponse, MissionReward, MissionSummary, ProgressHandler, SetCorrection, SetInput, SetResponse, TodayResponse, Unit } from './types';

type CardProps = {
    mission: MissionSummary;
    open: boolean;
    busy: boolean;
    unit: Unit;
    edited: (result: ProgressChange) => void;
    toggle: () => void;
    save: (mission: MissionSummary, input: SetInput) => Promise<SetResponse>;
    refresh: () => Promise<void>;
    remove: (mission: MissionSummary, setId: number) => Promise<void>;
};

function MissionCard({ mission, open, busy, unit, toggle, save, refresh, remove, edited }: CardProps) {
    const { active, selectExercise, controlBusy, refresh: refreshPanel } = useJournal();
    const current = active?.focus_code === mission.exercise.code && active.focus_source === 'mission';
    const [effort, setEffort] = useState<Effort>({});
    const card = useRef<HTMLElement>(null);
    useEffect(() => {
        if (open) card.current?.scrollIntoView({ block: 'start' });
    }, [open]);
    const last = mission.session?.sets.at(-1);
    const timed = mission.target_minutes !== null;
    const target = mission.target_minutes ?? mission.target_sets;
    const done = timed ? mission.minutes_done : mission.sets_done;
    const [minutes, setMinutes] = useState('');
    const [weight, setWeight] = useState(last && last.unit === unit ? last.load ?? '' : '');
    const [reps, setReps] = useState(last?.reps ? String(last.reps) : '');
    const [pending, setPending] = useState<SetInput | null>(null);
    const [error, setError] = useState('');
    const [reward, setReward] = useState<MissionReward | null>(null);
    const valid = timed ? Number.isInteger(Number(minutes)) && Number(minutes) > 0 && Number(minutes) <= 240
        : weight.trim() !== '' && /^\d+(\.\d{1,2})?$/.test(weight)
        && Number(weight) <= 99999999.99 && Number.isInteger(Number(reps))
        && Number(reps) > 0 && Number(reps) <= 10000;
    const complete = mission.status === 'completed';
    const expired = mission.status === 'expired';

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || (!pending && !valid)) return;
        playGameSound('select');
        const input = pending ?? {
            request_id: crypto.randomUUID(),
            position: mission.sets_done + 1, ...effort,
            ...(timed ? { minutes: Number(minutes) } : { reps: Number(reps), load: weight, unit }),
        };
        setPending(input);
        setError('');
        try {
            const result = await save(mission, input);
            setPending(null);
            void refreshPanel();
            setReward(result.reward);
            setMinutes('');
        } catch (err) {
            if (err instanceof GameError && [404, 409, 422].includes(err.status)) {
                setPending(null);
                setError(err.status === 422 ? timed ? 'Revisa los minutos.' : 'Revisa el peso y las repeticiones.' : 'El estado de la misión cambió. Verifica las series guardadas.');
                if (err.status !== 422) await refresh();
            } else {
                setError(err instanceof GameError && [401, 419].includes(err.status)
                    ? 'Tu sesión caducó. Recarga e inicia sesión para comprobar tu progreso.'
                    : 'No se confirmó el guardado. Reintenta para comprobar el registro sin duplicarlo.');
            }
        }
    }

    async function removeRecorded(setId: number) {
        if (busy || pending || !window.confirm('¿Eliminar este registro y ajustar la experiencia?')) return;
        playGameSound('select');
        setError('');
        try {
            await remove(mission, setId);
            setReward(null);
        } catch {
            setError('No pudimos confirmar la eliminación. Actualiza e inténtalo otra vez.');
            await refresh();
        }
    }

    return (
        <article ref={card} data-state={mission.status} data-current-exercise={current || undefined} className={'qb-daily-card qb-quest-card' + (open ? ' qb-quest-open' : '')}>
            <button type="button" className="qb-quest-toggle" aria-expanded={open}
                aria-controls={`quest-${mission.id}`} onClick={toggle}>
                {complete ? <span className="qb-quest-icon"><CheckCircle2 size={22}/></span> : <ExerciseIcon exercise={mission.exercise}/>}
                <div className="qb-quest-title">
                    <h3>{mission.title}</h3>
                    <p>{mission.title !== mission.exercise.name ? mission.exercise.name : exerciseGroup(mission.exercise)}</p><EquipmentBadge exercise={mission.exercise}/>{current && <small className="qh-current-tag">Ejercicio actual</small>}
                </div>
                <div className="qb-quest-side">
                    <span className="qb-daily-xp">+{mission.xp_reward} XP</span>
                    <small>{complete ? 'Completada' : expired ? 'Vencida' : done + '/' + target + (timed ? ' min' : ' series')}</small>
                </div>
                <ChevronDown className="qb-quest-chevron" size={19}/>
            </button>
            <div className="qb-quest-segments" role="progressbar" aria-label={`Avance de ${mission.title}`}
                aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(done, target)}>
                {timed ? <span><i style={{width: Math.min(100, done / target * 100) + '%'}}/></span> : Array.from({ length: mission.target_sets }, (_, i) => <span key={i} className={i < mission.sets_done ? 'qb-quest-segment-done' : ''}/>)}
            </div>
            <div id={`quest-${mission.id}`} hidden={!open} className="qb-quest-body">
                <p className="qb-quest-exercise">{mission.exercise.name} · {mission.exercise.equipment}</p>
                {active && !current && !complete && !expired && <button className="qh-focus-action" type="button" disabled={controlBusy || busy} onClick={() => selectExercise(mission.exercise.code, 'mission')}>Elegir como ejercicio actual</button>}
                <details className="qb-daily-guide">
                    <summary>Ver técnica del ejercicio</summary>
                    <p>{mission.exercise.instructions}</p>
                </details>
                <div className="qb-quest-progress-label"><strong>{timed ? 'Minutos acumulados' : 'Series registradas'}</strong><span>{done}/{target}</span></div>
                <div className="qb-quest-sets">
                    {mission.session?.sets.map((set) => (
                        <div className="qb-quest-set" key={set.id}><CheckCircle2 size={17}/><span>{timed ? 'Tanda' : 'Serie'} {set.position}</span><strong>{timed ? set.minutes + ' min' : set.load + ' ' + set.unit + ' × ' + set.reps + ' reps'}<small>{effortLabel(set)}</small></strong>
                            <EditEntry entry={set} session={mission.session?.id} name={mission.exercise.name + ' · ' + set.position} disabled={busy || !!pending}
                                saved={result => { setReward(null); edited(result); void refresh(); }}/>
                            <button type="button" className="qb-delete-log"  aria-label={(timed ? 'Eliminar tanda ' : 'Eliminar serie ') + set.position} disabled={busy || !!pending} onClick={() => void removeRecorded(set.id)}><Trash2 size={16}/></button></div>
                    ))}
                </div>
                {complete ? (
                    <div className="qb-quest-success" role="status">
                        <Trophy size={30}/><strong>¡Misión completada!</strong>
                        <span>+{mission.xp_reward} XP{!timed && ' · Fuerza +' + mission.strength_reward}</span>
                        {reward?.achievement && <span>Medalla: {reward.achievement}</span>}
                        {reward?.item && <span>Objeto desbloqueado: {reward.item}</span>}
                    </div>
                ) : expired ? <p className="qb-muted">La misión venció. Tus series se conservaron.</p> : (
                    <form className="qb-quest-form" onSubmit={submit}>
                        <PreviousEntry code={mission.exercise.code} unit={unit} disabled={busy || !!pending} onUse={(load, count, mins) => {
                            setWeight(load); setReps(count); setMinutes(mins);
                        }}/>
                        {timed ? <div className="qb-quest-fields qb-minute-fields">
                            <label>Minutos realizados<input inputMode="numeric" type="number" step="1" min="1" max="240" placeholder={String(target - done)} value={minutes} disabled={busy || !!pending} onChange={(event) => setMinutes(event.target.value)}/></label>
                            <div>{[5, 10, 20].map(n => <button type="button" key={n} disabled={busy || !!pending} aria-pressed={minutes === String(n)} onClick={() => { playGameSound('tick'); setMinutes(String(n)); }}>{n}</button>)}</div>
                        </div> : <div className="qb-quest-fields">
                            <label>Peso ({unit})<input type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01" placeholder="0" value={weight} disabled={busy || !!pending} onChange={(e) => setWeight(e.target.value)}/></label>
                            <label>Repeticiones<input type="number" inputMode="numeric" min="1" max="10000" step="1" placeholder="10" value={reps} disabled={busy || !!pending} onChange={(e) => setReps(e.target.value)}/></label>
                        </div>}
                        <EffortFields mission timed={timed} value={effort} change={setEffort} disabled={busy || !!pending}/>
                        <button className="qb-quest-submit" type="submit" disabled={busy || (!pending && !valid)}>
                            {busy ? 'Guardando…' : pending ? 'Reintentar guardado' : timed ? 'Registrar minutos' : `Registrar serie ${mission.sets_done + 1}`}
                        </button>
                    </form>
                )}
                {error && <p className="qb-alert" role="alert">{error}</p>}
                <div className="qb-quest-reward"><span>Recompensa</span><strong>{mission.xp_reward} XP{!timed && ' + ' + mission.strength_reward + ' Fuerza'}</strong></div>
            </div>
        </article>
    );
}

export default function TodayMission({ unit, onProgress, onCodes, onPlan, onAppearance, revision }: { unit: Unit; onProgress: ProgressHandler; onCodes: (codes: string[]) => void; onPlan: () => void; onAppearance: (avatar: AvatarAppearance) => void; revision: number }) {
    const { selectExercise, locate } = useJournal();
    const [missions, setMissions] = useState<MissionSummary[]>([]);
    const [expanded, setExpanded] = useState<number | null>(null);
    const [busy, setBusy] = useState(true);
    const [message, setMessage] = useState('');
    const running = useRef(false);
    const [date, setDate] = useState('');
    const [renewAt, setRenewAt] = useState(0);
    const queued = useRef(false);

    const load = useCallback(async () => {
        if (running.current) { queued.current = true; return; }
        queued.current = false;
        running.current = true;
        setBusy(true);
        setMessage('');
        try {
            const result = await gameRequest<TodayResponse>('/juego/misiones/hoy', 'POST');
            setDate(result.local_date);
            setRenewAt(Date.now() + Date.parse(result.expires_at) - Date.parse(result.server_time));
            onCodes(result.missions.map((m) => m.exercise.code));
            setMissions(result.missions);
            onProgress(result.progress);
            setExpanded((current) => result.missions.some((m) => m.id === current) ? current : null);
        } catch (error) {
            setMessage(error instanceof GameError && error.status === 503
                ? 'Falta cargar el catálogo inicial.'
                : 'No pudimos cargar las misiones. Intenta de nuevo.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }, [onProgress, onCodes]);

    useEffect(() => {
        void load();
        const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [load, revision]);

    useEffect(() => {
        if (busy) return;
        if (queued.current) { void load(); return; }
        if (!renewAt || message) return;
        const timeout = window.setTimeout(() => void load(), Math.max(0, renewAt - Date.now()) + 1500);
        return () => window.clearTimeout(timeout);
    }, [renewAt, load, busy, message]);

    const handledLocate = useRef(0);
    useEffect(() => {
        if (!locate || locate.source !== 'mission' || handledLocate.current === locate.token || !missions.length) return;
        const target = missions.find(mission => mission.exercise.code === locate.code);
        if (!target) return;
        handledLocate.current = locate.token;
        setExpanded(target.id);
        requestAnimationFrame(() => document.getElementById('quest-' + target.id)?.closest('article')?.scrollIntoView({ block: 'start' }));
    }, [locate, missions]);

    async function reorder(keys: string[]) {
        if (running.current) return;
        running.current = true;
        setBusy(true); setMessage('');
        const previous = missions;
        const next = keys.map(key => previous.find(mission => String(mission.id) === key)!);
        setMissions(next);
        try {
            await gameRequest('/juego/misiones/hoy/orden', 'PUT', { local_date: date, ids: keys.map(Number) });
            playGameSound('save');
        } catch {
            setMissions(previous);
            setMessage('No se confirmó el orden de las misiones. Actualiza para comprobarlo.');
        } finally { running.current = false; setBusy(false); }
    }

    async function save(mission: MissionSummary, input: SetInput): Promise<SetResponse> {
        if (running.current) throw new Error('Operación en curso');
        running.current = true;
        setBusy(true);
        setMessage('');
        try {
            const session = mission.session ?? (await gameRequest<MissionResponse>(`/juego/misiones/${mission.id}/sesion`, 'POST')).mission.session;
            if (!session) throw new GameError(409, 'No hay una sesión disponible.');
            const result = await gameRequest<SetResponse>(`/juego/sesiones/${session.id}/series`, 'POST', input);
            setMissions((current) => current.map((item) => item.id === result.mission.id ? result.mission : item));
            onProgress(result.progress, result.xp_delta, result.unlocks, result.replayed ? undefined : result.reward ? 'mission' : 'set');
            return result;
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    async function remove(mission: MissionSummary, setId: number) {
        if (running.current || !mission.session) return;
        running.current = true;
        setBusy(true);
        try {
            const result = await gameRequest<SetCorrection>('/juego/sesiones/' + mission.session.id + '/series/' + setId, 'DELETE');
            setMissions((current) => current.map((item) => item.id === result.mission.id ? result.mission : item));
            onProgress(result.progress, result.xp_delta, [], 'remove');
            onAppearance(result.avatar);
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    const complete = missions.filter(m => m.status === 'completed');
    const groups = Array.from(new Set(missions.map(m => exerciseGroup(m.exercise))));
    const dateLabel = date ? new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z')) : '';
    return (
        <section className="qb-next">
            <div className="qb-section-title">
                <div><span className="qb-kicker">{dateLabel || 'Hoy'}</span><h2>Misiones de hoy</h2></div>
                <button type="button" className="qb-calendar-link" onClick={onPlan}><CalendarDays size={17}/> Mi semana</button>
            </div>
            {!!missions.length && <div className="qb-day-summary">
                <div className="qb-day-ring">
                    <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27"/><circle cx="32" cy="32" r="27" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - complete.length / missions.length * 100}/></svg>
                    <strong>{complete.length}/{missions.length}</strong>
                </div>
                <div><strong>{complete.length === missions.length ? '¡Plan completado!' : groups.join(' · ')}</strong>
                <p>{complete.reduce((total,m) => total + m.xp_reward,0)} de {missions.reduce((total,m) => total + m.xp_reward,0)} XP de misiones</p></div>
                <Trophy size={38} aria-hidden="true"/>
            </div>}
            {date && !missions.length && !message && !busy && <div className="qb-training-rest"><Moon size={25}/><div><strong>Hoy toca descanso</strong><small>Tu progreso se conserva. Si entrenas, puedes registrar ejercicios extra.</small></div></div>}
            {missions.length > 1 && <p className="qh-sort-hint">Arrastra el asa para cambiar el orden de hoy.</p>}
            <ReorderList className="qb-daily-list" entries={missions.map(mission => ({ key: String(mission.id), label: mission.exercise.name }))}
                disabled={busy} change={keys => void reorder(keys)} render={key => {
                    const mission = missions.find(item => String(item.id) === key)!;
                    return <MissionCard mission={mission} open={expanded === mission.id} busy={busy} unit={unit} toggle={() => {
                        playGameSound(expanded === mission.id ? 'close' : 'open');
                        if (expanded !== mission.id) selectExercise(mission.exercise.code, 'mission');
                        setExpanded(id => id === mission.id ? null : mission.id);
                    }} save={save} refresh={load} remove={remove} edited={result => onProgress(result.progress, result.xp_delta, [], 'edit')}/>;
                }}/>
            {!missions.length && busy && <p role="status">Cargando misiones…</p>}
            {message && <div className="qb-alert" role="alert">{message} <button type="button" disabled={busy} onClick={() => void load()}>Actualizar</button></div>}
        </section>
    );
}
