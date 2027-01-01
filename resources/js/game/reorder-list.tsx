import { ArrowUp, ArrowDown, GripVertical } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import { playGameSound } from './game-sound';

type Entry = { key: string; label: string };
type Drag = { key: string; pointer: number; y: number; x: number; target: number; startY: number; moved: boolean };

export default function ReorderList({ entries, disabled, change, render, className = '' }: {
    entries: Entry[]; disabled?: boolean; change: (keys: string[]) => void; render: (key: string) => ReactNode; className?: string;
}) {
    const root = useRef<HTMLDivElement>(null);
    const drag = useRef<Drag | null>(null);
    const animation = useRef(0);
    const [preview, setPreview] = useState<{ key: string; target: number } | null>(null);
    const [announcement, setAnnouncement] = useState('');
    const current = useRef({ entries, disabled, change });
    current.current = { entries, disabled, change };

    function move(key: string, target: number) {
        const { entries, change, disabled } = current.current;
        const from = entries.findIndex(entry => entry.key === key);
        if (disabled || from < 0 || target < 0 || target >= entries.length || target === from) return;
        const keys = entries.map(entry => entry.key);
        keys.splice(target, 0, keys.splice(from, 1)[0]);
        setAnnouncement(entries[from].label + ' en posición ' + (target + 1) + ' de ' + entries.length);
        playGameSound('select');
        change(keys);
    }

    function locate() {
        const item = drag.current;
        if (!item || !item.moved) return;
        const rows = Array.from(root.current?.children ?? []).filter((el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute('data-sort-key'));
        const other = rows.filter(el => el.dataset.sortKey !== item.key);
        const before = other.findIndex(el => item.y < el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2);
        const target = before < 0 ? other.length : before;
        if (target !== item.target) {
            item.target = target;
            setPreview({ key: item.key, target });
        }
    }

    function scroll() {
        const item = drag.current;
        if (!item) return;
        if (item.moved) {
            // Scroll the page while the handle stays captured by the pointer.
            const margin = Math.min(100, window.innerHeight / 5);
            const speed = item.y < margin ? -Math.ceil((margin - item.y) / 7)
                : item.y > window.innerHeight - margin - 65 ? Math.ceil((item.y - window.innerHeight + margin + 65) / 7) : 0;
            if (speed) { window.scrollBy(0, Math.max(-18, Math.min(18, speed))); locate(); }
        }
        animation.current = requestAnimationFrame(scroll);
    }

    function begin(event: ReactPointerEvent<HTMLButtonElement>, key: string, index: number) {
        if (disabled || entries.length < 2 || event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { key, pointer: event.pointerId, x: event.clientX, y: event.clientY, startY: event.clientY, target: index, moved: false };
        animation.current = requestAnimationFrame(scroll);
    }
    function track(event: ReactPointerEvent<HTMLButtonElement>) {
        const item = drag.current;
        if (!item || item.pointer !== event.pointerId) return;
        item.y = event.clientY;
        if (!item.moved && Math.abs(item.y - item.startY) >= 5) {
            item.moved = true;
            setPreview({ key: item.key, target: item.target });
        }
        locate();
    }
    function finish(event: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) {
        const item = drag.current;
        if (!item || item.pointer !== event.pointerId) return;
        drag.current = null;
        cancelAnimationFrame(animation.current);
        setPreview(null);
        if (!cancelled && item.moved) move(item.key, item.target);
    }
    useEffect(() => () => cancelAnimationFrame(animation.current), []);
    useEffect(() => {
        if (!disabled) return;
        drag.current = null;
        cancelAnimationFrame(animation.current);
        setPreview(null);
    }, [disabled]);

    const remaining = entries.filter(entry => entry.key !== preview?.key);
    const beforeKey = preview ? remaining[preview.target]?.key : null;
    return <div className={'qh-sort-list ' + className} ref={root}>
        {entries.map((entry, index) => <div key={entry.key} data-sort-key={entry.key}
            className={'qh-sort-row' + (preview?.key === entry.key ? ' qh-dragging' : '') +
                (beforeKey === entry.key ? ' qh-drop-before' : '') +
                (preview && !beforeKey && remaining.at(-1)?.key === entry.key ? ' qh-drop-after' : '')}>
            {entries.length > 1 && <div className="qh-sort-tools">
                <button type="button" className="qh-grip" disabled={disabled} aria-label={'Arrastrar ' + entry.label + '. Usa flechas arriba o abajo para mover.'}
                    onPointerDown={e => begin(e, entry.key, index)} onPointerMove={track}
                    onPointerUp={e => finish(e, false)} onPointerCancel={e => finish(e, true)} onLostPointerCapture={e => finish(e, true)}
                    onKeyDown={e => {
                        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                            e.preventDefault(); move(entry.key, index + (e.key === 'ArrowUp' ? -1 : 1));
                        }
                    }}><GripVertical size={19}/></button>
                <div className="qh-sort-arrows">
                    <button type="button" disabled={disabled || index === 0} aria-label={'Subir ' + entry.label} onClick={() => move(entry.key, index - 1)}><ArrowUp size={13}/></button>
                    <button type="button" disabled={disabled || index === entries.length - 1} aria-label={'Bajar ' + entry.label} onClick={() => move(entry.key, index + 1)}><ArrowDown size={13}/></button>
                </div>
            </div>}
            <div className="qh-sort-content">{render(entry.key)}</div>
        </div>)}
        <span className="qh-sr" role="status">{announcement}</span>
    </div>;
}
