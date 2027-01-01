import { ChevronUp, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { playGameSound, setSoundEnabled, soundEnabled } from './game-sound';
import type { PlayerProgress } from './types';

export type XpNotice = { id: number; delta: number; levelUp: boolean };

export default function ProgressHud({ progress, notice }: { progress: PlayerProgress | null; notice: XpNotice | null }) {
    const [sound, setSound] = useState(soundEnabled);
    const [shown, setShown] = useState<XpNotice | null>(null);
    useEffect(() => {
        if (!notice) return;
        setShown(notice);
        const timeout = window.setTimeout(() => setShown(null), notice.levelUp ? 3400 : 2200);
        return () => window.clearTimeout(timeout);
    }, [notice]);
    return <div className={'qb-xp-hud' + (shown?.levelUp ? ' qb-xp-levelup' : '')}>
        <div className="qb-xp-top">
            <span className="qb-xp-emblem"><Zap size={21} fill="currentColor"/></span>
            <div className="qb-xp-label"><strong>Nivel {progress?.level ?? '—'}</strong><small>{progress?.rank ?? 'Cargando progreso'}</small></div>
            <div className="qb-xp-numbers"><strong>{progress?.level === 50 ? 'MÁXIMO' : progress?.level_xp ?? '—'}{progress?.level !== 50 && <span> / {progress?.next_level_cost ?? '—'} XP</span>}</strong><small>{progress?.total_xp ?? '—'} XP total</small></div>
            <button type="button" className="qb-sound-toggle" aria-label={sound ? 'Silenciar sonidos' : 'Activar sonidos'} aria-pressed={sound} onClick={() => { setSoundEnabled(!sound); setSound(!sound); if (!sound) playGameSound('select'); }}>{sound ? <Volume2 size={19}/> : <VolumeX size={19}/>}</button>
        </div>
        <div className="qb-xp-track" role="progressbar" aria-label="Experiencia del nivel" aria-valuemin={0} aria-valuemax={progress?.next_level_cost ?? 100} aria-valuenow={progress?.level_xp ?? 0}><i style={{ width: ((progress?.level_xp ?? 0) / (progress?.next_level_cost ?? 100) * 100) + '%' }}/></div>
        <div className="qb-xp-bottom"><span>{progress?.level === 50 ? 'Nivel máximo alcanzado' : progress ? (progress.next_level_cost - progress.level_xp) + ' XP para el siguiente nivel' : ' '}</span><span>Fuerza {progress?.strength ?? '—'}</span></div>
        {shown && <div key={shown.id} className={'qb-xp-toast' + (shown.delta < 0 ? ' qb-xp-loss' : '')} role="status">{shown.levelUp ? <><Sparkles size={22}/><div><strong>¡Subiste de nivel!</strong><small>Nivel {progress?.level} · +{shown.delta} XP</small></div><ChevronUp size={20}/></> : <><Zap size={19}/><strong>{shown.delta > 0 ? '+' : ''}{shown.delta} XP</strong><span>{shown.delta < 0 ? 'Registro corregido' : 'Entrenamiento registrado'}</span></>}</div>}
    </div>;
}
