import { Award, Bell, Check, ChevronsUp, Dumbbell, Gem, Gift, Trophy, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { playGameSound, setSoundEnabled, soundEnabled } from './game-sound';
import type { PlayerProgress } from './types';

const effects = { welcome: Gift, aurora: Gem, exercise: Dumbbell, bell: Bell, mission: Trophy };
export type Celebrate = (effect: Exclude<keyof typeof effects, 'mission'>, label: string, detail: string) => void;
export type XpNotice = {
    promotion?: string; effect?: keyof typeof effects; detail?: string;
    id: number; delta: number; levelUp: boolean; label: string; unlocks: string[]; from: number;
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

export default function ProgressHud({ progress, notice }: { progress: PlayerProgress | null; notice: XpNotice | null }) {
    const [sound, setSound] = useState(soundEnabled);
    const [dismissed, setDismissed] = useState(0);
    const shown = notice && notice.id !== dismissed ? notice : null;
    useEffect(() => {
        if (!notice) return;
        const timeout = window.setTimeout(() => setDismissed(notice.id), notice.detail ? 4200 : notice.levelUp || notice.promotion || notice.unlocks.length || notice.effect ? 3400 : 1800);
        return () => window.clearTimeout(timeout);
    }, [notice]);
    const large = shown && (shown.levelUp || shown.promotion || shown.unlocks.length > 0 || ['mission', 'welcome', 'aurora'].includes(shown.effect ?? ''));
    const Icon = shown?.levelUp || shown?.promotion ? ChevronsUp : shown?.effect ? effects[shown.effect] : shown?.unlocks.length ? Award : shown?.delta ? Zap : Check;
    const maxed = progress?.level === 50;
    const percent = progress ? progress.level_xp / progress.next_level_cost * 100 : 0;
    return <div className={'qb-xp-hud' + (shown?.levelUp ? ' qb-xp-levelup' : '')}>
        <div className="qb-xp-top">
            <span className="qb-xp-emblem"><Zap size={21} fill="currentColor"/></span>
            <div className="qb-xp-label"><strong>Nivel {progress?.level ?? '—'}</strong><small>{progress?.rank ?? 'Tu progreso'}</small></div>
            <div className="qb-xp-numbers"><strong>{maxed ? 'MÁXIMO' : progress?.level_xp ?? '—'}{!maxed && <span> / {progress?.next_level_cost ?? '—'} XP</span>}</strong><small>{progress?.total_xp ?? '—'} XP en total</small></div>
            <button type="button" className="qb-sound-toggle" aria-label={sound ? 'Silenciar sonidos' : 'Activar sonidos'} aria-pressed={sound} onClick={() => { setSoundEnabled(!sound); setSound(!sound); if (!sound) playGameSound('select'); }}>{sound ? <Volume2 size={19}/> : <VolumeX size={19}/>}</button>
        </div>
        <div className="qb-xp-track" role="progressbar" aria-label="Experiencia del nivel" aria-valuemin={0} aria-valuemax={progress?.next_level_cost ?? 100} aria-valuenow={progress?.level_xp ?? 0}>
            <i style={{ width: percent + '%', '--from': (notice?.from ?? 0) + '%' } as CSSProperties}/>
        </div>
        <div className="qb-xp-bottom"><span>{maxed ? 'Nivel máximo alcanzado' : progress ? (progress.next_level_cost - progress.level_xp) + ' XP para el nivel ' + (progress.level + 1) : ' '}</span><span>Fuerza {progress?.strength ?? '—'}</span></div>
        {large && <Confetti key={'party-' + shown.id}/>}
        {shown && <div key={shown.id} data-effect={shown.effect} className={'qb-xp-toast' + (shown.delta < 0 ? ' qb-xp-loss' : '')} role="status">
            {(shown.delta > 0 || (shown.effect && shown.effect !== 'bell')) && <Sparks large={!!large}/>}
            <Icon size={large ? 27 : 21}/>
            <div>
                <strong>{shown.levelUp ? '¡Nivel ' + progress?.level + ' alcanzado!' : shown.label}</strong>
                {shown.promotion && <small>¡Ascenso a {shown.promotion}!</small>}
                {shown.detail && <small>{shown.detail}</small>}
                {!!shown.unlocks.length && <small>Medalla · {shown.unlocks[0]}{shown.unlocks.length > 1 ? ' y ' + (shown.unlocks.length - 1) + ' más' : ''}</small>}
                {shown.levelUp && !shown.promotion && <small>{progress?.rank} · {shown.label}</small>}
            </div>
            {shown.delta !== 0 && <b>{shown.delta > 0 ? '+' : ''}{shown.delta} XP</b>}
        </div>}
    </div>;
}
