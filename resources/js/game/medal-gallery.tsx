import {
    Award, BicepsFlexed, CalendarCheck, Check, Crown, Dumbbell, Flame, Footprints, Gem,
    HeartPulse, LockKeyhole, Medal, Mountain, Orbit, PersonStanding, Shield, Sparkles, Star,
    Swords, Target, Timer, Trophy, Waves, X, Zap, type LucideIcon,
} from 'lucide-react';
import { useId, useRef, useState, type CSSProperties } from 'react';
import { playGameSound } from './game-sound';
import type { MilestoneBadge, PlayerAchievement } from './types';

const symbols: Record<string, LucideIcon> = {
    triad: Crown, treasure: Gem, versatile: Orbit,
    first_avatar: Sparkles, first_iron: Dumbbell, first_cardio: Footprints, first_mobility: PersonStanding,
    first_agility: Orbit, three_missions: Target, ten_missions: Swords, missions_50: Flame,
    three_days: CalendarCheck, seven_days: Star, days_30: Mountain, cardio_60: HeartPulse,
    mobility_60: Waves, agility_60: Zap, sets_15: BicepsFlexed, sets_50: Shield, sets_150: Gem,
    level_5: Award, level_10: Trophy, level_25: Medal, level_50: Crown,
};

const crests: Record<string, [string, string, string, string]> = {
    Secretas: ['#ffade2', '#bd4592', '#521d56', 'M48 4 61 21 83 21 80 43 92 58 69 69 64 87 48 80 32 87 27 69 4 58 16 43 13 21 35 21Z'],
    Trayectoria: ['#ffcc5f', '#a85b23', '#523217', 'M48 8 59 17 74 16 79 30 90 40 84 54 85 67 70 75 60 85 48 82 36 85 26 75 11 67 12 54 6 40 17 30 22 16 37 17Z'],
    Fuerza: ['#d6adff', '#8551e4', '#321d64', 'M48 8 85 21 82 55Q78 75 48 89Q18 75 14 55L11 21Z'],
    Movimiento: ['#72efe0', '#1aaba8', '#113d50', 'M48 8A40 40 0 1 1 47.99 8Z'],
    Misiones: ['#ff9a73', '#dd4d48', '#601b38', 'M48 5 85 28V68L48 90 11 68V28Z'],
    Constancia: ['#87ceff', '#3983e3', '#1c306b', 'M48 4 66 18 78 18 78 30 92 48 78 66 78 78 66 78 48 92 30 78 18 78 18 66 4 48 18 30 18 18 30 18Z'],
};

function MedalArt({ medal }: { medal: MilestoneBadge }) {
    const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const Icon = symbols[medal.code] ?? Medal;
    const [light, mid, dark, path] = crests[medal.group] ?? crests.Trayectoria;
    return <span className="qb-crest" aria-hidden="true" style={{ '--crest': light } as CSSProperties}>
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
            <path d="M28 55 13 98 29 91 37 101 48 63 59 101 67 91 83 98 68 55Z" fill={mid}/>
            <path d="M39 58 28 91M57 58 68 91" stroke={light} strokeWidth="3"/>
            <path d={path} transform="translate(0 4)" fill={dark}/>
            <path d={path} fill={'url(#' + id + 'rim)'} stroke={light} strokeWidth="1.5"/>
            <path d={path} transform="translate(48 48) scale(.82) translate(-48 -48)" fill={'url(#' + id + 'inner)'} stroke={dark} strokeWidth="1.5"/>
            <circle cx="48" cy="48" r="24" stroke={light} opacity=".65" strokeWidth="1.4"/>
            <path d="M21 42Q25 26 42 21M54 75Q71 71 75 54" stroke="white" strokeWidth="2" opacity=".45" strokeLinecap="round"/>
            <path d="m48 14 3 5-3 4-3-4zm0 59 3 4-3 5-3-5z" fill="#fff" opacity=".85"/>
        </svg>
        <Icon size={24} strokeWidth={2.4}/>
    </span>;
}

type Props = { badges: MilestoneBadge[]; achievements: PlayerAchievement[] };

export default function MedalGallery({ badges, achievements }: Props) {
    const [group, setGroup] = useState('Todas');
    const [selected, setSelected] = useState<string | null>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const medals: MilestoneBadge[] = [...badges, ...achievements.map(a => ({
        ...a, group: 'Fuerza', current: Number(a.unlocked), target: 1,
        criterion: 'Completa tu primera misión de fuerza para conseguir ' + a.item_name.toLowerCase() + '.',
    }))];
    const visible = medals.filter(m => group === 'Todas' || m.group === group)
        .sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.current / b.target - a.current / a.target);
    const count = visible.filter(m => m.unlocked).length;
    const detail = medals.find(m => m.code === selected);
    return <section className="qb-gallery" aria-label="Medallas">
        <div className="qb-collection-subheading"><h4><Trophy size={18}/> Medallas</h4><span>{count} de {visible.length} conseguidas</span></div>
        <div className="qb-gallery-filters" role="group" aria-label="Filtrar medallas">
            {['Todas', ...Object.keys(crests)].map(item =>
                <button key={item} type="button" aria-pressed={group === item} onClick={() => {
                    playGameSound('select');
                    setGroup(item);
                }}>{item}</button>)}
        </div>
        <div key={group} className="qb-medals-scroll" tabIndex={0} role="region" aria-label="Vitrina de medallas">
            {visible.map(m => <button type="button" key={m.code} className="qb-medal-tile" data-earned={m.unlocked}
                aria-label={m.name + (m.unlocked ? ', conseguida' : ', progreso ' + m.current + ' de ' + m.target)}
                onClick={() => {
                    playGameSound(m.unlocked ? 'medal' : 'select');
                    setSelected(m.code);
                    dialog.current?.showModal();
                }}>
                <MedalArt medal={m}/>
                <strong>{m.name}</strong>
                {m.unlocked ? <span><Check size={12}/> Conseguida</span> : <span><LockKeyhole size={11}/> {m.current}/{m.target}</span>}
            </button>)}
        </div>
        <dialog ref={dialog} className="qb-medal-dialog" aria-labelledby="qb-medal-title" onClose={() => setSelected(null)}
            onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
            {detail && <div>
                <button type="button" aria-label="Cerrar medalla" onClick={() => dialog.current?.close()}><X size={19}/></button>
                <span className="qb-kicker">{detail.group}</span>
                <MedalArt medal={detail}/>
                <h3 id="qb-medal-title">{detail.name}</h3>
                <p>{detail.criterion}</p>
                <progress aria-label="Avance de la medalla" value={detail.current} max={detail.target}/>
                <strong>{detail.unlocked ? '¡Medalla conseguida!' : detail.current + ' de ' + detail.target}</strong>
            </div>}
        </dialog>
    </section>;
}
