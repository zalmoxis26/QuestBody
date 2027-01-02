import { ArrowRight, Check, ChevronDown, Copy, History, Minus, Plus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { amount, dayLabel } from './journal';
import { EffortFields, effortLabel } from './set-tools';
import { playGameSound } from './game-sound';
import type { Effort, Unit } from './types';

export type GymRecord = Effort & {
    id: number; source: 'mission' | 'extra' | 'routine'; session_id: number | null; date: string;
    load: number | null; reps: number | null; unit: Unit | null; minutes: number;
};
export type GymHistory = {
    exercise_code: string; local_date: string; run_id: number | null;
    previous: { date: string; run_id: number | null; entries: GymRecord[] } | null;
    today: GymRecord[]; current: GymRecord[];
};
export type GymValues = Effort & ({ load: string; unit: Unit; reps: number } | { minutes: number });

export function recordLabel(entry: GymRecord) {
    return entry.unit === null ? amount(entry.minutes) + ' min' : amount(entry.load ?? 0) + ' ' + entry.unit + ' × ' + entry.reps;
}

function decimal(value: number) {
    return String(Number(value.toFixed(2)));
}

type Fields = { load: string; reps: string; minutes: string };
function valuesFrom(row: GymRecord | undefined, unit: Unit): Fields {
    if (!row) return { load: '', reps: '10', minutes: '10' };
    const factor = row.unit === unit ? 1 : unit === 'kg' ? .45359237 : 1 / .45359237;
    return {
        load: row.load === null ? '' : decimal(row.load * factor),
        reps: String(row.reps ?? 10), minutes: String(row.minutes || 10),
    };
}

function Stepper({ label, value, onChange, step, min, max, fraction = false, disabled }: {
    label: string; value: string; onChange: (value: string) => void; step: number; min: number; max: number;
    fraction?: boolean; disabled: boolean;
}) {
    const inputId = useId();
    function adjust(direction: number) {
        const number = Number(value.replace(',', '.'));
        onChange(decimal(Math.min(max, Math.max(min, (Number.isFinite(number) ? number : min) + direction * step))));
        playGameSound('tick');
    }
    return <div className="qg-stepper">
        <label htmlFor={inputId}>{label}</label>
        <div>
            <button type="button" aria-label={'Disminuir ' + label.toLowerCase()} disabled={disabled} onClick={() => adjust(-1)}><Minus size={17}/></button>
            <input id={inputId} inputMode={fraction ? 'decimal' : 'numeric'} value={value} disabled={disabled}
                onChange={e => onChange(e.target.value)} placeholder={fraction ? '0' : undefined}/>
            <button type="button" aria-label={'Aumentar ' + label.toLowerCase()} disabled={disabled} onClick={() => adjust(1)}><Plus size={17}/></button>
        </div>
    </div>;
}

export default function GymFields({ history, unit, strength, mission, available, disabled, pending, canLog, onSave, onStart, position, dock }: {
    history: GymHistory | null; unit: Unit; strength: boolean; mission: boolean; available: boolean; disabled: boolean;
    pending: boolean; canLog: boolean; position: number; dock: HTMLDivElement | null; onSave: (values: GymValues) => Promise<boolean>; onStart: () => void;
}) {
    const [draft, setDraft] = useState<Fields | null>(null);
    const [effort, setEffort] = useState<Effort>({});
    const [expanded, setExpanded] = useState(!canLog || position === 1);
    // Read the full visit before starting; after start, leave the quick reference accessible.
    useEffect(() => { if (canLog) setExpanded(false); }, [canLog]);
    const prior = history?.previous?.entries ?? [];
    const working = prior.filter(row => row.kind !== 'warmup');
    const lastCurrent = history?.current.filter(row => row.kind !== 'warmup').at(-1);
    const reference = working[position - 1] ?? lastCurrent ?? working.at(-1) ?? prior.at(-1);
    const fields = draft ?? valuesFrom(reference, unit);
    const weight = fields.load.trim().replace(',', '.');
    const valid = strength ? /^\d+(\.\d{1,2})?$/.test(weight) && Number(weight) <= 99999999.99
        && /^\d+$/.test(fields.reps) && Number(fields.reps) >= 1 && Number(fields.reps) <= 10000
        : /^\d+$/.test(fields.minutes) && Number(fields.minutes) >= 1 && Number(fields.minutes) <= 240;
    function change(key: keyof Fields, value: string) { setDraft({ ...fields, [key]: value }); }

    const action = canLog ? <button className="qg-primary" type="submit" form="qg-entry" aria-label={strength ? 'Registrar serie' : 'Registrar actividad'} disabled={disabled || pending || !valid || !history}>
        <Check size={21}/> {strength ? 'Registrar serie' : 'Registrar actividad'}
        {valid && <small>{strength ? weight + ' ' + unit + ' × ' + fields.reps : fields.minutes + ' min'}</small>}
    </button> : <button type="button" className="qg-primary" onClick={onStart} disabled={disabled || pending || !history}>
        Iniciar entrenamiento <ArrowRight size={20}/>
    </button>;
    return <>
        <details className="qg-history" open={expanded} onToggle={e => setExpanded(e.currentTarget.open)}>
            <summary><History size={18}/><div><strong>Último entrenamiento</strong>
                <small>{history ? history.previous ? dayLabel(history.previous.date, true) + ' · ' + prior.length + (strength ? ' series' : ' registros') + (!expanded && reference ? ' · ' + recordLabel(reference) : '') : 'Primera vez con este ejercicio' : 'Consultando historial…'}</small></div><ChevronDown size={18}/></summary>
            {history && !prior.length && <p className="qg-history-empty">Tu primera serie será la referencia para la próxima vez.</p>}
            {!!prior.length && <>
                <div className="qg-history-table" role="region" aria-label="Series del entrenamiento anterior" tabIndex={0}>
                    {prior.map((row, index) => <div key={row.source + row.id} className="qg-history-row">
                        <span>{index + 1}</span><div><strong>{recordLabel(row)}</strong>{effortLabel(row) && <small>{effortLabel(row)}</small>}</div>
                        <button type="button" disabled={disabled || pending} aria-label={'Usar valores de la serie anterior ' + (index + 1)}
                            onClick={() => { setDraft(valuesFrom(row, unit)); setExpanded(false); playGameSound('add'); }}><Copy size={15}/><span>Usar</span></button>
                    </div>)}
                </div>
                <p className="qg-history-note">Tu referencia para hoy. Iguala o mejora cuando te sientas listo.</p>
            </>}
        </details>
        {available && <form id="qg-entry" className="qg-register" onSubmit={async e => {
            e.preventDefault();
            if (disabled || pending || !canLog || !valid) return;
            if (await onSave({ ...effort, ...(strength ? { load: weight, reps: Number(fields.reps), unit } : { minutes: Number(fields.minutes) }) })) {
                setDraft(null); setEffort({});
            }
        }}>
            <div className="qg-register-title"><h3>{strength ? 'Serie ' : 'Registro '}{position}</h3>
                {!mission ? <small>+{strength ? 10 : Math.min(60, Number(fields.minutes) || 0)} XP</small> : reference && draft === null && <small>Valores de referencia</small>}</div>
            <div className={'qg-steppers' + (!strength ? ' qg-single' : '')}>
                {strength ? <>
                    <Stepper label={'Peso (' + unit + ')'} value={fields.load} step={unit === 'kg' ? 2.5 : 5} min={0} max={99999999.99} fraction
                        onChange={value => change('load', value)} disabled={disabled || pending}/>
                    <Stepper label="Repeticiones" value={fields.reps} step={1} min={1} max={10000}
                        onChange={value => change('reps', value)} disabled={disabled || pending}/>
                </> : <Stepper label="Minutos" value={fields.minutes} step={1} min={1} max={240}
                    onChange={value => change('minutes', value)} disabled={disabled || pending}/>}
            </div>
            <EffortFields mission={mission} timed={!strength} value={effort} change={setEffort} disabled={disabled || pending}/>
            {dock ? createPortal(action, dock) : action}
        </form>}
    </>;
}
