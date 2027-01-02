import { AlarmClock, Bell, BellOff, CheckCheck, ChevronDown, ChevronRight, ChevronsUp, CircleCheck, Dumbbell, Gem, Gift, Medal, Moon, Sun, Sunrise, Trophy, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { gameRequest } from './http';
import { playGameSound } from './game-sound';
import type { Report } from './journal';
import type { Celebrate } from './progress-hud';

const icons = { plan: Dumbbell, quest: Trophy, level: ChevronsUp, mission: CircleCheck, medal: Medal, frame: Gem, welcome: Gift };
const slots = {
    open: ['Al entrar', Bell], morning: ['7 a. m.', Sunrise], afternoon: ['5 p. m.', Sun], night: ['8 p. m.', Moon], off: ['Desactivar', BellOff],
} as const;
type Slot = keyof typeof slots;
export type Notice = {
    id: string; kind: keyof typeof icons; title: string; body: string; read: boolean;
    target: 'today' | 'quests' | 'performance' | 'medals' | 'gifts'; exercise: string | null;
};
export type Inbox = { slot: Slot; next_at: string | null; items: Notice[] };
type Props = {
    report: Report | null; refresh: () => Promise<Report | null>; navigate: (item: Notice) => void;
    celebrate: Celebrate; alias: string; timezone: string;
};

export default function NotificationBell({ report, refresh, navigate, celebrate, alias, timezone }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const requested = useRef(false);
    const previousPlan = useRef<string | null | undefined>(undefined);
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [settings, setSettings] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [error, setError] = useState('');
    const inbox = report?.inbox;
    const items = inbox?.items ?? [];
    const unread = items.filter(n => !n.read);
    const visible = unreadOnly ? unread : [...unread, ...items.filter(n => n.read)];
    const plan = items.find(n => n.kind === 'plan');

    const welcome = useCallback(async () => {
        setFailed(false);
        try {
            const result = await gameRequest<{ granted: boolean; coins: number }>('/juego/avisos/bienvenida', 'POST');
            if (result.granted) celebrate('welcome', '¡Bienvenido, ' + alias + '!', '+' + result.coins + ' monedas y el título Pionero');
            await refresh();
        } catch { setFailed(true); }
    }, [alias, celebrate, refresh]);

    useEffect(() => {
        if (report?.adventure.welcomed === false && !requested.current) {
            requested.current = true;
            void welcome();
        }
    }, [report, welcome]);
    useEffect(() => {
        if (!inbox) return;
        if (previousPlan.current !== undefined && plan && !plan.read && previousPlan.current !== plan.id && !document.hidden && !dialog.current?.open) {
            celebrate('bell', plan.title, plan.body);
        }
        previousPlan.current = plan?.id ?? null;
    }, [inbox, plan, celebrate]);

    async function save(input: { read: string[] } | { slot: Slot }, item?: Notice) {
        if (busy) return;
        setBusy(true); setError('');
        try {
            await gameRequest('/juego/avisos', 'PUT', input);
            if (!await refresh()) throw Error();
            if (item) {
                if (dialog.current?.open) visit(item);
            } else {
                playGameSound('slot' in input ? 'save' : 'read');
                if ('slot' in input) setSettings(false);
            }
        } catch { setError('No se pudo confirmar el cambio. Inténtalo de nuevo.'); }
        finally { setBusy(false); }
    }
    function visit(item: Notice) {
        dialog.current?.close();
        navigate(item);
    }
    function open() {
        playGameSound('bell');
        setSettings(false); setUnreadOnly(false); setError('');
        dialog.current?.showModal();
        void refresh();
    }

    return <>
        <button type="button" className="qn-bell" aria-haspopup="dialog" aria-label={'Notificaciones, ' + unread.length + ' sin leer'} onClick={open}>
            <Bell key={unread.length} size={21} aria-hidden="true"/>
            {!!unread.length && <b key={'count' + unread.length} aria-hidden="true">{unread.length}</b>}
        </button>
        <dialog ref={dialog} className="qn-tray" aria-labelledby="qn-title">
            <div className="qn-heading">
                <span className="qn-symbol"><Bell size={21}/></span>
                <div><h2 id="qn-title">Notificaciones</h2><small>{unread.length ? unread.length + ' sin leer' : 'Todo al día'}</small></div>
                <button type="button" aria-label="Cerrar notificaciones" onClick={() => { playGameSound('close'); dialog.current?.close(); }}><X size={20}/></button>
            </div>
            {inbox && <>
                <div className="qn-reminder">
                    <button type="button" aria-expanded={settings} onClick={() => { playGameSound('filter'); setSettings(!settings); }}>
                        <AlarmClock size={17}/> Recordatorio <b>{inbox.slot === 'off' ? 'Desactivado' : slots[inbox.slot][0]}</b><ChevronDown size={16}/>
                    </button>
                    {settings && <div className="qn-settings">
                        <p>Te avisamos dentro de QuestBody si te quedan misiones. Horario de {timezone.replaceAll('_', ' ')}.</p>
                        <div role="group" aria-label="Horario del recordatorio">{(Object.keys(slots) as Slot[]).map(slot => {
                            const [label, Icon] = slots[slot];
                            return <button key={slot} type="button" aria-pressed={inbox.slot === slot} disabled={busy}
                                onClick={() => void save({ slot })}><Icon size={16}/>{label}</button>;
                        })}</div>
                    </div>}
                </div>
                <div className="qn-controls">
                    {['Todas', 'Sin leer'].map((label, index) => <button key={label} type="button" aria-pressed={unreadOnly === !!index}
                        onClick={() => { playGameSound('filter'); setUnreadOnly(!!index); }}>{label}</button>)}
                    <button type="button" disabled={busy || !unread.length} onClick={() => void save({ read: unread.map(n => n.id) })}>
                        <CheckCheck size={17}/> Marcar todas
                    </button>
                </div>
            </>}
            {failed && !report?.adventure.welcomed && <button type="button" className="qn-retry" onClick={() => void welcome()}>Reintentar regalo de bienvenida</button>}
            {(error || !inbox) && <button type="button" role="alert" className="qn-retry" onClick={() => { setError(''); void refresh(); }}>{error || 'Actualizar notificaciones'}</button>}
            <div className="qn-list" aria-busy={busy}>
                {visible.map(item => {
                    const Icon = icons[item.kind];
                    return <button type="button" key={item.id} data-kind={item.kind} data-read={item.read} disabled={busy}
                        onClick={() => item.read ? visit(item) : void save({ read: [item.id] }, item)}>
                        <span className="qn-symbol"><Icon size={21}/></span>
                        <span><strong>{!item.read && <i aria-label="Sin leer"/>}{item.title}</strong><small>{item.body}</small></span>
                        <ChevronRight size={17}/>
                    </button>;
                })}
                {inbox && !visible.length && <div className="qn-empty" role="status"><CircleCheck size={32}/><strong>¡Estás al día!</strong><small>Aquí verás tus próximos logros y avisos.</small></div>}
            </div>
        </dialog>
    </>;
}
