import { Award, Check, ChevronsUp, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { playGameSound, setSoundEnabled, soundEnabled } from './game-sound';
import type { PlayerProgress } from './types';

export type XpNotice = {
    id: number; delta: number; levelUp: boolean; label: string; unlocks: string[]; from: number;
};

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
        const timeout = window.setTimeout(() => setDismissed(notice.id), notice.levelUp || notice.unlocks.length ? 3400 : 1800);
        return () => window.clearTimeout(timeout);
    }, [notice]);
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
        {shown && <div key={shown.id} className={'qb-xp-toast' + (shown.delta < 0 ? ' qb-xp-loss' : '')} role="status">
            {shown.delta > 0 && <Sparks large={shown.levelUp}/>}
            {shown.levelUp ? <ChevronsUp size={28}/> : shown.unlocks.length ? <Award size={23}/> : shown.delta ? <Zap size={20}/> : <Check size={20}/>}
            <div>
                <strong>{shown.levelUp ? '¡Nivel ' + progress?.level + ' alcanzado!' : shown.label}</strong>
                {!!shown.unlocks.length && <small>Medalla · {shown.unlocks[0]}{shown.unlocks.length > 1 ? ' y ' + (shown.unlocks.length - 1) + ' más' : ''}</small>}
                {shown.levelUp && <small>{progress?.rank} · {shown.label}</small>}
            </div>
            {shown.delta !== 0 && <b>{shown.delta > 0 ? '+' : ''}{shown.delta} XP</b>}
        </div>}
    </div>;
}
