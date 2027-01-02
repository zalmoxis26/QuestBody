import { Award, Bell, Check, ChevronsUp, Dumbbell, Gem, Gift, ShoppingBag, Trophy, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { XpGain } from './xp-timeline';
import { useXpPlayback } from './use-xp-playback';
import { playGameSound, setSoundEnabled, soundEnabled } from './game-sound';
import type { PlayerProgress } from './types';

const effects = { welcome: Gift, aurora: Gem, exercise: Dumbbell, bell: Bell, mission: Trophy, purchase: ShoppingBag };
export type Celebrate = (effect: Exclude<keyof typeof effects, 'mission' | 'purchase'>, label: string, detail: string) => void;
export type XpNotice = {
    effect?: keyof typeof effects; detail?: string;
    id: number; delta: number; label: string; unlocks: string[];
};

export function Confetti() {
    return <span className="qn-confetti" aria-hidden="true">
        {Array.from({ length: 30 }, (_, i) => <i key={i} style={{
            left: ((i * 37) % 100) + '%', animationDelay: (i % 6) * 75 + 'ms',
            '--drift': (i % 2 ? -1 : 1) * (24 + i * 2) + 'px', '--spin': ((i % 3) + 1) * 210 + 'deg',
        } as CSSProperties}/>)}
    </span>;
}

function Sparks({ large }: { large: boolean }) {
    return <span className="qb-sparks" aria-hidden="true">
        {Array.from({ length: large ? 24 : 10 }, (_, i) =>
            <i key={i} style={{ '--angle': (i * (large ? 15 : 36)) + 'deg', '--distance': (large ? 88 : 33) + (i % 4) * 11 + 'px', '--delay': (i % 3) * 34 + 'ms' } as CSSProperties} />)}
    </span>;
}

type HudProps = {
    progress: PlayerProgress | null; notice: XpNotice | null; gymMeter: HTMLDivElement | null;
    gain?: XpGain; queued: boolean; finish: (id: number) => void;
};

export default function ProgressHud({ progress: confirmed, notice, gain, queued, finish, gymMeter }: HudProps) {
    const [sound, setSound] = useState(soundEnabled);
    const [dismissed, setDismissed] = useState(0);
    const frame = useXpPlayback(gain, queued, finish);
    const progress = frame?.progress ?? confirmed;
    const levelUp = !!(gain && frame && frame.progress.level > gain.before.level);
    const promotion = gain && frame?.done && gain.before.rank !== gain.after.rank ? gain.after.rank : null;
    const shown: XpNotice | null = gain && frame ? {
        id: gain.id, delta: gain.delta, label: gain.label, effect: gain.purchase ? 'purchase' : gain.mission ? 'mission' : undefined,
        unlocks: frame.done ? gain.unlocks : [],
    } : notice && notice.id !== dismissed ? notice : null;
    useEffect(() => {
        if (!notice) return;
        const timeout = window.setTimeout(() => setDismissed(notice.id), notice.detail ? 4200 : notice.unlocks.length || notice.effect ? 3400 : 1800);
        return () => window.clearTimeout(timeout);
    }, [notice]);
    useEffect(() => { setSound(soundEnabled()); }, [gymMeter]);
    const large = shown && (levelUp || promotion || shown.unlocks.length > 0 || ['mission', 'welcome', 'aurora', 'purchase'].includes(shown.effect ?? ''));
    const Icon = levelUp || promotion ? ChevronsUp : shown?.effect ? effects[shown.effect] : shown?.unlocks.length ? Award : shown?.delta ? Zap : Check;
    const maxed = progress?.level === 50;
    const percent = progress ? progress.level_xp / progress.next_level_cost * 100 : 0;
    const headline = levelUp ? '¡Nivel ' + progress?.level + ' alcanzado!' : shown?.label;
    const track = <div className="qb-xp-track" role="progressbar" aria-label="Experiencia del nivel" aria-valuemin={0}
        aria-valuemax={progress?.next_level_cost ?? 100} aria-valuenow={progress?.level_xp ?? 0}>
        <i style={{ width: percent + '%' }}>
            {frame && !maxed && progress && progress.level_xp > frame.start &&
                <span style={{ left: (100 * frame.start / progress.level_xp) + '%' }}/>}
        </i>
    </div>;
    const counter = shown && shown.delta !== 0 && <b aria-label={(shown.delta > 0 ? '+' : '') + shown.delta + ' XP'}>
        {shown.delta > 0 ? '+' : ''}{frame?.earned ?? shown.delta} XP
    </b>;
    const charging = frame && !frame.done;
    if (gymMeter) return createPortal(progress && <div className="qg-level" data-gain={!!gain} data-full={frame?.full || levelUp}>
        <span>Nv. {progress.level}</span>{track}
        <span>{maxed ? 'Máx.' : progress.level_xp + '/' + progress.next_level_cost}</span>
        {gain && <div role="status"><Icon size={15}/>{levelUp ? headline : promotion ?? (maxed ? progress.total_xp + ' XP en total' : headline)}{counter}</div>}
    </div>, gymMeter);

    return <div className={'qb-xp-hud' + (levelUp ? ' qb-xp-levelup' : '')} data-gain={!!gain} data-full={frame?.full}>
        <div className="qb-xp-top">
            <span className="qb-xp-emblem"><Zap size={21} fill="currentColor"/></span>
            <div className="qb-xp-label"><strong>Nivel {progress?.level ?? '—'}</strong><small>{progress?.rank ?? 'Tu progreso'}</small></div>
            <div className="qb-xp-numbers"><strong>{maxed ? 'MÁXIMO' : progress?.level_xp ?? '—'}{!maxed && <span> / {progress?.next_level_cost ?? '—'} XP</span>}</strong><small>{progress?.total_xp ?? '—'} XP en total</small></div>
            <button type="button" className="qb-sound-toggle" aria-label={sound ? 'Silenciar sonidos' : 'Activar sonidos'} aria-pressed={sound} onClick={() => { setSoundEnabled(!sound); setSound(!sound); if (!sound) playGameSound('select'); }}>{sound ? <Volume2 size={19}/> : <VolumeX size={19}/>}</button>
        </div>
        {track}
        <div className="qb-xp-bottom"><span>{maxed ? 'Nivel máximo alcanzado' : frame?.full ? '¡Barra completa!' : progress ? (progress.next_level_cost - progress.level_xp) + ' XP para el nivel ' + (progress.level + 1) : ' '}</span><span>Fuerza {progress?.strength ?? '—'}</span></div>
        {large && (!charging || levelUp) && <Confetti key={'party-' + shown.id}/>}
        {shown && <div key={shown.id} data-effect={shown.effect} className={'qb-xp-toast' + (shown.delta < 0 ? ' qb-xp-loss' : '')} role="status">
            {((shown.delta > 0 && (!charging || levelUp)) || (!gain && shown.effect && shown.effect !== 'bell')) && <Sparks large={!!large}/>}
            <Icon size={large ? 27 : 21}/>
            <div>
                <strong>{headline}</strong>
                {promotion && <small>¡Ascenso a {promotion}!</small>}
                {shown.detail && <small>{shown.detail}</small>}
                {!!shown.unlocks.length && <small>Medalla · {shown.unlocks[0]}{shown.unlocks.length > 1 ? ' y ' + (shown.unlocks.length - 1) + ' más' : ''}</small>}
                {levelUp && !promotion && <small>{progress?.rank} · {shown.label}</small>}
            </div>
            {counter}
        </div>}
    </div>;
}
