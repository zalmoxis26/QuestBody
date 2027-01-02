import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, Dumbbell, Play, Timer, Trophy } from 'lucide-react';
import type { Inbox } from './notification-bell';
import type { EvolvingMedal, MilestoneBadge, Unit } from './types';
import { gameRequest } from './http';
import { playGameSound } from './game-sound';

export type Day = {
    date: string; sets: number; minutes: number; volume: number; xp: number; missions: number;
    records: number; exercises: string[]; muscles: Record<string, number>;
};
export type Run = Day & { id: number; started_at: string; ended_at: string | null; seconds: number;
    focus_code: string | null; focus_name: string | null; focus_source: 'mission' | 'extra' | 'routine' | null;
    rest_target: number; rest_seconds: number; rest_until: string | null;
};
export type Control = { action: 'focus'; code: string; source: 'mission' | 'extra' | 'routine' }
    | { action: 'target'; seconds: number } | { action: 'rest' | 'stop' | 'extend' };
type Locate = { code: string; source: 'mission' | 'extra' | 'routine'; token: number };
export type Previous = { name: string; date: string; load: number; reps: number; unit: Unit | null; minutes: number };
export type Metric = 'weight_kg' | 'arm' | 'chest' | 'waist' | 'thigh' | 'calf';
export type Measurement = { id: number; local_date: string; has_photo: number } & Record<Metric, number | string | null>;
export type Quest = {
    code: string; type: 'bonus' | 'weekly' | 'monthly' | 'boss' | 'season'; name: string;
    description: string; current: number; target: number; ends: string; claimed: boolean; reward: number;
};
export type Cosmetic = {
    code: string; name: string; slot: 'frame' | 'title'; rarity: string; price: number;
    requiredXp: number | null; requirement: string | null; level: number; purchased: boolean; available: boolean; equipped: boolean; purchaseXp: number;
};
export type RankRow = {
    code: string; name: string; label: string; rarity: string; level: number; grade: number;
    frame: string; reward: string; goals: number[];
};
export type Adventure = {
    path: { rows: RankRow[]; current: number; label: string; xp: number; next: string | null; target: number | null };
    quests: Quest[]; items: Cosmetic[]; coins: number; shortfall: number; streak: number;
    welcomed: boolean; level: number; rank: string;
    chests: number; secrets: MilestoneBadge[];
};
export type Report = {
    inbox: Inbox; medals: EvolvingMedal[];
    local_date: string; server_time: string; expires_at: string; runs: Run[]; days: Day[];
    previous: Record<string, Previous>; records: (Previous & { code: string; rm: number | null })[];
    milestones: (Previous & { code: string; first: boolean })[]; body: Measurement[]; adventure: Adventure;
};

export function dayLabel(date: string, year = false) {
    return new Intl.DateTimeFormat('es-MX', { day:'numeric', month:'short', year: year ? 'numeric' : undefined, timeZone:'UTC' })
        .format(new Date(date + 'T12:00:00Z'));
}
export function amount(value: number) {
    return value.toLocaleString('es-MX', { maximumFractionDigits: 2 });
}
export function describe(entry: Previous) {
    return entry.unit ? amount(entry.load) + ' ' + entry.unit + ' × ' + entry.reps : entry.minutes + ' min';
}
export function clock(seconds: number) {
    const n = Math.max(0, Math.floor(seconds));
    return [ ...(n >= 3600 ? [Math.floor(n / 3600)] : []), Math.floor(n / 60) % 60, n % 60 ]
        .map(part => String(part).padStart(2, '0')).join(':');
}

export function useJournalState(enabled: boolean, revision: number) {
    const [report, setReport] = useState<Report | null>(null);
    const [error, setError] = useState(false);
    const [synced, setSynced] = useState(0);
    const [controlBusy, setControlBusy] = useState(false);
    const [controlError, setControlError] = useState('');
    const [locate, setLocate] = useState<Locate | null>(null);
    const controlling = useRef(false);
    const soundedRest = useRef<string | null>(null);
    const locateToken = useRef(0);
    const request = useRef(0);
    const refresh = useCallback(async () => {
        const id = ++request.current;
        try {
            const result = await gameRequest<Report>('/juego/panel');
            if (id === request.current) {
                setReport(result);
                setSynced(Date.now());
                setError(false);
            }
            return result;
        } catch {
            if (id === request.current) setError(true);
            return null;
        }
    }, []);
    useEffect(() => {
        if (!enabled) return;
        const visible = () => { if (!document.hidden) void refresh(); };
        void refresh();
        document.addEventListener('visibilitychange', visible);
        return () => { ++request.current; document.removeEventListener('visibilitychange', visible); };
    }, [enabled, revision, refresh]);
    useEffect(() => {
        if (!enabled || !report?.expires_at) return;
        const due = Math.min(Date.parse(report.expires_at), report.inbox.next_at ? Date.parse(report.inbox.next_at) : Infinity);
        const remaining = due - Date.parse(report.server_time) + synced - Date.now();
        const task = window.setTimeout(refresh, Math.max(0, remaining) + 1500);
        return () => window.clearTimeout(task);
    }, [report, enabled, refresh, synced]);
    const active = report?.runs.find(run => !run.ended_at);
    async function control(input: Control) {
        if (!active || controlling.current) return false;
        controlling.current = true;
        setControlBusy(true); setControlError('');
        try {
            await gameRequest('/juego/entrenamientos/' + active.id + '/control', 'PUT', input);
            return !!await refresh();
        } catch {
            setControlError('No se confirmó el cambio del entrenamiento. Actualiza y vuelve a intentar.');
            await refresh();
            return false;
        } finally { controlling.current = false; setControlBusy(false); }
    }
    function selectExercise(code: string, source: 'mission' | 'extra' | 'routine') {
        if (active && (active.focus_code !== code || active.focus_source !== source)) void control({ action: 'focus', code, source });
    }
    function goToMission(code: string) {
        setLocate({ code, source: 'mission', token: ++locateToken.current });
    }
    function locateExercise() {
        if (active?.focus_code && active.focus_source) setLocate({ code: active.focus_code, source: active.focus_source, token: ++locateToken.current });
    }
    // Use the server clock so reloading or changing devices preserves the remaining time.
    const until = active?.rest_until && report
        ? Date.parse(active.rest_until) - Date.parse(report.server_time) + synced : 0;
    // One cue for both the standard view and the focused gym, even when changing views.
    const restKey = active?.rest_until ?? null;
    useEffect(() => {
        if (!enabled || !until || !restKey || soundedRest.current === restKey) return;
        const timer = window.setTimeout(() => {
            soundedRest.current = restKey;
            playGameSound('rest');
        }, Math.max(0, until - Date.now()));
        return () => window.clearTimeout(timer);
    }, [enabled, until, restKey]);
    const updateAdventure = (adventure: Adventure) => {
        setReport(current => current && { ...current, adventure });
    };
    return { report, active, refresh, updateAdventure, error, synced, until, control, controlBusy, controlError, selectExercise, locate, locateExercise, goToMission };
}
export const Journal = createContext<ReturnType<typeof useJournalState> | null>(null);
export function useJournal() {
    const journal = useContext(Journal);
    if (!journal) throw Error('Falta el panel de entrenamiento.');
    return journal;
}

export function RunSummary({ run }: { run: Run }) {
    return <div className="qb-run-summary">
        <div className="qh-stats">{[
            ['Duración', clock(run.seconds)], ['Volumen', amount(run.volume) + ' kg'], ['Experiencia', '+' + run.xp + ' XP'],
            ['Series', run.sets], ['Descansos', clock(run.rest_seconds)], ['Nuevas marcas', run.records],
            ['Actividad por tiempo', run.minutes + ' min'],
        ].map(([label, value]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
        <p>{run.exercises.join(' · ') || 'Sin ejercicios registrados durante esta sesión.'}</p>
    </div>;
}

export function WorkoutBar({ visible, onLocate, onGym }: { visible: boolean; onLocate: () => void; onGym: () => void }) {
    const { report, active, refresh, synced, until, control, controlBusy, controlError, locateExercise } = useJournal();
    const [now, setNow] = useState(Date.now);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [summary, setSummary] = useState<Run | null>(null);
    const modal = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        if (!active) return;
        const tick = () => setNow(Date.now());
        tick();
        const timer = window.setInterval(tick, 500);
        return () => clearInterval(timer);
    }, [active]);
    useEffect(() => {
        if (summary) modal.current?.showModal();
    }, [summary]);

    async function toggle() {
        if (busy) return;
        setBusy(true);
        setError('');
        playGameSound('select');
        try {
            if (!active) return;
            await gameRequest('/juego/entrenamientos/' + active.id + '/fin', 'POST');
            const result = await refresh();
            const completed = result?.runs.find(run => run.id === active.id);
            if (completed) setSummary(completed);
            playGameSound('finish');
        } catch {
            setError('No se confirmó el cambio. Actualiza para comprobar la sesión.');
            await refresh();
        } finally { setBusy(false); }
    }
    if (!report) return null;
    const remaining = until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
    const resting = remaining > 0;
    const restTotal = active ? active.rest_seconds + (until ? Math.max(0, Math.floor((Math.min(now, until) - synced) / 1000)) : 0) : 0;
    const openCurrent = () => { playGameSound('select'); if (active?.focus_source === 'routine') return onGym(); onLocate(); locateExercise(); };
    function act(input: Control) {
        playGameSound(input.action === 'rest' ? 'pause' : input.action === 'stop' ? 'resume' : input.action === 'extend' ? 'extend' : 'tick');
        void control(input);
    }
    return <>
        {visible && <section className="qh-bar" aria-label="Sesión de entrenamiento">
            <div className="qh-row">
                <span className="qh-ico"><Timer size={20}/></span>
                <div className="qh-main">
                    <strong>{active ? clock(active.seconds + Math.max(0, now - synced) / 1000) : 'Modo gimnasio'}</strong>
                    <small>{active ? active.sets + ' series · ' + amount(active.volume) + ' kg · ' + active.minutes + ' min' : 'Series, historial y descansos'}</small>
                </div>
                <button type="button" className="qh-btn" disabled={busy || controlBusy} aria-label={active ? 'Continuar en modo gimnasio' : 'Abrir modo gimnasio'} onClick={onGym}>
                    <Play size={14} fill="currentColor"/> {active ? 'Continuar' : 'Abrir'}
                </button>
            </div>
            {active && <div className="qh-session-controls">
                <div className="qh-current-exercise">
                    <Dumbbell size={20}/><div><small>{resting ? 'En descanso' : 'Ejercicio actual'}</small>
                        <strong>{active.focus_name ?? 'Elige un ejercicio de hoy'}</strong>
                        <small>{active.focus_name ? (active.focus_source === 'routine' ? 'Rutina' : active.focus_source === 'mission' ? 'Misión diaria' : 'Ejercicio extra') : 'Abre un ejercicio para seleccionarlo.'}</small>
                    </div>{active.focus_name && <button type="button" onClick={openCurrent}>Ver <ArrowDown size={15}/></button>}
                </div>
                <div className="qh-rest-title"><span><Timer size={16}/> Descanso automático</span><b>{active.rest_target ? clock(active.rest_target) : 'Desactivado'}</b></div>
                <div className="qh-rest-presets" role="group" aria-label="Duración del descanso">{[0,30,60,90,120,180].map(value =>
                    <button key={value} type="button" disabled={controlBusy || busy} aria-pressed={active.rest_target === value}
                        onClick={() => act({ action: 'target', seconds: value })}>{value ? clock(value) : 'Off'}</button>)}</div>
                <div className="qh-rest-actions">
                    <div><small>{resting ? 'Tiempo restante' : 'Descanso total'}</small><strong>{clock(resting ? remaining : restTotal)}</strong></div>
                    {resting ? <><button type="button" disabled={controlBusy || busy} onClick={() => act({ action: 'extend' })}>+15 s</button>
                        <button type="button" className="qh-btn" disabled={controlBusy || busy} onClick={() => act({ action: 'stop' })}>Continuar</button></>
                        : <button type="button" className="qh-btn" disabled={controlBusy || busy} onClick={() => act({ action: 'rest' })}><Timer size={17}/> Descansar</button>}
                </div>
                <button type="button" className="qh-btn" disabled={busy || controlBusy} onClick={toggle}><Check size={15}/> Finalizar sesión</button>
            </div>}
            {(error || controlError) && <p role="alert" className="qb-alert">{error || controlError}</p>}
        </section>}
        {active && (resting || (visible && active.focus_name)) && <div className="qh-countdown" data-resting={resting}>
            <button type="button" className="qh-dock-exercise" disabled={!active.focus_name} onClick={openCurrent}>
                {resting ? <Timer size={19}/> : <Dumbbell size={19}/>}
                <span><small>{resting ? 'Descanso · ' + clock(remaining) : 'Ejercicio actual'}</small><strong>{active.focus_name ?? 'Sesión'}</strong></span>
            </button>
            {resting ? <><button type="button" disabled={controlBusy || busy} onClick={() => act({ action: 'extend' })}>+15 s</button>
                <button type="button" disabled={controlBusy || busy} aria-label="Terminar descanso" onClick={() => act({ action: 'stop' })}>Continuar</button></>
                : <button type="button" disabled={controlBusy || busy} onClick={() => act({ action: 'rest' })}>Descansar</button>}
        </div>}
        {!visible && controlError && <p role="alert" className="qb-alert">{controlError}</p>}
        <dialog ref={modal} className="qh-dialog" onClose={() => setSummary(null)} aria-label="Resumen del entrenamiento">
            {summary && <><span className="qb-kicker"><Trophy size={19}/> {dayLabel(summary.date)} · {summary.missions} misiones</span>
                <h2>Entrenamiento terminado</h2><RunSummary run={summary}/>
                <button type="button" className="qb-quest-submit" onClick={() => modal.current?.close()}>Listo</button></>}
        </dialog>
    </>;
}
