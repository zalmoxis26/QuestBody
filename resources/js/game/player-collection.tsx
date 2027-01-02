import type { ReactNode } from 'react';
import { inventoryTabs, type InventoryTab } from './wardrobe';
import AdventurePanel from './adventure';
import Performance from './performance';
import Physique from './physique';
import { useJournal } from './journal';
import { EditEntry, effortLabel } from './set-tools';
import { gearFor, gearStyle } from './gear';
import { CalendarDays, Check, Dumbbell, HeartPulse, Move, LockKeyhole, RefreshCw, Trash2, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import MedalGallery from './medal-gallery';
import { playGameSound } from './game-sound';
import { gameRequest, GameError } from './http';
import type { AvatarAppearance, EquipmentResponse, InventoryItem, MissionHistory, ProgressHandler, ProgressResponse, SetCorrection } from './types';

const pages = ['Medallas', 'Rendimiento', 'Cuerpo', 'Retos'] as const;
export type Page = typeof pages[number];
type Props = {
    inspectMedal: (code: string) => void;
    shop: InventoryTab; setShop: (open: InventoryTab) => void; portrait: ReactNode; alias: string;
    page: Page; setPage: (page: Page) => void;
    view: 'today' | 'inventory' | 'progress';
    revision: number;
    onAppearance: (avatar: AvatarAppearance) => void;
    onProgress: ProgressHandler;
};

const statuses = { available: 'Disponible', in_progress: 'En curso', completed: 'Completada', expired: 'Vencida' };

function localDate(date: string) {
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
}

export default function PlayerCollection({ portrait, alias, inspectMedal, view, page, setPage, shop, setShop, revision, onAppearance, onProgress }: Props) {
    const { report, refresh: refreshPanel } = useJournal();
    const [data, setData] = useState<ProgressResponse | null>(null);
    const [gearFilter, setGearFilter] = useState('Todos');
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
            playGameSound(item.equipped ? 'remove' : 'equip');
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
        if (running.current || !mission.session || !window.confirm('¿Eliminar este registro del historial y ajustar la experiencia?')) return;
        playGameSound('select');
        running.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await gameRequest<SetCorrection>('/juego/sesiones/' + mission.session.id + '/series/' + setId, 'DELETE');
            onProgress(result.progress, result.xp_delta, [], 'remove');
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
            <div className="qb-section-title">
                <div><span className="qb-kicker">{view === 'inventory' ? 'Equipamiento' : 'Personaje'}</span>
                <h2>{view === 'inventory' ? 'Mi inventario' : 'Mi progreso'}</h2></div>
                <button type="button" className="qb-collection-refresh" aria-label="Actualizar progreso" disabled={busy} onClick={() => { void refresh(); void refreshPanel(); }}><RefreshCw size={18}/></button>
            </div>
            {error && <p className="qb-alert" role="alert">{error}</p>}
            {notice && <p className="qb-equipped-label" role="status">{notice}</p>}
            {busy && !data && <p role="status" className="qb-muted">Cargando…</p>}
            {view === 'inventory' && <div className="qr-tabs" role="group" aria-label="Categorías de inventario">
                {inventoryTabs.map(label => <button type="button" key={label} aria-pressed={shop === label} onClick={() => {
                    playGameSound('navigate'); setNotice(''); setShop(label);
                }}>{label}</button>)}
            </div>}
            {view === 'progress' && <div className="qb-training-tabs qh-nav qh-pages">
                {pages.map(label => <button type="button" key={label} aria-pressed={page === label} onClick={() => {
                    playGameSound('navigate'); setPage(label);
                }}>{label}</button>)}
            </div>}
            {view === 'progress' && page === 'Rendimiento' && <Performance/>}
            {view === 'progress' && page === 'Cuerpo' && (report ? <Physique today={report.local_date} rows={report.body}/> : <p className="qb-muted">Cargando medidas…</p>)}
            {view === 'progress' && page === 'Retos' && <AdventurePanel/>}
            {view === 'inventory' && shop !== 'Equipo' && <AdventurePanel shop={shop} portrait={portrait} alias={alias} onProgress={onProgress}/>}
            {data && view === 'inventory' && shop === 'Equipo' && <>
                <p className="qb-collection-caption">{data.items.filter((item) => item.owned).length}/{data.items.length} {data.items.length === 1 ? 'objeto desbloqueado' : 'objetos desbloqueados'}</p>
                {!data.items.length && <p className="qb-muted">Todavía no hay accesorios disponibles.</p>}
                <div className="qb-gear-tabs" role="group" aria-label="Filtrar accesorios">
                    {['Todos', 'Mis objetos', 'Por desbloquear'].map(filter => <button key={filter} type="button"
                        aria-pressed={gearFilter === filter} onClick={() => { playGameSound('tick'); setGearFilter(filter); }}>{filter}</button>)}
                </div>
                <div className="qb-gear-grid">
                    {data.items.filter(item => gearFilter === 'Todos' || item.owned === (gearFilter === 'Mis objetos')).map(item => {
                        const gear = gearFor(item.code);
                        return <article key={item.code} style={gearStyle(gear)} className="qb-gear-card" data-equipped={item.equipped}>
                            <div className="qb-gear-art" aria-hidden="true">
                                <div className="qb-gear-pair"><i data-gear={gear?.kind}/><i data-gear={gear?.kind}/></div>
                                {!item.owned && <LockKeyhole size={14}/>}
                            </div>
                            <strong>{item.name}</strong>
                            <button type="button" disabled={busy || !item.owned} onClick={() => void toggle(item)}
                                aria-label={(item.equipped ? 'Retirar ' : item.owned ? 'Equipar ' : 'Desbloquear ') + item.name}
                                >{item.equipped ? <><Check size={15}/> Retirar</> : item.owned ? 'Equipar' : gear?.level ? 'Nivel ' + gear.level : 'Primera misión de fuerza'}</button>
                        </article>;
                    })}
                </div>
                {gearFilter === 'Mis objetos' && !data.items.some(item => item.owned) && <p>Completa tu primera misión de fuerza para obtener las vendas violetas.</p>}
                {gearFilter === 'Por desbloquear' && data.items.every(item => item.owned) && <p>¡Colección completa!</p>}
            </>}
            {data && view === 'progress' && page === 'Medallas' && <>
                <div className="qb-scoreboard">
                    <div><Trophy size={18}/><strong>{data.completed_missions}</strong><small>{data.completed_missions === 1 ? 'Misión' : 'Misiones'}</small></div>
                    <div><CalendarDays size={18}/><strong>{data.progress.consistency}</strong><small>Constancia · {data.progress.consistency === 1 ? 'día' : 'días'}</small></div>
                    <div><Dumbbell size={18}/><strong>{data.progress.strength_sets}</strong><small>{data.progress.strength_sets === 1 ? 'Serie' : 'Series'}</small></div>
                </div>
                {report && <MedalGallery medals={report.medals} inspect={inspectMedal}/>}
                <div className="qb-collection-subheading"><h4>Atributos</h4><span>{data.progress.rank}</span></div>
                <div className="qb-rpg-stats">
                    <div className="qb-rpg-stat"><Dumbbell size={18}/><span>Fuerza<small>{data.progress.extra_sets} {data.progress.extra_sets === 1 ? 'serie' : 'series'} extra</small></span><strong>{data.progress.strength}</strong></div>
                    <div className="qb-rpg-stat"><HeartPulse size={18}/><span>Resistencia<small>{data.progress.cardio_minutes} min</small></span><strong>{data.progress.resistance}</strong></div>
                    <div className="qb-rpg-stat"><Move size={18}/><span>Agilidad<small>{data.progress.agility_minutes} min</small></span><strong>{data.progress.agility}</strong></div>
                    <div className="qb-rpg-stat"><Move size={18}/><span>Flexibilidad<small>{data.progress.mobility_minutes} min</small></span><strong>{data.progress.flexibility}</strong></div>
                </div>
                <div className="qb-collection-subheading"><h4>Historial reciente</h4></div>
                {!data.history.length && <p className="qb-muted">Aún no tienes misiones registradas.</p>}
                <div className="qb-collection-list">
                    {data.history.map((mission) => <details className="qb-history-card" key={mission.id}>
                        <summary><div><strong>{mission.title}</strong><small>{localDate(mission.local_date)} · {statuses[mission.status]}</small></div>
                            <span>{mission.target_minutes ? mission.minutes_done + '/' + mission.target_minutes + ' min' : mission.sets_done + '/' + mission.target_sets + ' series'}{mission.xp_earned > 0 ? ` · +${mission.xp_earned} XP` : ''}</span></summary>
                        {!!mission.session?.sets.length ? mission.session.sets.map((set) => <div className="qb-quest-set" key={set.id}><span>{mission.target_minutes ? 'Tanda' : 'Serie'} {set.position}</span><strong>{mission.target_minutes ? set.minutes + ' min' : set.load + ' ' + set.unit + ' × ' + set.reps + ' reps'}<small>{effortLabel(set)}</small></strong>
                            <EditEntry entry={set} session={mission.session?.id} name={mission.title + ' · ' + set.position} disabled={busy}
                                saved={result => onProgress(result.progress, result.xp_delta, [], 'edit')}/>
                            <button type="button" className="qb-delete-log"  disabled={busy} aria-label={(mission.target_minutes ? 'Eliminar tanda ' : 'Eliminar serie ') + set.position} onClick={() => void removeSet(mission, set.id)}><Trash2 size={16}/></button></div>) : <p className="qb-collection-caption">Sin registros.</p>}
                    </details>)}
                </div>
            </>}
        </section>
    );
}
