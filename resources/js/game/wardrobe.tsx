import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BadgeCheck, Check, ChevronDown, Coins, Compass, Crown, Eye, Flame, Gem, Hammer, Infinity, LockKeyhole, Mountain, Orbit, Shield, Sparkles, Sun, X, Zap, type LucideIcon } from 'lucide-react';
import type { PurchaseReceipt } from './adventure';
import { FramePortrait, frameStyle, RankSeal } from './frame-art';
import { amount, type Adventure, type Cosmetic, type RankRow } from './journal';
import { playGameSound } from './game-sound';

export const inventoryTabs = ['Rangos', 'Marcos', 'Títulos', 'Equipo'] as const;
export type InventoryTab = typeof inventoryTabs[number];
type Controls = { busy: boolean; submit: (action: 'buy' | 'equip' | 'unequip', code: string, name: string) => void };
type Props = Controls & {
    error: string; tab: Exclude<InventoryTab, 'Equipo'>; state: Adventure; portrait: ReactNode; alias?: string;
    receipt?: PurchaseReceipt | null; dismissReceipt?: () => void;
};
const numerals = ['I','II','III','IV','V'];
const titleIcons: Record<string, LucideIcon> = {
    pioneer: Sparkles, wanderer: Compass, forge: Hammer, scout: Mountain, steady: Flame, pilot: Orbit,
    keeper: Shield, titan: Crown, alchemist: Gem, sovereign: Sun, immortal: Infinity,
};

function ItemAction({ item, coins, busy, submit }: Controls & { item: Cosmetic; coins: number }) {
    const action = item.equipped ? 'unequip' : item.available ? 'equip' : 'buy';
    const blocked = action === 'buy' && (!item.price || item.purchased || coins < item.price);
    const label = item.equipped ? 'Retirar' : item.available ? 'Equipar' : item.purchased ? 'En pausa'
        : item.requirement || (!item.price ? 'Nivel ' + item.level : coins < item.price ? 'Faltan ' + (item.price - coins) : 'Comprar');
    return <button className="qr-action" type="button" disabled={busy || blocked}
        aria-label={label + ' · ' + item.name} onClick={() => submit(action, item.code, item.name)}>
        {item.equipped && <Check size={14}/>}{blocked && <LockKeyhole size={12}/>}{label}
    </button>;
}

function Steps({ row, detailed = false }: { row: RankRow; detailed?: boolean }) {
    return <div className="qr-steps" aria-label={row.name + ', ' + row.grade + ' de 5 grados'}>
        {row.goals.map((xp,i) => <div key={xp} data-won={i < row.grade} data-current={i + 1 === row.grade}>
            <b>{numerals[i]}</b>{detailed && <small>{amount(xp)} XP</small>}
        </div>)}
    </div>;
}

function RankList({ state, inspect, busy, submit }: Props & { inspect: (code: string) => void }) {
    const path = state.path;
    const row = path.rows[path.current];
    const [open, setOpen] = useState<number | null>(path.current);
    const start = row.goals[row.grade - 1];
    const percent = path.target ? 100 * (path.xp - start) / (path.target - start) : 100;
    return <>
        <div className="qr-hero" style={frameStyle(row.frame)}>
            <RankSeal index={path.current} code={row.frame}/>
            <div><small>Rango actual</small><h3>{path.label}</h3>
                <Steps row={row}/>
            </div>
            <div className="qr-progress">
                <div><i style={{width: percent + '%'}}/></div>
                <span>{path.target ? amount(path.target - path.xp) + ' XP para ' + path.next : '¡Completaste todos los rangos!'}</span>
            </div>
        </div>
        <div className="qr-line"><strong>Ruta de ascenso</strong><small>{path.rows.reduce((n,r) => n + r.grade,0)}/30 grados</small></div>
        <div className="qr-route">
            {path.rows.map((rank,i) => {
                const title = state.items.find(item => item.code === rank.code)!;
                const reward = state.items.find(item => item.code === rank.frame);
                return <article key={rank.code} data-current={path.current === i} style={frameStyle(rank.frame)}>
                    <button className="qr-row" type="button" aria-expanded={open === i} onClick={() => {
                        setOpen(open === i ? null : i); playGameSound(open === i ? 'close' : 'open');
                    }}>
                        <RankSeal index={i} code={rank.frame}/>
                        <span><strong>{rank.label}{title.equipped && <BadgeCheck aria-label="Equipado" size={16}/>}</strong>
                            <small>{rank.grade === 5 ? '5/5 grados · Marco ganado' : rank.grade ? rank.grade + '/5 grados' : 'Desde nivel ' + rank.level}</small></span>
                        {!rank.grade && <LockKeyhole size={14}/>}<ChevronDown size={18}/>
                    </button>
                    {open === i && <div className="qr-expanded">
                        <Steps row={rank} detailed/>
                        <button type="button" className="qr-reward" onClick={() => inspect(rank.frame)} aria-label={'Probar ' + rank.reward}>
                            <FramePortrait code={rank.frame}><Gem size={18}/></FramePortrait>
                            <span><small>{rank.grade === 5 ? 'Marco desbloqueado' : 'Marco de ' + rank.name + ' V'}</small><strong>{rank.reward}</strong></span>
                            <span><Eye size={16}/>Probar</span>
                        </button>
                        {reward && <div className="qr-line qr-rank-frame">
                            <span>Marco · {reward.name}</span>
                            <ItemAction busy={busy} submit={submit} item={reward} coins={state.coins}/>
                        </div>}
                        <div className="qr-line"><span>Título · {rank.label}</span><ItemAction busy={busy} submit={submit} item={title} coins={state.coins}/></div>
                    </div>}
                </article>;
            })}
        </div>
    </>;
}

export default function Wardrobe(props: Props) {
    const { tab, state, portrait, alias, busy, submit } = props;
    const [filter, setFilter] = useState('Todos');
    const [rarity, setRarity] = useState('Todas');
    const [preview, setPreview] = useState('');
    const dialog = useRef<HTMLDialogElement>(null);
    const receiptCard = useRef<HTMLElement>(null);
    const receipt = props.receipt;
    const acquired = receipt && state.items.find(item => item.code === receipt.code);
    useEffect(() => {
        if (!receipt) return;
        dialog.current?.close();
        receiptCard.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }, [receipt]);
    const frame = state.items.find(item => item.equipped && item.slot === 'frame');
    const title = state.items.find(item => item.equipped && item.slot === 'title');
    const frames = tab === 'Marcos';
    const all = state.items.filter(item => item.slot === (frames ? 'frame' : 'title')
        && !state.path.rows.some(rank => rank.code === item.code));
    const filtered = all.filter(item => (rarity === 'Todas' || item.rarity === rarity)
        && (filter === 'Todos' || (filter === 'Míos' ? item.available : filter === 'Ascensos' ? !!item.requirement : !!item.price)))
        .sort((a,b) => Number(b.equipped) - Number(a.equipped) || Number(b.available) - Number(a.available)
            || Number(!!a.requirement) - Number(!!b.requirement) || a.price - b.price);
    const sample = state.items.find(item => item.code === preview);
    function inspect(code: string) {
        setPreview(code);
        dialog.current?.showModal();
        playGameSound('open');
    }
    return <div className="qr-inventory">
        {receipt && acquired && <article ref={receiptCard} key={receipt.code} className="qr-acquired" style={frameStyle(acquired.code)} aria-label="Compra completada">
            <button type="button" className="qr-acquired-close" aria-label="Cerrar recompensa de compra" onClick={props.dismissReceipt}><X size={18}/></button>
            <div className="qr-acquired-art" aria-hidden="true">
                <div className="qr-acquired-ring"/>
                {Array.from({length:12}, (_,i) => <i key={i} style={{'--angle': i * 30 + 'deg', '--delay': (i % 4) * 60 + 'ms'} as CSSProperties}/>)}
                {acquired.slot === 'frame' ? <FramePortrait code={acquired.code}>{portrait}</FramePortrait> : <span className="qr-title-icon"><Crown size={34}/></span>}
            </div>
            <div className="qr-acquired-info">
                <small><BadgeCheck size={14}/> ¡Nuevo en tu colección!</small>
                <strong>{acquired.name}</strong>
                <span className="qr-acquired-xp"><Zap size={18} fill="currentColor"/> +{receipt.xp} XP</span>
                <small><Coins size={13}/> {receipt.price} monedas gastadas</small>
                <ItemAction item={acquired} coins={state.coins} busy={busy} submit={submit}/>
            </div>
        </article>}
        {tab === 'Rangos' ? <RankList {...props} inspect={inspect}/> : <>
            <div className="qr-identity">
                <FramePortrait code={frame?.code}>{portrait}</FramePortrait>
                <div><strong>{alias}</strong><small>{title?.name ?? state.rank}</small>
                    <small>{frame?.name ?? 'Sin marco'}</small></div>
                <span className="qr-coins"><Coins size={16}/>{amount(state.coins)}</span>
            </div>
            <div className="qr-line"><strong>{tab} · {all.filter(item => item.available).length}/{all.length}</strong>
                <select value={rarity} aria-label="Rareza" onChange={e => setRarity(e.target.value)}>
                    {['Todas', 'Común', 'Raro', 'Épico', 'Legendario'].map(s => <option key={s} value={s}>{s === 'Todas' ? 'Toda rareza' : s}</option>)}
                </select>
            </div>
            <div className="qr-filters" role="group" aria-label={'Filtrar ' + tab}>
                {(frames ? ['Todos','Míos','Tienda','Ascensos'] : ['Todos','Míos','Tienda']).map(f =>
                    <button type="button" key={f} aria-pressed={filter === f} onClick={() => { setFilter(f); playGameSound('tick'); }}>{f}</button>)}
            </div>
            <small>{frames ? 'Toca un marco para probarlo en tu avatar.' : 'Toca un título para probarlo. Los de rango se equipan en Rangos.'}</small>
            {!filtered.length && <p className="qb-muted">Sin resultados para estos filtros.</p>}
            <div className="qr-grid" key={filter + rarity}>
                {filtered.map(item => {
                    const Icon = titleIcons[item.code] ?? Crown;
                    return <article key={item.code} className="qr-piece" data-code={item.code} data-rarity={item.rarity}
                        style={frameStyle(frames ? item.code : undefined)} data-equipped={item.equipped}>
                        <div className="qr-meta"><span>{item.rarity}</span>{item.equipped ? <BadgeCheck size={16}/> : item.available && <Check size={15}/>}</div>
                        <button className="qr-inspect" type="button" aria-label={'Probar ' + item.name} onClick={() => inspect(item.code)}>
                            {frames ? <FramePortrait code={item.code}>{portrait}</FramePortrait> : <span className="qr-title-icon"><Icon size={28}/></span>}
                            <strong>{item.name}</strong>
                        </button>
                        <div className="qr-price">
                            <small>{item.equipped ? 'En uso' : item.available ? 'En tu colección' : item.requirement ? amount(item.requiredXp!) + ' XP' :
                                item.purchased ? 'Saldo pendiente' : item.price + ' monedas'}</small>
                            {!!item.price && !item.purchased && <span className="qr-shop-xp"><Zap size={12}/> +{item.purchaseXp} XP</span>}
                        </div>
                        <ItemAction item={item} coins={state.coins} busy={busy} submit={submit}/>
                    </article>;
                })}
            </div>
            <small>Ganas una moneda por cada 10 XP y más al reclamar retos.</small>
        </>}
        <dialog className="qr-preview" aria-label="Probar en mi avatar" ref={dialog} onClose={() => setPreview('')}>
            {sample && <>
                <button className="qr-close" type="button" aria-label="Cerrar vista previa" onClick={() => dialog.current?.close()}><X size={20}/></button>
                <small>Vista previa · {sample.rarity}</small>
                <FramePortrait code={sample.slot === 'frame' ? sample.code : frame?.code}>{portrait}</FramePortrait>
                <strong>{alias}</strong><span>{sample.slot === 'frame' ? title?.name ?? state.rank : sample.name}</span>
                <hr/><h3>{sample.name}</h3>
                <small>{sample.available ? sample.equipped ? 'En uso' : 'En tu colección' : sample.requirement ?
                    'Alcanza ' + sample.requirement + ' · Faltan ' + amount(sample.requiredXp! - state.path.xp) + ' XP' :
                    sample.price + ' monedas · Tienes ' + state.coins}</small>
                {!!sample.price && !sample.purchased && <span className="qr-shop-xp"><Zap size={14}/> +{sample.purchaseXp} XP al comprar</span>}
                {props.error && <small role="alert">{props.error}</small>}
                <ItemAction item={sample} coins={state.coins} busy={busy} submit={(action, code, name) => {
                    submit(action, code, name);
                }}/>
            </>}
        </dialog>
    </div>;
}
