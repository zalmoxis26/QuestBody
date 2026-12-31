import { useCallback, useEffect, useRef, useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { GameError, gameRequest } from './http';
import type { DailyMissionsResponse, MissionResponse, MissionSummary, TodayResponse } from './types';

export default function TodayMission() {
    const [missions, setMissions] = useState<MissionSummary[]>([]);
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
            const result = today.missions.length < 3
                ? (await gameRequest<DailyMissionsResponse>('/juego/misiones/hoy', 'POST')).missions
                : today.missions;
            setMissions(result);
        } catch (error) {
            setMessage(error instanceof GameError && error.status === 503
                ? 'Falta cargar el catálogo inicial.'
                : 'No pudimos cargar las misiones. Intenta de nuevo.');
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

    useEffect(() => {
        if (!missions.length) return;
        const wait = Date.parse(missions[0].expires_at) - Date.now();
        if (wait <= 0) return;
        const timeout = window.setTimeout(() => void load(), wait + 400);
        return () => window.clearTimeout(timeout);
    }, [missions, load]);

    async function start(mission: MissionSummary) {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setMessage('');
        try {
            const result = await gameRequest<MissionResponse>(`/juego/misiones/${mission.id}/sesion`, 'POST');
            setMissions((current) => current.map((item) => item.id === result.mission.id ? result.mission : item));
        } catch (error) {
            setMessage(error instanceof GameError && error.status === 409
                ? 'La misión venció. Actualiza para ver las nuevas.'
                : 'No pudimos iniciar la misión. Intenta de nuevo.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    return (
        <section className="qb-next">
            <div className="qb-panel-heading"><Dumbbell size={20}/><span>Misiones de hoy</span></div>
            <div className="qb-daily-list">
                {missions.map((mission) => (
                    <article className="qb-daily-card" key={mission.id}>
                        <div className="qb-daily-header">
                            <div><h3>{mission.title}</h3><p>{mission.exercise.name}</p></div>
                            <span className="qb-daily-xp">+{mission.xp_reward} XP</span>
                        </div>
                        <div className="qb-daily-footer">
                            <span>{mission.sets_done}/{mission.target_sets} series</span>
                            {mission.status === 'available' && <button className="qb-secondary" type="button" disabled={busy} onClick={() => void start(mission)}>Iniciar</button>}
                            {mission.status === 'in_progress' && <span>En curso</span>}
                            {mission.status === 'completed' && <span>Completada</span>}
                            {mission.status === 'expired' && <span>Vencida</span>}
                        </div>
                        {mission.status === 'in_progress' && <p className="qb-daily-note">El registro de series estará disponible en el siguiente bloque.</p>}
                        <details className="qb-daily-guide">
                            <summary>Ver guía</summary>
                            <p>{mission.exercise.instructions}</p>
                            {/* Espacio reservado para una imagen de ejercicio futura. */}
                        </details>
                    </article>
                ))}
            </div>
            {!missions.length && busy && <p role="status">Cargando misiones…</p>}
            {message && <div className="qb-alert" role="alert">{message} <button type="button" disabled={busy} onClick={() => void load()}>Actualizar</button></div>}
        </section>
    );
}
