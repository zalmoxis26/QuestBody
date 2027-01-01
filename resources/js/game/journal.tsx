import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Check, Play, Timer, Trophy, X } from 'lucide-react';
import type { Effort, MilestoneBadge, Unit } from './types';
import { gameRequest } from './http';
import { playGameSound } from './game-sound';

export type Day = {
    date: string; sets: number; minutes: number; volume: number; xp: number; missions: number;
    records: number; exercises: string[]; muscles: Record<string, number>;
};
type Run = Day & { id: number; started_at: string; ended_at: string | null; seconds: number };
export type Previous = { name: string; date: string; load: number; reps: number; unit: Unit | null; minutes: number };
export type Metric = 'weight_kg' | 'arm' | 'chest' | 'waist' | 'thigh' | 'calf';
export type Measurement = { id: number; local_date: string; has_photo: number } & Record<Metric, number | string | null>;
export type Quest = {
    code: string; type: 'bonus' | 'weekly' | 'monthly' | 'boss' | 'season'; name: string;
    description: string; current: number; target: number; ends: string; claimed: boolean; reward: number;
};
export type Cosmetic = {
    code: string; name: string; slot: 'frame' | 'title'; rarity: string; price: number;
    level: number; purchased: boolean; available: boolean; equipped: boolean;
};
export type Adventure = {
    quests: Quest[]; items: Cosmetic[]; coins: number; shortfall: number; streak: number;
    chests: number; secrets: MilestoneBadge[];
};
export type Report = {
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
    const [rest, setRest] = useState(90);
    const [until, setUntil] = useState(0);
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
        const remaining = Date.parse(report.expires_at) - Date.parse(report.server_time) + synced - Date.now();
        const task = window.setTimeout(refresh, Math.max(0, remaining) + 1500);
        return () => window.clearTimeout(task);
    }, [report, enabled, refresh, synced]);
    const active = report?.runs.find(run => !run.ended_at);
    const onSet = (kind: Effort['kind']) => {
        if (!active || !rest) return;
        setUntil(kind === 'superset_a' ? 0 : Date.now() + rest * 1000);
    };
    const updateAdventure = (adventure: Adventure) => {
        setReport(current => current && { ...current, adventure });
    };
    return { report, active, refresh, updateAdventure, error, synced, rest, setRest, until, setUntil, onSet };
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
            ['Series', run.sets], ['Minutos extra y de misión', run.minutes], ['Nuevas marcas', run.records],
        ].map(([label, value]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
        <p>{run.exercises.join(' · ') || 'Sin ejercicios registrados durante esta sesión.'}</p>
    </div>;
}

export function WorkoutBar({ visible }: { visible: boolean }) {
    const { report, active, refresh, synced, rest, setRest, until, setUntil } = useJournal();
    const [now, setNow] = useState(Date.now);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [summary, setSummary] = useState<Run | null>(null);
    const [ready, setReady] = useState(false);
    const startId = useRef('');
    const modal = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        if (!active) { setUntil(0); setReady(false); return; }
        const tick = () => setNow(Date.now());
        tick();
        const timer = window.setInterval(tick, 500);
        return () => clearInterval(timer);
    }, [active, setUntil]);
    useEffect(() => {
        if (!until) return;
        setReady(false);
        const timer = window.setTimeout(() => {
            playGameSound('rest');
            setUntil(0);
            setReady(true);
        }, Math.max(0, until - Date.now()));
        return () => window.clearTimeout(timer);
    }, [until, setUntil]);
    useEffect(() => {
        if (summary) modal.current?.showModal();
    }, [summary]);

    async function toggle() {
        if (busy) return;
        setBusy(true);
        setError('');
        playGameSound('select');
        try {
            if (active) {
                await gameRequest('/juego/entrenamientos/' + active.id + '/fin', 'POST');
                setUntil(0);
            } else {
                startId.current ||= crypto.randomUUID();
                await gameRequest('/juego/entrenamientos', 'POST', { request_id: startId.current });
                startId.current = '';
            }
            const result = await refresh();
            if (active) {
                const completed = result?.runs.find(run => run.id === active.id);
                if (completed) setSummary(completed);
            }
            playGameSound(active ? 'mission' : 'add');
        } catch {
            setError('No se confirmó el cambio. Actualiza para comprobar la sesión.');
            await refresh();
        } finally { setBusy(false); }
    }
    if (!report) return null;
    return <>
        {visible && <section className="qh-bar" aria-label="Sesión de entrenamiento">
            <div className="qh-row">
                <span className="qh-ico"><Timer size={20}/></span>
                <div className="qh-main">
                    <strong>{active ? clock(active.seconds + Math.max(0, now - synced) / 1000) : 'Entrenamiento'}</strong>
                    <small>{active ? active.sets + ' series · ' + amount(active.volume) + ' kg · ' + active.minutes + ' min' : 'Cronómetro y descansos'}</small>
                </div>
                <button type="button" className="qh-btn" disabled={busy} onClick={toggle}>
                    {active ? <><Check size={15}/> Finalizar</> : <><Play size={14} fill="currentColor"/> Iniciar</>}
                </button>
            </div>
            {active && <div className="qh-rest">
                <label>Descanso
                    <select aria-label="Descanso entre series" value={rest} onChange={e => { setRest(Number(e.target.value)); setUntil(0); setReady(false); }}>
                        {[0,30,60,90,120,180].map(value => <option key={value} value={value}>{value ? clock(value) : 'Off'}</option>)}
                    </select>
                </label>
                {rest > 0 && <button type="button" onClick={() => { playGameSound('select'); setUntil(Date.now() + rest * 1000); }}>
                    {until ? 'Reiniciar' : ready ? 'Listo · Repetir' : 'Descansar'}
                </button>}
            </div>}
            {error && <p role="alert" className="qb-alert">{error}</p>}
        </section>}
        {active && until > 0 && <div className="qh-countdown">
            <Timer size={17}/> <strong>Descanso {clock(Math.ceil((until - now) / 1000))}</strong>
            <button type="button" onClick={() => setUntil(until + 15000)}>+15 s</button>
            <button type="button" aria-label="Terminar descanso" onClick={() => setUntil(0)}><X size={18}/></button>
        </div>}
        <dialog ref={modal} className="qh-dialog" onClose={() => setSummary(null)} aria-label="Resumen del entrenamiento">
            {summary && <><span className="qb-kicker"><Trophy size={19}/> {dayLabel(summary.date)} · {summary.missions} misiones</span>
                <h2>Entrenamiento terminado</h2><RunSummary run={summary}/>
                <button type="button" className="qb-quest-submit" onClick={() => modal.current?.close()}>Listo</button></>}
        </dialog>
    </>;
}
