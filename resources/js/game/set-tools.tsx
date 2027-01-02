import { History, Pencil, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { gameRequest } from './http';
import { playGameSound } from './game-sound';
import { dayLabel, describe, useJournal } from './journal';
import type { ActivityRecord, Effort, MissionSet, ProgressChange, Unit } from './types';

const kinds = {
    normal: 'Normal', warmup: 'Calentamiento', superset_a: 'Superserie A',
    superset_b: 'Superserie B', drop: 'Descendente',
};
export function effortLabel(entry: Effort) {
    return [entry.kind && entry.kind !== 'normal' && kinds[entry.kind],
        entry.rpe != null && 'RPE ' + entry.rpe, entry.rir != null && 'RIR ' + entry.rir].filter(Boolean).join(' · ');
}

export function EffortFields({ value, change, timed, mission = false, disabled = false }: {
    value: Effort; change: (value: Effort) => void; timed: boolean; mission?: boolean; disabled?: boolean;
}) {
    return <details className="qh-effort">
        <summary>{effortLabel(value) || (timed ? 'Esfuerzo percibido' : 'Tipo de serie y esfuerzo')} <small>Opcional</small></summary>
        <fieldset disabled={disabled} className="qh-form">
            {!timed && <div className="qh-pills">
                {(Object.keys(kinds) as (keyof typeof kinds)[]).filter(k => !mission || k !== 'warmup').map(kind =>
                    <button key={kind} type="button" aria-pressed={(value.kind ?? 'normal') === kind}
                        onClick={() => { playGameSound('select'); change({ ...value, kind }); }}>{kinds[kind]}</button>)}
            </div>}
            {value.kind?.startsWith('superset') && <small>Marca el primer ejercicio con A y el segundo con B. El descanso automático empieza después de B.</small>}
            {value.kind === 'drop' && <small>Registra cada bajada de peso como una serie descendente.</small>}
            {mission && !timed && <small>Registra los calentamientos en Ejercicios extra.</small>}
            <div className="qh-pair">
                <label>Esfuerzo (RPE)<input inputMode="numeric" type="number" min="1" max="10" placeholder="1 a 10" value={value.rpe ?? ''}
                    onChange={e => change({ ...value, rpe: e.target.value ? Number(e.target.value) : null })}/></label>
                {!timed && <label>Reps en reserva (RIR)<input inputMode="numeric" type="number" min="0" max="10" placeholder="0 a 10" value={value.rir ?? ''}
                    onChange={e => change({ ...value, rir: e.target.value ? Number(e.target.value) : null })}/></label>}
            </div>
        </fieldset>
    </details>;
}

export function PreviousEntry({ code, unit, onUse, disabled }: {
    code: string; unit: Unit; onUse: (load: string, reps: string, minutes: string) => void; disabled: boolean;
}) {
    const entry = useJournal().report?.previous[code];
    if (!entry) return null;
    const factor = unit === entry.unit ? 1 : unit === 'kg' ? .45359237 : 1 / .45359237;
    return <button type="button" className="qh-previous" disabled={disabled} onClick={() => {
        playGameSound('select');
        onUse(String(Number((entry.load * factor).toFixed(2))), String(entry.reps), String(entry.minutes));
    }}><History size={16}/><span>Anterior · {dayLabel(entry.date)}<strong>{describe(entry)}</strong></span><b>Repetir</b></button>;
}

export function EditEntry({ entry, session, name, saved, disabled }: {
    entry: Pick<MissionSet | ActivityRecord, 'id' | 'unit' | 'reps' | 'load' | 'minutes' | 'kind' | 'rir' | 'rpe'>; session?: number; name: string;
    saved: (change: ProgressChange) => void; disabled: boolean;
}) {
    const modal = useRef<HTMLDialogElement>(null);
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [effort, setEffort] = useState<Effort>({});
    const timed = entry.unit == null;
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const path = session ? '/juego/sesiones/' + session + '/series/' : '/juego/actividades/';
        try {
            const result = await gameRequest<ProgressChange>(path + entry.id, 'PUT', { ...fields, ...effort });
            modal.current?.close();
            saved(result);
        } catch { setError('No pudimos confirmar la corrección. Revisa los valores y reintenta.'); }
        finally { setBusy(false); }
    }
    return <>
        <button type="button" className="qh-edit" aria-label={'Editar ' + name} disabled={disabled} onClick={() => {
            playGameSound('select');
            setError('');
            setEditing(true);
            setEffort({ kind: entry.kind, rpe: entry.rpe, ...(!timed && { rir: entry.rir }) });
            modal.current?.showModal();
        }}><Pencil size={15}/></button>
        <dialog ref={modal} className="qh-dialog" aria-label="Editar registro" onClose={() => setEditing(false)} onCancel={e => { if (busy) e.preventDefault(); }}>
            {editing && <form className="qh-form" onSubmit={submit}>
                <div className="qh-row"><div className="qh-main"><span className="qb-kicker">Editar registro</span><h3>{name}</h3></div>
                    <button type="button" className="qh-edit" disabled={busy} aria-label="Cancelar edición" onClick={() => modal.current?.close()}><X size={19}/></button></div>
                {timed ? <label>Minutos<input type="number" inputMode="numeric" min={1} max={240} name="minutes" defaultValue={entry.minutes ?? ''} required/></label>
                    : <><div className="qh-pair"><label>Peso<input type="number" inputMode="decimal" min={0} max="99999999.99" step=".01" name="load" defaultValue={entry.load ?? ''} required/></label>
                        <label>Unidad<select name="unit" defaultValue={entry.unit ?? 'kg'}><option>kg</option><option>lb</option></select></label></div>
                        <label>Repeticiones<input type="number" inputMode="numeric" min={1} max={10000} name="reps" defaultValue={entry.reps ?? ''} required/></label></>}
                <EffortFields mission={!!session} timed={timed} value={effort} change={setEffort}/>
                <small>Se actualizarán tus estadísticas y las recompensas que dependan del registro.</small>
                {error && <p className="qb-alert" role="alert">{error}</p>}
                <button type="submit" disabled={busy} className="qb-quest-submit">{busy ? 'Guardando…' : 'Guardar corrección'}</button>
            </form>}
        </dialog>
    </>;
}
