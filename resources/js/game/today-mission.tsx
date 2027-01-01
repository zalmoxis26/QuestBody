import { CheckCircle2, ChevronDown, Dumbbell, Image, Trash2, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { playGameSound } from './game-sound';
import { GameError, gameRequest } from './http';
import type { AvatarAppearance, DailyMissionsResponse, MissionResponse, MissionReward, MissionSummary, PlayerProgress, SetCorrection, SetInput, SetResponse, TodayResponse, Unit } from './types';

type CardProps = {
    mission: MissionSummary;
    open: boolean;
    busy: boolean;
    unit: Unit;
    toggle: () => void;
    save: (mission: MissionSummary, input: SetInput) => Promise<SetResponse>;
    refresh: () => Promise<void>;
    remove: (mission: MissionSummary, setId: number) => Promise<void>;
};

function MissionCard({ mission, open, busy, unit, toggle, save, refresh, remove }: CardProps) {
    const last = mission.session?.sets.at(-1);
    const [weight, setWeight] = useState(last && last.unit === unit ? last.load : '');
    const [reps, setReps] = useState(last ? String(last.reps) : '');
    const [pending, setPending] = useState<SetInput | null>(null);
    const [error, setError] = useState('');
    const [reward, setReward] = useState<MissionReward | null>(null);
    const valid = weight.trim() !== '' && /^\d+(\.\d{1,2})?$/.test(weight)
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
            position: mission.sets_done + 1,
            reps: Number(reps),
            load: weight,
            unit,
        };
        setPending(input);
        setError('');
        try {
            const result = await save(mission, input);
            setPending(null);
            setReward(result.reward);
        } catch (err) {
            if (err instanceof GameError && [404, 409, 422].includes(err.status)) {
                setPending(null);
                setError(err.status === 422 ? 'Revisa el peso y las repeticiones.' : 'El estado de la misión cambió. Verifica las series guardadas.');
                if (err.status !== 422) await refresh();
            } else {
                setError(err instanceof GameError && [401, 419].includes(err.status)
                    ? 'Tu sesión caducó. Recarga e inicia sesión para comprobar tu progreso.'
                    : 'No se confirmó el guardado. Reintenta para comprobar la misma serie sin duplicarla.');
            }
        }
    }

    async function removeRecorded(setId: number) {
        if (busy || pending || !window.confirm('¿Eliminar esta serie y ajustar la experiencia?')) return;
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
        <article className={'qb-daily-card qb-quest-card' + (open ? ' qb-quest-open' : '')}>
            <button type="button" className="qb-quest-toggle" aria-expanded={open}
                aria-controls={`quest-${mission.id}`} onClick={toggle}>
                <div className="qb-quest-icon">{complete ? <CheckCircle2 size={22}/> : <Dumbbell size={22}/>}</div>
                <div className="qb-quest-title">
                    <h3>{mission.title}</h3>
                    <p>{mission.exercise.muscle_group}</p>
                </div>
                <div className="qb-quest-side">
                    <span className="qb-daily-xp">+{mission.xp_reward} XP</span>
                    <small>{complete ? 'Completada' : expired ? 'Vencida' : `${mission.sets_done}/${mission.target_sets} series`}</small>
                </div>
                <ChevronDown className="qb-quest-chevron" size={19}/>
            </button>
            <div className="qb-quest-segments" role="progressbar" aria-label={`Avance de ${mission.title}`}
                aria-valuemin={0} aria-valuemax={mission.target_sets} aria-valuenow={mission.sets_done}>
                {Array.from({ length: mission.target_sets }, (_, i) => <span key={i} className={i < mission.sets_done ? 'qb-quest-segment-done' : ''}/>)}
            </div>
            <div id={`quest-${mission.id}`} hidden={!open} className="qb-quest-body">
                <p className="qb-quest-exercise">{mission.exercise.name} · {mission.exercise.equipment}</p>
                <div className="qb-quest-image"><Image size={23} aria-hidden="true"/><span>Espacio para imagen</span></div>
                <details className="qb-daily-guide">
                    <summary>Ver técnica del ejercicio</summary>
                    <p>{mission.exercise.instructions}</p>
                </details>
                <div className="qb-quest-progress-label"><strong>Series registradas</strong><span>{mission.sets_done}/{mission.target_sets}</span></div>
                <div className="qb-quest-sets">
                    {mission.session?.sets.map((set) => (
                        <div className="qb-quest-set" key={set.id}><CheckCircle2 size={17}/><span>Serie {set.position}</span><strong>{set.load} {set.unit} × {set.reps} reps</strong><button type="button" className="qb-delete-log" aria-label={'Eliminar serie ' + set.position} disabled={busy || !!pending} onClick={() => void removeRecorded(set.id)}><Trash2 size={16}/></button></div>
                    ))}
                </div>
                {complete ? (
                    <div className="qb-quest-success" role="status">
                        <Trophy size={30}/><strong>¡Misión completada!</strong>
                        <span>+{mission.xp_reward} XP · Fuerza +{mission.strength_reward}</span>
                        {reward?.achievement && <span>Medalla: {reward.achievement}</span>}
                        {reward?.item && <span>Objeto desbloqueado: {reward.item}</span>}
                    </div>
                ) : expired ? <p className="qb-muted">La misión venció. Tus series se conservaron.</p> : (
                    <form className="qb-quest-form" onSubmit={submit}>
                        <div className="qb-quest-fields">
                            <label>Peso ({unit})<input type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01" placeholder="0" value={weight} disabled={busy || !!pending} onChange={(e) => setWeight(e.target.value)}/></label>
                            <label>Repeticiones<input type="number" inputMode="numeric" min="1" max="10000" step="1" placeholder="10" value={reps} disabled={busy || !!pending} onChange={(e) => setReps(e.target.value)}/></label>
                        </div>
                        <button className="qb-quest-submit" type="submit" disabled={busy || (!pending && !valid)}>
                            {busy ? 'Guardando…' : pending ? 'Reintentar guardado' : `Registrar serie ${mission.sets_done + 1} · +${Math.floor(mission.xp_reward * (mission.sets_done + 1) / mission.target_sets) - Math.floor(mission.xp_reward * mission.sets_done / mission.target_sets)} XP`}
                        </button>
                    </form>
                )}
                {error && <p className="qb-alert" role="alert">{error}</p>}
                <div className="qb-quest-reward"><span>Recompensa</span><strong>{mission.xp_reward} XP + {mission.strength_reward} Fuerza</strong></div>
            </div>
        </article>
    );
}

export default function TodayMission({ unit, onProgress, onUpdated, onAppearance, revision }: { unit: Unit; onProgress: (progress: PlayerProgress, delta?: number) => void; onUpdated: (reward: MissionReward | null) => void; onAppearance: (avatar: AvatarAppearance) => void; revision: number }) {
    const [missions, setMissions] = useState<MissionSummary[]>([]);
    const [expanded, setExpanded] = useState<number | null>(null);
    const [busy, setBusy] = useState(true);
    const [message, setMessage] = useState('');
    const running = useRef(false);
    const serverOffset = useRef(0);

    const load = useCallback(async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setMessage('');
        try {
            const today = await gameRequest<TodayResponse>('/juego/hoy');
            serverOffset.current = Date.parse(today.server_time) - Date.now();
            const result = today.missions.length < 3
                ? await gameRequest<DailyMissionsResponse>('/juego/misiones/hoy', 'POST')
                : today;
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
    }, [onProgress]);

    useEffect(() => {
        void load();
        const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [load, revision]);

    useEffect(() => {
        const first = missions[0];
        if (!first) return;
        const delta = Date.parse(first.expires_at) - (Date.now() + serverOffset.current);
        const wait = delta > 0 ? delta : 15000;
        const timeout = window.setTimeout(() => { if (!running.current) void load(); }, wait + 1500);
        return () => window.clearTimeout(timeout);
    }, [missions, load, busy]);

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
            onProgress(result.progress, result.xp_delta);
            onUpdated(result.replayed ? null : result.reward);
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
            onProgress(result.progress, result.xp_delta);
            onAppearance(result.avatar);
            onUpdated(null);
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    return (
        <section className="qb-next">
            <div className="qb-panel-heading"><Dumbbell size={20}/><span>Misiones de hoy</span></div>
            {!!missions.length && <p className="qb-quest-day-count">{missions.filter((m) => m.status === 'completed').length}/{missions.length} completadas</p>}
            <div className="qb-daily-list">
                {missions.map((mission) => <MissionCard key={mission.id} mission={mission} open={expanded === mission.id}
                    busy={busy} unit={unit} toggle={() => { playGameSound('select'); setExpanded((id) => id === mission.id ? null : mission.id); }}
                    save={save} refresh={load} remove={remove}/>)}
            </div>
            {!missions.length && busy && <p role="status">Cargando misiones…</p>}
            {message && <div className="qb-alert" role="alert">{message} <button type="button" disabled={busy} onClick={() => void load()}>Actualizar</button></div>}
        </section>
    );
}
