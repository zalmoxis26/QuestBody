import { Backpack, CalendarDays, Check, Dumbbell, HeartPulse, Move, LockKeyhole, Medal, RefreshCw, Trash2, Trophy, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playGameSound } from './game-sound';
import { gameRequest, GameError } from './http';
import type { AvatarAppearance, EquipmentResponse, InventoryItem, MissionHistory, PlayerProgress, ProgressResponse, SetCorrection } from './types';

type Props = {
    view: 'today' | 'inventory' | 'progress';
    revision: number;
    onAppearance: (avatar: AvatarAppearance) => void;
    onProgress: (progress: PlayerProgress, delta?: number) => void;
};

const statuses = { available: 'Disponible', in_progress: 'En curso', completed: 'Completada', expired: 'Vencida' };

function localDate(date: string) {
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
}

export default function PlayerCollection({ view, revision, onAppearance, onProgress }: Props) {
    const [data, setData] = useState<ProgressResponse | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const running = useRef(false);
    const refresh = useCallback(async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await gameRequest<ProgressResponse>('/juego/progreso');
            setData(result);
            onAppearance(result.avatar);
            onProgress(result.progress);
        } catch {
            setError('No pudimos cargar tus recompensas. Reintenta.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }, [onAppearance, onProgress]);

    useEffect(() => {
        if (view === 'today') return;
        void refresh();
        const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
        document.addEventListener('visibilitychange', visible);
        return () => document.removeEventListener('visibilitychange', visible);
    }, [view, revision, refresh]);

    async function toggle(item: InventoryItem) {
        if (running.current || !item.owned) return;
        playGameSound('select');
        running.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const result = await gameRequest<EquipmentResponse>('/juego/avatar/munecas', 'PUT', {
                item_code: item.equipped ? null : item.code,
            });
            onAppearance(result.avatar);
            setData((previous) => previous ? {
                ...previous, avatar: result.avatar,
                items: previous.items.map((entry) => ({ ...entry, equipped: entry.code === result.avatar.wrist_item_code && entry.owned })),
            } : previous);
            setNotice(item.equipped ? 'Accesorio retirado.' : 'Accesorio equipado.');
        } catch (err) {
            setError(err instanceof GameError && err.status === 403
                ? 'Aún no has desbloqueado este accesorio.'
                : 'No pudimos confirmar el cambio. Actualiza para comprobar el equipamiento.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    async function removeSet(mission: MissionHistory, setId: number) {
        if (running.current || !mission.session || !window.confirm('¿Eliminar esta serie del historial y ajustar la experiencia?')) return;
        playGameSound('select');
        running.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await gameRequest<SetCorrection>('/juego/sesiones/' + mission.session.id + '/series/' + setId, 'DELETE');
            onProgress(result.progress, result.xp_delta);
            onAppearance(result.avatar);
            const refreshed = await gameRequest<ProgressResponse>('/juego/progreso');
            setData(refreshed);
            onAppearance(refreshed.avatar);
        } catch { setError('No se pudo confirmar la eliminación. Actualiza para comprobar el historial.'); }
        finally { running.current = false; setBusy(false); }
    }

    if (view === 'today') return null;
    return (
        <section className="qb-collection">
            <div className="qb-collection-heading">
                <h3>{view === 'inventory' ? 'Tu inventario' : 'Tu progreso'}</h3>
                <button type="button" className="qb-collection-refresh" aria-label="Actualizar progreso" disabled={busy} onClick={() => void refresh()}><RefreshCw size={18}/></button>
            </div>
            {error && <p className="qb-alert" role="alert">{error}</p>}
            {notice && <p className="qb-equipped-label" role="status">{notice}</p>}
            {busy && !data && <p role="status" className="qb-muted">Cargando…</p>}
            {data && view === 'inventory' && <>
                <p className="qb-collection-caption">{data.items.filter((item) => item.owned).length}/{data.items.length} objetos desbloqueados</p>
                {!data.items.length && <p className="qb-muted">Todavía no hay accesorios disponibles.</p>}
                <div className="qb-collection-list">
                    {data.items.map((item) => (
                        <article className={'qb-loot-card' + (item.owned ? ' qb-loot-owned' : '')} key={item.code}>
                            <div className="qb-loot-art" aria-hidden="true">
                                {item.code === 'violet_wraps' ? <div className="qb-wrap-pair"><i/><i/></div> : <Backpack size={30}/>}
                                {!item.owned && <span className="qb-loot-lock"><LockKeyhole size={14}/></span>}
                            </div>
                            <div className="qb-loot-info"><strong>{item.name}</strong><small>Muñecas · Cosmético</small>
                                {item.equipped ? <span className="qb-loot-equipped"><Check size={13}/> Equipado</span> :
                                    !item.owned ? <span className="qb-collection-caption">Completa tu primera misión de fuerza</span> : <span className="qb-collection-caption">Disponible</span>}
                            </div>
                            <button type="button" className="qb-loot-button" disabled={busy || !item.owned} onClick={() => void toggle(item)}>
                                {!item.owned ? 'Bloqueado' : item.equipped ? 'Retirar' : 'Equipar'}
                            </button>
                        </article>
                    ))}
                </div>
            </>}
            {data && view === 'progress' && <>
                <div className="qb-rpg-stats">
                    <div className="qb-rpg-level"><Zap size={22}/><div><small>{data.progress.rank} · Nivel</small><strong>{data.progress.level}</strong></div>
                        <div className="qb-rpg-meter"><span>{data.progress.level === 50 ? 'Nivel máximo' : data.progress.level_xp + '/' + data.progress.next_level_cost + ' XP'}</span><progress aria-label="Experiencia del nivel" value={data.progress.level_xp} max={data.progress.next_level_cost}/></div>
                    </div>
                    <div className="qb-rpg-stat"><Dumbbell size={18}/><span>Fuerza · {data.progress.extra_sets} series extra</span><strong>{data.progress.strength}</strong></div>
                    <div className="qb-rpg-stat"><HeartPulse size={18}/><span>Resistencia · {data.progress.cardio_minutes} min</span><strong>{data.progress.resistance}</strong></div>
                    <div className="qb-rpg-stat"><Move size={18}/><span>Agilidad · {data.progress.agility_minutes} min</span><strong>{data.progress.agility}</strong></div>
                    <div className="qb-rpg-stat"><Move size={18}/><span>Flexibilidad · {data.progress.mobility_minutes} min</span><strong>{data.progress.flexibility}</strong></div>
                    <div className="qb-rpg-stat"><CalendarDays size={18}/><span>Constancia · días activos</span><strong>{data.progress.consistency}</strong></div>
                    <div className="qb-rpg-stat"><Zap size={18}/><span>XP total</span><strong>{data.progress.total_xp}</strong></div>
                    <div className="qb-rpg-stat"><Trophy size={18}/><span>Misiones completadas</span><strong>{data.completed_missions}</strong></div>
                </div>
                <div className="qb-collection-subheading"><h4>Medallas</h4><span>{data.achievements.filter((a) => a.unlocked).length + data.badges.filter((a) => a.unlocked).length}/{data.achievements.length + data.badges.length}</span></div>
                <div className="qb-medals-scroll" role="region" aria-label="Vitrina de medallas" tabIndex={0}>
                <div className="qb-collection-list">
                    {data.achievements.map((achievement) => <article key={achievement.code} className={'qb-loot-card qb-medal-card' + (achievement.unlocked ? ' qb-medal-unlocked' : '')}>
                        <div className="qb-medal-art" aria-hidden="true"><Medal size={33}/>{!achievement.unlocked && <span className="qb-loot-lock"><LockKeyhole size={14}/></span>}</div>
                        <div className="qb-loot-info"><strong>{achievement.name}</strong><small>Premio: {achievement.item_name}</small>
                            <span className="qb-collection-caption">{achievement.unlocked ? 'Desbloqueada' : 'Completa tu primera misión de fuerza'}</span></div>
                        {achievement.unlocked && <Check size={19} className="qb-loot-equipped"/>}
                    </article>)}
                </div>
                <div className="qb-collection-list">
                    {[...data.badges].sort((a, b) => Number(b.unlocked) - Number(a.unlocked)).map((badge) => <article key={badge.code} className={'qb-loot-card qb-medal-card' + (badge.unlocked ? ' qb-medal-unlocked' : '')}>
                        <div className="qb-medal-art" aria-hidden="true"><Medal size={33}/>{!badge.unlocked && <span className="qb-loot-lock"><LockKeyhole size={14}/></span>}</div>
                        <div className="qb-loot-info"><strong>{badge.name}</strong><small>{badge.criterion}</small><span className="qb-collection-caption">{badge.unlocked ? 'Desbloqueada' : 'Por desbloquear'}</span></div>
                        {badge.unlocked && <Check size={19} className="qb-loot-equipped"/>}
                    </article>)}
                </div>
                </div>
                <div className="qb-collection-subheading"><h4>Historial reciente</h4></div>
                {!data.history.length && <p className="qb-muted">Aún no tienes misiones registradas.</p>}
                <div className="qb-collection-list">
                    {data.history.map((mission) => <details className="qb-history-card" key={mission.id}>
                        <summary><div><strong>{mission.title}</strong><small>{localDate(mission.local_date)} · {statuses[mission.status]}</small></div>
                            <span>{mission.sets_done}/{mission.target_sets} series{mission.xp_earned > 0 ? ` · +${mission.xp_earned} XP` : ''}</span></summary>
                        {!!mission.session?.sets.length ? mission.session.sets.map((set) => <div className="qb-quest-set" key={set.id}><span>Serie {set.position}</span><strong>{set.load} {set.unit} × {set.reps} reps</strong><button type="button" className="qb-delete-log" disabled={busy} aria-label={'Eliminar serie ' + set.position} onClick={() => void removeSet(mission, set.id)}><Trash2 size={16}/></button></div>) : <p className="qb-collection-caption">Sin series guardadas.</p>}
                    </details>)}
                </div>
            </>}
        </section>
    );
}
