import { Check, ChevronLeft, ChevronRight, CircleDashed, Minus, Moon, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { gameRequest } from './http';
import { playGameSound } from './game-sound';
import type { CalendarDay, TrainingResponse } from './types';
import RoutineQuickFill from './routine-quick-fill';
import ExercisePicker, { ExerciseIcon } from './exercise-picker';
import ReorderList from './reorder-list';
import { routineDayLimit } from './routine-fill';

const labels = { complete: 'Completado', partial: 'Parcial', missed: 'Sin registro', rest: 'Descanso', planned: 'Programado' };
const asDate = (date: string) => new Date(date + 'T12:00:00Z');
const format = (date: string, options: Intl.DateTimeFormatOptions) =>
    asDate(date).toLocaleDateString('es-MX', { ...options, timeZone: 'UTC' });
export function statusText(day: CalendarDay) {
    return labels[day.status] + (day.status === 'partial' || day.status === 'complete' ? ' · ' + day.done.length + '/' + day.codes.length : '');
}
export function DayMark({ day }: { day: CalendarDay }) {
    const Icon = { complete: Check, partial: CircleDashed, rest: Moon, missed: Minus, planned: null }[day.status];
    return Icon ? <Icon size={14} strokeWidth={2.5} aria-hidden="true"/> :
        <span className="qb-week-dots">{day.codes.slice(0, 3).map(code => <i key={code}/>)}</span>;
}

export default function RoutineCalendar({ data, initial, saved }: {
    data: TrainingResponse; initial: string; saved: () => Promise<void>;
}) {
    const [date, setDate] = useState(initial);
    const month = date.slice(0, 7);
    const [days, setDays] = useState<CalendarDay[]>([]);
    const [drafts, setDrafts] = useState<Record<string, string[]>>({});
    const [target, setTarget] = useState<4 | 6>(4);
    const [manual, setManual] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [revision, setRevision] = useState(0);
    const selected = days.find(d => d.date === date);
    const codes = drafts[date] ?? selected?.codes ?? [];
    const dirty = !!selected && JSON.stringify(codes) !== JSON.stringify(selected.codes);
    const past = date < data.local_date;

    useEffect(() => {
        let live = true;
        setDays([]); setError('');
        gameRequest<{ days: CalendarDay[] }>('/juego/rutina/calendario?month=' + month)
            .then(result => { if (live) setDays(result.days); })
            .catch(() => { if (live) setError('No se pudo cargar el mes.'); });
        return () => { live = false; };
    }, [month, revision, data]);

    function select(next: string) {
        if (busy || next === date) return;
        if (dirty && !window.confirm('¿Descartar los cambios de este día?')) return;
        playGameSound('tick'); setDate(next); setDrafts({}); setManual(false); setNotice(''); setError('');
    }
    function shift(delta: number) {
        const next = asDate(month + '-01');
        next.setUTCMonth(next.getUTCMonth() + delta);
        select(next.toISOString().slice(0, 10));
    }
    function update(next: string[]) {
        setDrafts({ [date]: next }); setNotice(''); setError('');
    }
    async function save(next: string[] | null) {
        if (busy || past) return;
        setBusy(true); setError(''); setNotice('');
        try {
            await gameRequest('/juego/rutina/fecha', 'PUT', { date, codes: next });
            setDrafts({}); setManual(false); playGameSound('save');
            setNotice(next === null ? 'Se aplica la semana base.' : next.length ? 'Rutina guardada para esta fecha.' : 'Descanso guardado.');
            setRevision(v => v + 1);
            await saved();
        } catch { setError('No se pudo confirmar el cambio. Revisa el calendario.'); }
        finally { setBusy(false); }
    }
    const title = format(date, { weekday: 'long', day: 'numeric', month: 'long' });
    return <section className="qb-calendar" aria-label="Calendario mensual">
        <div className="qb-cal-head">
            <button type="button" disabled={busy || month === '1970-01'} aria-label="Mes anterior" onClick={() => shift(-1)}><ChevronLeft size={19}/></button>
            <strong>{format(date, { month: 'long', year: 'numeric' })}</strong>
            <button type="button" disabled={busy || month === '9999-12'} aria-label="Mes siguiente" onClick={() => shift(1)}><ChevronRight size={19}/></button>
            <button type="button" disabled={busy} onClick={() => select(data.local_date)}>Hoy</button>
        </div>
        <div className="qb-week qb-month">
            {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(label => <small key={label}>{label}</small>)}
            {days.map((d, i) => <button key={d.date} type="button" disabled={busy}
                style={i ? undefined : { gridColumnStart: (asDate(d.date).getUTCDay() + 6) % 7 + 1 }}
                data-status={d.status} data-custom={d.custom} aria-pressed={date === d.date}
                aria-current={data.local_date === d.date ? 'date' : undefined}
                aria-label={d.date + ', ' + statusText(d) + (d.custom ? ', personalizado' : '')} onClick={() => select(d.date)}>
                <strong>{i + 1}</strong><DayMark day={d}/>
            </button>)}
        </div>
        <div className="qb-cal-key"><span><Check size={13}/> Completado</span><span><CircleDashed size={13}/> Parcial</span>
            <span><Minus size={13}/> Sin registro</span><span><Moon size={13}/> Descanso</span><span>◆ Personalizado</span></div>
        {error && <p role="alert" className="qb-alert">{error} <button type="button" onClick={() => setRevision(v => v + 1)}>Actualizar</button></p>}
        {notice && <p role="status" className="qb-equipped-label">{notice}</p>}
        {!selected && !error && <p role="status">Cargando mes…</p>}
        {selected && <>
            <p className="qb-collection-caption">{statusText(selected)} · {selected.custom ? 'Solo esta fecha' : 'Semana base'}</p>
            <div className="qb-collection-subheading"><h4>{title}</h4>
                {!past && <button type="button" className="qb-add-exercise" disabled={busy} aria-expanded={manual} onClick={() => setManual(!manual)}>
                    {manual ? <><X size={16}/> Cerrar</> : <><Plus size={16}/> Manual</>}</button>}</div>
            {!past && manual && <ExercisePicker catalog={data.catalog} selected={codes} max={routineDayLimit} disabled={busy}
                onToggle={code => update(codes.includes(code) ? codes.filter(c => c !== code) : [...codes, code])}/>}
            {!past && !manual && <RoutineQuickFill key={date} catalog={data.catalog} codes={codes} target={target} setTarget={setTarget}
                disabled={busy} change={update} targetDate={date} history={data.routine_history}
                planned={days.filter(d => d.custom || data.has_custom_week)}/>}
            <ReorderList entries={codes.map(code => ({ key: code, label: data.catalog.find(e => e.code === code)?.name ?? code }))}
                disabled={busy || past} change={update} render={code => {
                    const exercise = data.catalog.find(e => e.code === code);
                    return <div className="qb-routine-entry">
                        {exercise && <ExerciseIcon exercise={exercise}/>}<div><strong>{exercise?.name ?? code}</strong>
                            {selected.done.includes(code) && <small>✓ Realizado</small>}</div>
                        {!past && <button type="button" disabled={busy} aria-label={'Quitar ' + exercise?.name} onClick={() => update(codes.filter(c => c !== code))}><X size={18}/></button>}
                    </div>;
                }}/>
            {!past && <>
                <div className="qb-cal-tools">
                    <button type="button" disabled={busy || !codes.length} onClick={() => update([])}><Moon size={15}/> Descanso</button>
                    {selected.custom && <button type="button" disabled={busy} onClick={() => void save(null)}><RotateCcw size={15}/> Usar semana base</button>}
                </div>
                <div className={'qb-training-actions' + (dirty ? ' qb-dirty' : '')}>
                    <button type="button" className="qb-quest-submit" disabled={busy || (!dirty && selected.custom)}
                        onClick={() => void save(codes)}>{busy ? 'Guardando…' : 'Guardar solo el ' + format(date, { day: 'numeric', month: 'short' })}</button>
                </div>
            </>}
        </>}
    </section>;
}
