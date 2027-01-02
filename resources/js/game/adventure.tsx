import { BadgeCheck, Check, Coins, Crown, Flame, Gift, Gem, LockKeyhole, Sparkles, Swords, Trophy, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { dayLabel, useJournal, type Adventure, type Cosmetic, type Quest } from './journal';
import { GameError, gameRequest } from './http';
import { playGameSound } from './game-sound';

const labels = { bonus: 'Especial del día', weekly: 'Semanal', monthly: 'Mensual', season: 'Temporada', boss: 'Jefe semanal' };
const symbols = { bonus: Sparkles, weekly: Flame, monthly: Trophy, season: Gem, boss: Swords };
const tints: Record<string, string> = { aurora: '#70edf9', mint: '#6df0bb', nova: '#b998ff', ember: '#ff835f', sun: '#ffcf63' };
type Action = 'buy' | 'claim' | 'equip' | 'unequip';
type Submit = (action: Action, code: string, name: string) => void;

function Guardian() {
    return <svg viewBox="0 0 148 138" className="qh-guardian" aria-hidden="true">
        <defs>
            <linearGradient id="qh-steel" x1=".15" y1=".2" x2=".8" y2=".9">
                <stop stopColor="#f6dfc0"/><stop offset=".4" stopColor="#c9a0e5"/><stop offset="1" stopColor="#62438d"/>
            </linearGradient>
            <linearGradient id="qh-gold" x2=".2" y2="1"><stop stopColor="#fff7bd"/><stop offset="1" stopColor="#e87547"/></linearGradient>
        </defs>
        <circle cx="74" cy="70" r="57" fill="#ff9950" opacity=".12"/>
        <circle cx="74" cy="70" r="54" fill="none" stroke="#ffbb62" strokeDasharray="1 5" strokeWidth="3"/>
        {[-1,1].map(sign => <g key={sign} transform={'translate(74 0) scale(' + sign + ' 1)'} stroke="#26193d" strokeWidth="2" strokeLinejoin="round">
            <path d="M0 72L40 81L59 113L28 127H0Z" fill="#594079"/>
            <path d="M21 91L50 78L69 97L61 113L36 110Z" fill="url(#qh-steel)"/>
            <path d="M35 100L58 103L69 97L61 113L36 110Z" fill="#594079"/>
            <path d="M0 25Q36 29 36 62L28 95L0 112Z" fill="#211834"/>
            <path d="M0 25Q37 25 37 66L9 60L0 72Z" fill="url(#qh-steel)"/>
            <path d="M25 49L47 37L55 9L60 35L50 56L32 70Z" fill="url(#qh-gold)"/>
            <path d="M0 35L19 57L0 49Z" fill="#4e3f74" stroke="none"/>
            <path d="M6 68L29 69L21 76L9 76Z" fill="#ffe095" stroke="#f78143"/>
            <path d="M0 78L7 85L23 80L36 68L28 96L0 114Z" fill="url(#qh-steel)"/>
            <path d="M10 90L11 99M18 87L19 94"/>
        </g>)}
        <path d="M74 15L84 36L74 61L64 36ZM74 101L85 115L74 132L63 115Z" fill="url(#qh-gold)" stroke="#402045" strokeWidth="2"/>
        <path d="M74 23L79 36L74 49L69 36Z" fill="#741e56"/>
    </svg>;
}

function QuestCard({ quest, submit, busy }: { quest: Quest; submit: Submit; busy: boolean }) {
    const boss = quest.type === 'boss';
    const chest = boss || quest.type === 'season';
    const Icon = symbols[quest.type];
    const ready = quest.current >= quest.target;
    return <article className={'qh-card qh-quest qh-' + quest.type} data-won={ready}>
        <div className="qh-row">
            {!boss && <span className="qh-ico"><Icon size={20}/></span>}
            <div className="qh-main">
                <span className="qb-kicker">{labels[quest.type]} · hasta {dayLabel(quest.ends)}</span>
                <h3>{quest.name}</h3>
                {boss && <small>{ready ? '¡Guardián vencido!' : 'Cada misión le quita 1 punto de vida.'}</small>}
            </div>
            {boss && <Guardian/>}
        </div>
        <p>{quest.description}</p>
        <div className="qh-between">
            <b>{boss ? 'Vida ' + (quest.target - quest.current) : quest.current}/{quest.target}</b>
            <strong className="qh-gold">{chest && <Gift size={16}/>} +{quest.reward} <Coins size={15}/></strong>
        </div>
        <div className="qh-meter" role="progressbar" aria-label={boss ? 'Vida restante' : quest.name} aria-valuemin={0} aria-valuemax={quest.target}
            aria-valuenow={boss ? quest.target - quest.current : quest.current}>
            <i style={{ width: 100 * (boss ? quest.target - quest.current : quest.current) / quest.target + '%' }}/>
        </div>
        {quest.claimed ? <span className="qh-earned"><Check size={15}/>{chest ? 'Cofre abierto' : 'Recompensa recibida'}</span>
            : ready && <button type="button" className="qh-btn" disabled={busy}
                onClick={() => submit('claim', quest.code, quest.name)}>{chest ? 'Abrir cofre' : 'Reclamar monedas'}</button>}
    </article>;
}

function ItemCard({ item, submit, busy, coins }: { item: Cosmetic; submit: Submit; busy: boolean; coins: number }) {
    const frame = item.slot === 'frame';
    const action = item.equipped ? 'unequip' : item.available ? 'equip' : 'buy';
    const locked = action === 'buy' && (!item.price || item.purchased);
    return <article className="qh-card qh-item" data-code={item.code} data-rarity={item.rarity} data-equipped={item.equipped}>
        <div className="qh-between"><small>{frame ? 'Marco' : 'Título'}</small>{item.equipped ? <BadgeCheck size={17}/> : locked && <LockKeyhole size={14}/>}</div>
        {frame ? <div className="qh-frame" style={{ color: tints[item.code] }}><Gem size={24}/></div> : <Crown className="qh-crown" size={34}/>}
        <strong>{item.name}</strong><small>{item.rarity} · {item.price ? item.price + ' monedas' : item.level ? 'Nv. ' + item.level : 'Regalo'}</small>
        <button className="qh-btn" disabled={busy || locked || (action === 'buy' && coins < item.price)} type="button"
            onClick={() => submit(action, item.code, item.name)}>
            {action === 'unequip' ? 'Retirar' : action === 'equip' ? 'Equipar' : locked ?
                item.purchased ? 'En pausa' : 'Nivel ' + item.level : coins < item.price ? 'Faltan ' + (item.price - coins) : 'Comprar'}
        </button>
    </article>;
}

export default function AdventurePanel({ shop = false }: { shop?: boolean }) {
    const { report, updateAdventure, refresh } = useJournal();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [prize, setPrize] = useState({ name: '', reward: 0 });
    const modal = useRef<HTMLDialogElement>(null);
    const state = report?.adventure;
    if (!state) return <p className="qb-muted">Cargando aventura…</p>;

    async function submit(action: Action, code: string, name: string) {
        if (busy || !state) return;
        const quest = state.quests.find(q => q.code === code);
        const item = state.items.find(i => i.code === code);
        if (action === 'buy' && item && !window.confirm('¿Comprar ' + name + ' por ' + item.price + ' monedas?')) return;
        playGameSound('select');
        setBusy(true); setMessage(''); setError('');
        try {
            const next = await gameRequest<Adventure>('/juego/aventura', 'POST', { action, code });
            updateAdventure(next);
            if (action === 'claim' || action === 'buy') void refresh();
            if (quest && (quest.type === 'boss' || quest.type === 'season')) {
                playGameSound('chest');
                setPrize({ name, reward: quest.reward });
                modal.current?.showModal();
            } else {
                playGameSound(action === 'claim' ? 'coins' : action === 'buy' ? 'purchase' : action === 'equip' ? 'equip' : 'remove');
                setMessage(name + ' · ' + (action === 'claim' ? '+' + quest?.reward + ' monedas' :
                    action === 'buy' ? 'Compra guardada. Ya puedes equiparlo.' : action === 'equip' ? 'Equipado' : 'Retirado'));
            }
        } catch (err) {
            setError(err instanceof GameError && err.status === 409 ? 'El saldo o el reto cambió. Revisa el progreso.' : 'No pudimos confirmar la operación. Revisa el inventario.');
            await refresh();
        } finally { setBusy(false); }
    }
    const gifts = state.items.filter(item => !item.level && !item.price);
    const quests = [...state.quests].sort((a, b) => Number(b.type === 'boss') - Number(a.type === 'boss'));
    return <div className="qh-stack">
        <div className="qh-stats qh-wallet">
            <div><Coins size={17}/><strong>{state.coins}</strong><small>Monedas</small></div>
            <div><Flame size={17}/><strong>{state.streak}</strong><small>Días en racha</small></div>
            <div><Gift size={17}/><strong>{state.chests}</strong><small>Cofres abiertos</small></div>
        </div>
        {state.shortfall > 0 && <p className="qb-alert">Una corrección ajustó tu saldo. Recupera {state.shortfall} monedas para reactivar todas tus compras.</p>}
        {message && <p role="status" className="qh-earned">{message}</p>}
        {error && <p role="alert" className="qb-alert">{error}</p>}
        {shop ? <>
            <small>Recibes una moneda por cada 10 XP acumulados y más al reclamar retos. Los marcos y títulos cambian la apariencia de tu personaje.</small>
            {gifts.length > 0 && <section className="qn-gifts"><h3><Gift size={18}/> Tus regalos</h3>
                <div className="qh-items">{gifts.map(item => <ItemCard key={item.code} item={item} submit={submit} busy={busy} coins={state.coins}/>)}</div>
            </section>}
            {['Marcos', 'Títulos de la tienda', 'Títulos por rango'].map((label, index) => <section key={label}>
                <h3>{label}</h3>
                <div className="qh-items">{state.items.filter(item => !gifts.includes(item) && (index === 0 ? item.slot === 'frame' : item.slot === 'title' && !!item.price === (index === 1)))
                    .map(item => <ItemCard key={item.code} item={item} submit={submit} busy={busy} coins={state.coins}/>)}</div>
            </section>)}
        </> : <>
            <small>Los días de descanso del calendario conservan la racha. Reclama tus monedas antes de que termine cada reto y úsalas en Inventario.</small>
            {quests.map(quest => <QuestCard key={quest.code} quest={quest} submit={submit} busy={busy}/>)}
        </>}
        <dialog ref={modal} className="qh-dialog qh-prize" aria-label="Cofre abierto">
            <button type="button" className="qh-edit" aria-label="Cerrar cofre" onClick={() => modal.current?.close()}><X size={19}/></button>
            <Gift size={66}/><h2>¡Cofre abierto!</h2><p>{prize.name}</p><strong>+{prize.reward} monedas</strong>
            <button type="button" className="qb-quest-submit" onClick={() => modal.current?.close()}>Continuar</button>
        </dialog>
    </div>;
}
