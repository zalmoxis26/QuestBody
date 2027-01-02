import {
    Activity, ArrowDownToLine, ArrowUpFromLine, Axis3D, BadgeCheck, Bike, BookOpenCheck, Boxes, Cable,
    CalendarDays, CalendarRange, ChartNoAxesCombined, CheckCheck, CircleDot, CircleDashed, Compass,
    Component, FlagTriangleRight, Flower2, Focus, Gauge, Goal, Hammer, Hand, Hexagon, Layers3, LibraryBig,
    ListPlus, Magnet, MountainSnow, MoveHorizontal, Palette, PencilRuler, RefreshCw, Repeat2, Route, Scale, ScanLine,
    Search, Shapes, ShieldCheck, ShoppingBag, Coins, Sparkle, Sun, Table2, Timer, TimerReset, TrendingUp, Waypoints, Weight,
    Award, BicepsFlexed, CalendarCheck, Check, Crown, Dumbbell, Flame, Footprints, Gem,
    HeartPulse, LockKeyhole, Medal, Mountain, Orbit, PersonStanding, Shield, Sparkles, Star,
    Swords, Target, Trophy, Waves, X, Zap, type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { playGameSound, playMedalSound } from './game-sound';
import type { EvolvingMedal } from './types';

const symbols: Record<string, LucideIcon> = {
    shop_collector: ShoppingBag, shop_spender: Coins,
    rank_rookie: Sparkles, rank_athlete: Flame, rank_veteran: Shield, rank_champion: Swords, rank_elite: Gem, rank_legend: Crown,
    repetitions: Repeat2, volume: Weight, power: Hammer, iron_days: ShieldCheck, extras: ListPlus,
    finished: FlagTriangleRight, warmup: Sun, supersets: Layers3, drop: ArrowDownToLine, rpe: Gauge, rir: CircleDashed,
    records: TrendingUp, record_days: ChartNoAxesCombined, timed: Timer, timed_entries: TimerReset,
    cardio_days: Bike, mobility_days: Flower2, agility_days: Activity, quest_days: CheckCheck, mission_variety: Compass,
    cardio_wins: Route, mobility_wins: Goal, agility_wins: ArrowUpFromLine, rewards: BadgeCheck, xp: Sparkle,
    century: CircleDot, weeks: CalendarRange, months: CalendarDays, mixed_days: Scale, varied_days: Shapes,
    variety: LibraryBig, originals: PencilRuler, created: Palette, planned: BookOpenCheck, schedule: Table2,
    machine: Component, free: Dumbbell, bodyweight: Hand, bands: MoveHorizontal, dumbbells: Boxes, barbell: Magnet,
    cables: Cable, chest: Shield, back: Waypoints, arms: BicepsFlexed, legs: MountainSnow, shoulders: Axis3D, core: Hexagon,
    variety_chest: Focus, variety_back: RefreshCw, variety_arms: Hand, variety_legs: Footprints,
    variety_shoulders: ArrowUpFromLine, variety_core: ScanLine,
    triad: Crown, treasure: Gem, versatile: Orbit,
    first_avatar: Sparkles, first_iron: Dumbbell, first_cardio: Footprints, first_mobility: PersonStanding,
    first_agility: Orbit, three_missions: Target, ten_missions: Swords, missions_50: Flame,
    three_days: CalendarCheck, seven_days: Star, days_30: Mountain, cardio_60: HeartPulse,
    mobility_60: Waves, agility_60: Zap, sets_15: BicepsFlexed, sets_50: Shield, sets_150: Gem,
    level_5: Award, level_10: Trophy, level_25: Medal, level_50: Crown,
};

const crests: Record<string, [string, string, string, string]> = {
    Tienda: ['#ffe6a0', '#d59c43', '#654020', 'M48 5 80 13 89 37 78 72 48 91 18 72 7 37 16 13Z'],
    Entrenamiento: ['#e9a4ff', '#8053bd', '#422a64', 'M48 5 80 16 91 48 80 78 48 91 16 78 5 48 16 16Z'],
    Biblioteca: ['#f89ed2', '#9e508c', '#471747', 'M12 12 48 5 84 12V72L48 91 12 72Z'],
    Equipo: ['#ffbe71', '#cc6a40', '#552939', 'M22 8H74L88 22V74L74 88H22L8 74V22Z'],
    Músculos: ['#a4eeba', '#33a588', '#103937', 'M48 6 87 19 81 69 48 91 15 69 9 19Z'],
    Secretas: ['#ffade2', '#bd4592', '#521d56', 'M48 4 61 21 83 21 80 43 92 58 69 69 64 87 48 80 32 87 27 69 4 58 16 43 13 21 35 21Z'],
    Trayectoria: ['#ffcc5f', '#a85b23', '#523217', 'M48 8 59 17 74 16 79 30 90 40 84 54 85 67 70 75 60 85 48 82 36 85 26 75 11 67 12 54 6 40 17 30 22 16 37 17Z'],
    Fuerza: ['#d6adff', '#8551e4', '#321d64', 'M48 8 85 21 82 55Q78 75 48 89Q18 75 14 55L11 21Z'],
    Movimiento: ['#72efe0', '#1aaba8', '#113d50', 'M48 8A40 40 0 1 1 47.99 8Z'],
    Misiones: ['#ff9a73', '#dd4d48', '#601b38', 'M48 5 85 28V68L48 90 11 68V28Z'],
    Constancia: ['#87ceff', '#3983e3', '#1c306b', 'M48 4 66 18 78 18 78 30 92 48 78 66 78 78 66 78 48 92 30 78 18 78 18 66 4 48 18 30 18 18 30 18Z'],
};

export const ranks = ['Piedra', 'Hierro', 'Bronce', 'Cobre', 'Plata', 'Oro', 'Diamante'];
const metals = [
    ['#a7a8bd', '#55596d', '#1b1e34'],
    ['#dacbc0', '#927f75', '#403533'],
    ['#c5d2e3', '#68798f', '#202c42'],
    ['#ffd394', '#b77940', '#61381e'],
    ['#ffb79d', '#d6684b', '#68262d'],
    ['#f5faff', '#a3bce0', '#3f557b'],
    ['#fff099', '#ffb425', '#7b390c'],
    ['#b7ffff', '#4ddcf8', '#393091'],
];

export function metalStyle(tier: number): CSSProperties {
    return { '--metal': metals[tier][0], '--metal-mid': metals[tier][1], '--metal-dark': metals[tier][2] } as CSSProperties;
}

export function MedalArt({ medal, tier = medal.tier }: { medal: EvolvingMedal; tier?: number }) {
    const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const Icon = medal.goals.length ? symbols[medal.code] ?? Medal : LockKeyhole;
    const [accent, ribbon, , path] = crests[medal.group] ?? crests.Trayectoria;
    const [light, mid, dark] = metals[tier];
    return <span data-tier={tier} className="qb-crest" aria-hidden="true" style={{ '--crest': light } as CSSProperties}>
        <svg viewBox="0 0 96 102" fill="none">
            <defs>
                <linearGradient id={id + 'rim'} x1="0" x2=".75" y1="0" y2="1">
                    <stop stopColor="#fff"/><stop offset=".28" stopColor={light}/><stop offset=".52" stopColor={mid}/>
                    <stop offset=".69" stopColor={light}/><stop offset="1" stopColor={dark}/>
                </linearGradient>
                <radialGradient id={id + 'inner'} cx=".4" cy=".2" r=".84">
                    <stop stopColor={mid}/><stop offset="1" stopColor={dark}/>
                </radialGradient>
            </defs>
            <path d="M28 55 13 98 29 91 37 101 48 63 59 101 67 91 83 98 68 55Z" fill={ribbon}/>
            <path d="M39 58 28 91M57 58 68 91" stroke={accent} strokeWidth="3"/>
            <path d={path} transform="translate(0 4)" fill={dark}/>
            <path d={path} fill={'url(#' + id + 'rim)'} stroke={light} strokeWidth="1.5"/>
            <path d={path} transform="translate(48 48) scale(.82) translate(-48 -48)" fill={'url(#' + id + 'inner)'} stroke={dark} strokeWidth="1.5"/>
            {tier >= 2 && <path d={path} transform="translate(48 48) scale(.91) translate(-48 -48)" stroke={dark} strokeWidth="1.5" opacity=".75"/>}
            {tier >= 3 && [-1, 1].map(sign => <g key={sign} transform={'translate(48 48) scale(' + sign + ' 1)'} fill={light}>
                <path d="M26 -9Q36 -12 32 -21Q25 -18 26 -9ZM28 2Q38 0 35 -10Q28 -7 28 2ZM26 13Q37 11 35 1Q27 4 26 13Z"/>
                {tier >= 4 && <path d="M21 22Q31 24 33 14Q24 14 21 22ZM13 28Q20 34 27 26Q18 22 13 28Z"/>}
            </g>)}
            {tier >= 5 && <circle cx="48" cy="48" r="21.5" stroke={light} strokeWidth=".9" opacity=".65"/>}
            {tier >= 6 && <path d="M35 12 42 16 48 7 54 16 61 12 57 23H39Z" fill={light} stroke={dark} strokeWidth="1.2"/>}
            {tier === 7 && <g stroke="#e3ffff" fill="#65dfff" strokeWidth="1.1">
                <path d="M36 77 41 71H55L60 77 48 89ZM36 77H60M41 71 48 89 55 71"/>
                <path d="M9 16 11 24 18 26 11 28 9 36 7 28 0 26 7 24ZM83 49 85 57 92 59 85 61 83 69 81 61 74 59 81 57Z" fill="white"/>
            </g>}
            <circle cx="48" cy="48" r="24" stroke={light} opacity=".65" strokeWidth="1.4"/>
            <path d="M21 42Q25 26 42 21M54 75Q71 71 75 54" stroke="white" strokeWidth="2" opacity=".45" strokeLinecap="round"/>
            <path d="m48 14 3 5-3 4-3-4zm0 59 3 4-3 5-3-5z" fill="#fff" opacity=".85"/>
        </svg>
        <Icon size={24} strokeWidth={2.4}/>
    </span>;
}


export function MedalDetail({ medal, close }: { medal: EvolvingMedal; close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [preview, setPreview] = useState(medal.tier || 1);
    const isSecret = !medal.goals.length;
    useEffect(() => {
        dialog.current?.showModal();
    }, []);
    return <dialog ref={dialog} className="qb-medal-dialog qm-detail" aria-labelledby="qb-medal-title" style={metalStyle(preview)}
        onClose={close} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div>
            <button type="button" aria-label="Cerrar medalla" onClick={() => dialog.current?.close()}><X size={19}/></button>
            <span className="qb-kicker">{medal.group} · {medal.rank ?? 'Por conseguir'}</span>
            <MedalArt key={preview} medal={medal} tier={isSecret ? 0 : preview}/>
            <h3 id="qb-medal-title">{medal.name}</h3>
            <p>{medal.criterion}</p>
            {!isSecret && <>
                <div className="qm-ranks" role="group" aria-label="Ver cada rango">
                    {medal.goals.map((goal, i) => <button type="button" key={i} style={metalStyle(i + 1)}
                        aria-pressed={i + 1 === preview} data-earned={i < medal.tier} onClick={() => {
                            setPreview(i + 1);
                            playMedalSound(i + 1);
                        }}>
                        <span>{i < medal.tier ? <Check size={14}/> : i + 1}</span>
                        <small>{ranks[i]}</small>
                    </button>)}
                </div>
                <div className="qm-requirement"><strong>{ranks[preview - 1]}</strong>
                    {medal.goals[preview - 1] === 0 ? 'Crear tu avatar' : medal.goals[preview - 1].toLocaleString('es-MX') + ' ' + medal.unit}
                </div>
                <progress aria-label="Avance de la medalla" value={Math.min(medal.current, medal.target)} max={medal.target}/>
                <strong>{medal.tier === 7 ? '¡Diamante! Rango máximo' : ranks[medal.tier] + ' · ' + medal.current.toLocaleString('es-MX') + ' / ' + medal.target.toLocaleString('es-MX') + ' ' + medal.unit}</strong>
            </>}
        </div>
    </dialog>;
}

export default function MedalGallery({ medals, inspect }: { medals: EvolvingMedal[]; inspect: (code: string) => void }) {
    const [group, setGroup] = useState('Todas');
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<'Todas' | 'Ganadas' | 'Por ganar'>('Todas');
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const matches = medals.filter(m => (group === 'Todas' || m.group === group) &&
        normalize(m.name + ' ' + m.criterion + ' ' + (m.rank ?? '')).includes(normalize(query.trim())));
    const count = matches.filter(m => m.tier > 0).length;
    const visible = matches.filter(m => filter === 'Todas' || (filter === 'Ganadas' ? m.tier : !m.tier))
        .sort((a, b) => Number(!!b.tier) - Number(!!a.tier) || (b.date ?? '').localeCompare(a.date ?? '') || b.tier - a.tier || b.current / b.target - a.current / a.target);
    return <section className="qb-gallery" aria-label="Medallas">
        <div className="qb-collection-subheading"><h4><Trophy size={18}/> Medallas</h4><span>{count} de {matches.length} ganadas</span></div>
        <label className="qb-picker-search"><Search size={17}/><input type="search" aria-label="Buscar medallas" placeholder="Busca por nombre, objetivo o rango…" value={query} onChange={e => setQuery(e.target.value)}/></label>
        <div className="qb-gallery-filters" role="group" aria-label="Filtrar medallas">
            {['Todas', ...Object.keys(crests)].map(item =>
                <button key={item} type="button" aria-pressed={group === item} onClick={() => {
                    playGameSound('filter');
                    setGroup(item);
                }}>{item}</button>)}
        </div>
        <div className="qm-filter" role="group" aria-label="Estado de la medalla">
            {(['Todas', 'Ganadas', 'Por ganar'] as const).map(item => <button type="button" key={item} aria-pressed={filter === item}
                onClick={() => { setFilter(item); playGameSound('tick'); }}>{item}</button>)}
        </div>
        <div key={group + filter + query} className="qb-medals-scroll" tabIndex={0} role="region" aria-label="Vitrina de medallas">
            {visible.map(m => <button type="button" key={m.code} className="qb-medal-tile" data-earned={!!m.tier} style={metalStyle(m.tier)}
                aria-label={m.name + ', ' + (m.rank ?? 'sin desbloquear') + (m.goals.length && m.tier < 7 ? ', progreso ' + m.current + ' de ' + m.target : '')}
                onClick={() => inspect(m.code)}>
                <MedalArt medal={m}/>
                <strong>{m.name}</strong>
                <span>{m.tier ? <><Check size={12}/> {m.rank}</> : <><LockKeyhole size={11}/> Pendiente</>}</span>
                {m.goals.length > 0 && <>
                    <i className="qm-meter"><i style={{ width: Math.min(100, 100 * m.current / m.target) + '%' }}/></i>
                    <small>{m.tier === 7 ? 'Máximo' : m.current.toLocaleString('es-MX') + ' / ' + m.target.toLocaleString('es-MX')}</small>
                </>}
            </button>)}
            {!visible.length && <p className="qm-empty">No hay medallas con esos filtros.</p>}
        </div>
    </section>;
}
