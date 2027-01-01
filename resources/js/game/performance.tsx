import { useState } from 'react';
import { ChevronLeft, ChevronRight, Dumbbell, Medal, Timer } from 'lucide-react';
import { amount, clock, dayLabel, describe, RunSummary, useJournal, type Day, type Report } from './journal';
import { exerciseGroup } from './exercise-picker';
import { playGameSound } from './game-sound';

const groups = ['Pecho', 'Espalda', 'Brazos', 'Hombros', 'Abdomen', 'Piernas', 'Cardio', 'Movilidad', 'Agilidad'];
const intensity = ['#383c53', '#7466ac', '#b19cf8', '#ccf67d'];
function MuscleMap({ days }: { days: Day[] }) {
    const counts: Record<string, number> = {};
    for (const day of days) {
        const seen = new Set(Object.keys(day.muscles).map(muscle => exerciseGroup({
            category: muscle === 'cardio' || muscle === 'agility' || muscle === 'mobility' ? muscle : 'strength', muscle_group: muscle,
        })));
        seen.forEach(group => { counts[group] = (counts[group] ?? 0) + 1; });
    }
    const color = (key: string) => intensity[Math.min(3, counts[key] ?? 0)];
    return <section className="qh-card">
        <h3>Frecuencia por grupo</h3><small>Días distintos según el músculo principal</small>
        <div className="qh-map">
            <svg viewBox="0 0 190 204" role="img" aria-label="Grupos musculares trabajados de frente y de espalda">
                {[false, true].map(back => <g key={String(back)} transform={'translate(' + (back ? 142 : 47) + ' 1)'} stroke="#141725" strokeWidth="1.4" strokeLinejoin="round">
                    <path fill="#515770" d="M-10 12Q-11 1 0 1Q11 1 10 12L8 20L5 23V29L15 34H-15L-5 29V23L-8 20Z"/>
                    {[-1,1].map(side => <g key={side} transform={'scale(' + side + ' 1)'}>
                        <path fill="#3b4056" d="M0 30L18 33L23 50L15 75L18 93L11 115H0Z"/>
                        <path fill={color('Hombros')} d="M14 33Q31 28 31 52L23 50L18 43Z"/>
                        <path fill={color('Brazos')} d="M23 49L31 52Q35 60 33 68L26 69L22 58ZM26 70L34 69Q39 76 39 93L34 95Q27 82 26 70Z"/>
                        <path fill="#515770" d="M34 96L39 94L43 102L40 109L35 105L32 99Z"/>
                        {back ? <>
                            <path fill={color('Espalda')} d="M.5 27L15 32L22 49L15 71L6 80L.5 70Z"/>
                            <path d="M1 52L15 33M1 54L20 47M2 68L15 57" strokeOpacity=".45"/>
                            <path fill={color('Piernas')} d="M1 82Q21 74 19 100Q10 109 1 101Z"/>
                        </> : <>
                            <path fill={color('Pecho')} d="M1 34L14 33L22 48Q16 59 1 53Z"/>
                            <path fill={color('Abdomen')} d="M1 55L11 56L10 81L1 90ZM12 56L19 53L15 76L11 80Z"/>
                            <path d="M1 62H11M1 70H10M1 78H10" strokeOpacity=".5"/>
                        </>}
                        <path fill={color('Piernas')} d={back ? 'M1 103Q12 109 19 101L15 134L6 135L2 118Z' : 'M1 94L16 83Q24 100 15 134L6 135Q2 116 1 94Z'}/>
                        <path fill={color('Piernas')} d="M6 136L15 135Q20 151 12 175L7 175Q3 153 4 148Z"/>
                        <path fill="#515770" d="M7 176H12L17 183L15 186H5Z"/>
                        <path d="M7 106L11 130M11 140L9 165" strokeOpacity=".45"/>
                    </g>)}
                    <text fill="#b5b7cc" stroke="none" fontSize="10" y="201" textAnchor="middle">{back ? 'Posterior' : 'Frente'}</text>
                </g>)}
            </svg>
            <div>{groups.map(group => <div className="qh-muscle" key={group}><i style={{ background: color(group) }}/>{group}<b>{counts[group] ?? 0}</b></div>)}</div>
        </div>
    </section>;
}

const dateKey = (time: number) => new Date(time).toISOString().slice(0,10);
const oneDay = 86400000;
function period(today: string, month: boolean, offset: number) {
    const now = new Date(today + 'T00:00:00Z');
    const start = (i: number) => month ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1)
        : now.getTime() + (7 * i - (now.getUTCDay() + 6) % 7) * oneDay;
    const length = Math.round((Math.min(start(offset + 1), +now + oneDay) - start(offset)) / oneDay);
    const keys = (i: number, count: number) => Array.from({ length: count }, (_, j) => dateKey(start(i) + j * oneDay));
    const previousLength = (start(offset) - start(offset - 1)) / oneDay;
    return [keys(offset, length), keys(offset - 1, offset === 0 ? Math.min(previousLength, length) : previousLength)];
}
const metrics = { volume: 'Volumen', sets: 'Series', minutes: 'Minutos', xp: 'XP' };
type Metric = keyof typeof metrics;

function PeriodChart({ report }: { report: Report }) {
    const [monthly, setMonthly] = useState(false);
    const [offset, setOffset] = useState(0);
    const [metric, setMetric] = useState<Metric>('volume');
    const [selected, setSelected] = useState('');
    const [current, past] = period(report.local_date, monthly, offset);
    const recent = report.days.filter(day => current.includes(day.date));
    const previous = report.days.filter(day => past.includes(day.date));
    const values = current.map(key => recent.find(day => day.date === key)?.[metric] ?? 0);
    const total = values.reduce((sum, n) => sum + n, 0);
    const last = previous.reduce((sum, day) => sum + day[metric], 0);
    const unit = metric === 'volume' ? ' kg' : metric === 'minutes' ? ' min' : metric === 'xp' ? ' XP' : '';
    const max = Math.max(...values, 1);
    const active = current.includes(selected) ? current.indexOf(selected) : current.length - 1;
    const range = (keys: string[]) => dayLabel(keys[0]) + ' – ' + dayLabel(keys[keys.length - 1], true);
    return <>
        <section className="qh-card">
            <div className="qh-between"><h3>Rendimiento</h3>
                <div className="qh-pills">{['Semana','Mes'].map((key, index) => <button type="button" key={key} aria-pressed={monthly === !!index}
                    onClick={() => { setMonthly(!!index); setOffset(0); setSelected(''); playGameSound('select'); }}>{key}</button>)}</div>
            </div>
            <div className="qh-between qh-period">
                <button type="button" aria-label="Periodo anterior" disabled={!report.days.length || report.days[0].date >= current[0]}
                    onClick={() => setOffset(offset - 1)}><ChevronLeft size={19}/></button>
                {range(current)}
                <button type="button" aria-label="Periodo siguiente" disabled={!offset} onClick={() => setOffset(offset + 1)}><ChevronRight size={19}/></button>
            </div>
            <div className="qh-pills">{(Object.keys(metrics) as Metric[]).map(key =>
                <button key={key} type="button" aria-pressed={metric === key} onClick={() => { setMetric(key); playGameSound('select'); }}>{metrics[key]}</button>)}</div>
            <div className="qh-big">{amount(total)}{unit}</div>
            <small>Antes · {amount(last)}{unit} del {range(past)}</small>
            <div className="qh-columns">{current.map((date, i) =>
                <button type="button" key={date} aria-pressed={i === active} aria-label={dayLabel(date) + ' · ' + amount(values[i]) + unit}
                    onClick={() => setSelected(date)}><i style={{ height: Math.max(3, 94 * values[i] / max) + '%' }}/></button>)}</div>
            <div className="qh-between"><small>{dayLabel(current[0])}</small><b>{dayLabel(current[active])} · {amount(values[active])}{unit}</b><small>{dayLabel(current[current.length - 1])}</small></div>
            <small>{recent.length} días de actividad · {recent.reduce((sum, day) => sum + day.records, 0)} nuevas marcas</small>
            {metric === 'volume' && <small>El volumen suma el peso por las repeticiones de cada serie. Las libras se convierten a kg.</small>}
        </section>
        <MuscleMap days={recent}/>
    </>;
}

export default function Performance() {
    const { report } = useJournal();
    if (!report) return <p className="qb-muted">Cargando rendimiento…</p>;
    const runs = report.runs.filter(run => run.ended_at);
    const history = new Map<string, Report['milestones']>();
    for (const entry of report.milestones) {
        if (!history.has(entry.code)) history.set(entry.code, []);
        history.get(entry.code)!.push(entry);
    }
    return <div className="qh-stack">
        <PeriodChart report={report}/>
        <section className="qh-card">
            <h3><Medal size={19}/> Récords personales</h3>
            <small>Mayor carga y, en caso de empate, más repeticiones. Por tiempo se toma la tanda más larga. Se excluyen calentamientos.</small>
            {!report.records.length && <p>Registra una serie o una tanda para fijar tu primera marca.</p>}
            <div className="qh-scroll">{report.records.map(record => <details key={record.code} className="qh-record">
                <summary><Dumbbell size={16}/><div className="qh-main"><strong>{record.name}</strong><small>{dayLabel(record.date, true)}</small></div>
                    <div><b>{describe(record)}</b>{record.rm !== null && <small>1RM ≈ {amount(record.rm)} kg</small>}</div></summary>
                {history.get(record.code)?.map((entry, i) => <div key={i} className="qh-between"><small>{dayLabel(entry.date, true)} · {entry.first ? 'Inicial' : 'Récord'}</small><strong>{describe(entry)}</strong></div>)}
            </details>)}</div>
            <small>1RM estimada con la fórmula de Epley para series de 2 a 10 repeticiones. Para una repetición se usa el peso registrado.</small>
        </section>
        <section className="qh-card"><h3><Timer size={19}/> Sesiones recientes</h3>
            {!runs.length && <p>Pulsa Iniciar en Hoy para agrupar tus ejercicios y medir la duración.</p>}
            <div className="qh-scroll">{runs.map(run => <details key={run.id} className="qh-record">
                <summary><div className="qh-main"><strong>{dayLabel(run.date, true)}</strong><small>{run.exercises.length} ejercicios · {clock(run.seconds)}</small></div><b>+{run.xp} XP</b></summary>
                <RunSummary run={run}/>
            </details>)}</div>
        </section>
    </div>;
}
