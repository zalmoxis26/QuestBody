import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Dumbbell } from 'lucide-react';
import { GameError, gameRequest } from './http';
import type { MissionResponse, MissionSummary, TodayResponse } from './types';

export default function TodayMission() {
    const [mission, setMission] = useState<MissionSummary | null>(null);
    const [busy, setBusy] = useState(true);
    const [message, setMessage] = useState('');
    const running = useRef(false);

    const load = useCallback(async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setMessage('');
        try {
            const today = await gameRequest<TodayResponse>('/juego/hoy');
            const result = today.mission ?? (await gameRequest<MissionResponse>('/juego/misiones/hoy', 'POST')).mission;
            setMission(result);
        } catch (error) {
            setMessage(error instanceof GameError && error.status === 503
                ? 'El catálogo inicial aún no está disponible. Revisa la instalación.'
                : 'No pudimos recuperar tu misión. Intenta de nuevo.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }, []);

    useEffect(() => {
        void load();
        const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [load]);

    // Reload at the local deadline supplied by Laravel, including while the page stays open.
    useEffect(() => {
        if (!mission) return;
        const wait = Date.parse(mission.expires_at) - Date.now();
        if (wait <= 0) return;
        const timeout = window.setTimeout(() => void load(), wait + 400);
        return () => window.clearTimeout(timeout);
    }, [mission, load]);

    async function start() {
        if (!mission || running.current) return;
        running.current = true;
        setBusy(true);
        setMessage('');
        try {
            const result = await gameRequest<MissionResponse>(`/juego/misiones/${mission.id}/sesion`, 'POST');
            setMission(result.mission);
        } catch (error) {
            setMessage(error instanceof GameError && error.status === 409
                ? 'La misión venció. Actualiza para ver la nueva misión.'
                : 'No pudimos confirmar la sesión. Actualiza para recuperar el estado.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    return (
        <section className="qb-next">
            <div className="qb-panel-heading"><Dumbbell size={20}/><span>Misión de hoy</span></div>
            {mission ? <>
                <h3>{mission.title}</h3>
                <div className="qb-mission-meta">
                    <span>{mission.target_sets} series</span><span>+{mission.xp_reward} XP</span><span>+{mission.strength_reward} Fuerza</span>
                </div>
                {mission.exercise.image_key === 'pendulum_squat' && <img className="qb-mission-image" src="/game/exercises/pendulum_squat.png" alt={mission.exercise.image_alt} />}
                <p>{mission.exercise.name} · {mission.exercise.muscle_group}</p>
                <progress className="qb-mission-progress" value={mission.sets_done} max={mission.target_sets} aria-label="Series completadas" />
                <p>{mission.sets_done}/{mission.target_sets} series registradas</p>
                <details className="qb-guide"><summary>Ver guía del ejercicio</summary><p>{mission.exercise.instructions}</p></details>
                {mission.status === 'available' && <button className="qb-primary" type="button" disabled={busy} onClick={() => void start()}>Iniciar misión<ArrowRight size={20}/></button>}
                {mission.status === 'in_progress' && <div className="qb-session-status" role="status">Sesión iniciada y guardada. El registro de nuevas series se incorporará en el siguiente bloque.</div>}
                {mission.status === 'completed' && <p>¡Misión completada!</p>}
                {mission.status === 'expired' && <p>Misión vencida.</p>}
            </> : busy ? <p role="status">Cargando tu misión…</p> : null}
            {message && <div className="qb-alert" role="alert">{message} <button type="button" disabled={busy} onClick={() => void load()}>Actualizar</button></div>}
        </section>
    );
}
