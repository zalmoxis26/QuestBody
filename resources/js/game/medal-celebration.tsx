import { ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { gameRequest } from './http';
import { playGameSound, playMedalSound } from './game-sound';
import { MedalArt, metalStyle, ranks } from './medal-gallery';
import { Confetti } from './progress-hud';
import type { EvolvingMedal } from './types';

export default function MedalCelebration({ medals, delay, paused = false }: { medals: EvolvingMedal[]; delay: number; paused?: boolean }) {
    const modal = useRef<HTMLDialogElement>(null);
    const [queue, setQueue] = useState<EvolvingMedal[]>([]);
    const [index, setIndex] = useState(0);
    const [retry, setRetry] = useState(false);
    const requesting = useRef(false);
    const processed = useRef('');
    const pending = medals.filter(m => m.pending).map(m => m.code + ':' + m.tier).join(',');
    const current = queue[index];
    const more = index < queue.length - 1;

    useEffect(() => {
        if (paused || !pending || current || requesting.current || processed.current === pending || retry) return;
        let timer: number;
        async function show() {
            // Avoid interrupting a rest editor, a prize, the inbox or an active form field.
            if (document.hidden || document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea,select')) {
                timer = window.setTimeout(show, 650);
                return;
            }
            requesting.current = true;
            try {
                const { events } = await gameRequest<{ events: EvolvingMedal[] }>('/juego/medallas/celebrar', 'POST');
                processed.current = pending;
                setIndex(0);
                setQueue(events);
            } catch { setRetry(true); }
            finally { requesting.current = false; }
        }
        timer = window.setTimeout(show, delay);
        return () => clearTimeout(timer);
    }, [pending, current, delay, retry, paused]);

    useEffect(() => {
        if (!current || paused) return;
        const dialog = modal.current;
        if (!dialog?.open) dialog?.showModal();
        if (current.previous) playGameSound('promote');
        const sound = window.setTimeout(() => playMedalSound(current.tier), current.previous ? 430 : 130);
        const advance = window.setTimeout(() => {
            if (document.hidden || dialog?.querySelector(':focus-visible')) return;
            if (more) setIndex(i => i + 1);
            else dialog?.close();
        }, 3900);
        return () => { clearTimeout(sound); clearTimeout(advance); };
    }, [current, more, paused]);

    if (retry && !paused) return <button type="button" className="qm-retry" onClick={() => setRetry(false)}>Reintentar celebración de medallas</button>;
    return <dialog className="qm-show" ref={modal} aria-labelledby="qm-title" onClose={() => { setIndex(0); setQueue([]); }}
        style={metalStyle(current?.tier ?? 0)}>
        {current && <>
            <button type="button" className="qm-skip" aria-label="Cerrar celebraciones" onClick={() => modal.current?.close()}><X size={20}/></button>
            <div key={current.code + current.tier} className="qm-reveal" role="status" data-upgraded={!!current.previous}>
                <Confetti/>
                <span className="qm-eyebrow"><Sparkles size={17}/>{current.previous ? '¡Medalla mejorada!' : '¡Nueva medalla!'}</span>
                <div className="qm-stage" data-tier={current.tier}>
                    <i className="qm-rays"/>
                    <i className="qm-impact-ring"/><i className="qm-impact-ring qm-impact-ring-late"/>
                    {current.previous > 0 && <MedalArt medal={current} tier={current.previous}/>}
                    <MedalArt medal={current}/>
                    <i className="qm-flash"/>
                    {Array.from({ length: 14 }, (_, i) => <i key={i} className="qm-star"
                        style={{ transform: 'rotate(' + i * 360 / 14 + 'deg)', animationDelay: i % 4 * 80 + 'ms' }}/>)}
                </div>
                <h2 id="qm-title">{current.name}</h2>
                <div className="qm-promotion">
                    {current.previous > 0 && <><span>{ranks[current.previous - 1]}</span><ArrowRight size={18}/></>}
                    <strong>{current.rank}</strong>
                </div>
                <p>{current.criterion}</p>
                <small>{current.tier === 7 ? '¡Alcanzaste el rango máximo!' : 'Siguiente · ' + ranks[current.tier] + ' · ' + current.current.toLocaleString('es-MX') + ' / ' + current.target.toLocaleString('es-MX') + ' ' + current.unit}</small>
            </div>
            <button type="button" className="qm-next" onClick={() => more ? setIndex(i => i + 1) : modal.current?.close()}>
                {more ? <>Siguiente · {index + 1}/{queue.length} <ArrowRight size={18}/></> : <>Continuar <Check size={18}/></>}
            </button>
            {more && <button className="qm-all" type="button" onClick={() => modal.current?.close()}>Omitir animaciones</button>}
        </>}
    </dialog>;
}
