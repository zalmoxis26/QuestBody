import { Camera, LockKeyhole, Pencil, Trash2, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { amount, dayLabel, useJournal, type Measurement, type Metric } from './journal';
import { gameRequest } from './http';
import { playGameSound } from './game-sound';

const labels = { weight_kg: 'Peso', arm: 'Brazo', waist: 'Cintura', chest: 'Pecho', thigh: 'Muslo', calf: 'Pantorrilla' };
const fields = Object.keys(labels) as Metric[];
const unit = (key: Metric) => key === 'weight_kg' ? 'kg' : 'cm';

async function photoData(file: File) {
    const bitmap = await createImageBitmap(file);
    try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error();
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        for (const quality of [.8, .65, .45]) {
            const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1];
            if (jpeg && jpeg.length <= 1400000) return jpeg;
        }
        throw Error();
    } finally { bitmap.close(); }
}

function Trend({ rows }: { rows: Measurement[] }) {
    const [metric, setMetric] = useState<Metric>('weight_kg');
    const data = rows.filter(row => row[metric] != null).reverse();
    const values = data.map(row => Number(row[metric]));
    const low = Math.min(...values);
    const high = Math.max(...values);
    const diff = values[values.length - 1] - values[0];
    const start = Date.parse(data[0]?.local_date);
    const span = Date.parse(data[data.length - 1]?.local_date) - start;
    const points = data.map((row, i) => [span ? 8 + (Date.parse(row.local_date) - start) * 304 / span : 160,
        high === low ? 50 : 90 - (values[i] - low) * 80 / (high - low)]);
    return <section className="qh-card">
        <h3>Mi evolución</h3>
        <div className="qh-pills">{fields.map(key => <button key={key} type="button" aria-pressed={metric === key}
            onClick={() => { setMetric(key); playGameSound('select'); }}>{labels[key]}</button>)}</div>
        {data.length ? <>
            <div className="qh-between"><strong className="qh-big">{amount(values[values.length - 1])} {unit(metric)}</strong>
                {values.length > 1 && <b>{diff > 0 ? '+' : ''}{amount(diff)} {unit(metric)}</b>}</div>
            {values.length > 1 ? <>
                <svg viewBox="0 0 320 100" className="qh-trend" role="img" aria-label={'Evolución de ' + labels[metric]}>
                    <path d="M0 10H320M0 50H320M0 90H320" stroke="#39384f" strokeDasharray="4 4"/>
                    <polyline points={points.map(point => point.join(',')).join(' ')} stroke="#c4afff" strokeWidth="3" fill="none" strokeLinejoin="round"/>
                    {points.map(([x,y], i) => <circle key={i} cx={x} cy={y} r={i === points.length - 1 ? 5 : 3} fill="#caf779" stroke="#201831"><title>{dayLabel(data[i].local_date, true) + ' · ' + values[i]}</title></circle>)}
                </svg>
                <div className="qh-between"><small>{dayLabel(data[0].local_date, true)}</small><small>{dayLabel(data[data.length - 1].local_date, true)}</small></div>
            </> : <small>Agrega otra fecha para comparar.</small>}
        </> : <p>Aquí verás cómo cambia esta medida con el tiempo.</p>}
    </section>;
}

export default function Physique({ today, rows }: { today: string; rows: Measurement[] }) {
    const { refresh, synced } = useJournal();
    const [date, setDate] = useState(today);
    const [busy, setBusy] = useState(false);
    const [revision, setRevision] = useState(0);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [show, setShow] = useState<Measurement | null>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const form = useRef<HTMLFormElement>(null);
    const existing = rows.find(row => row.local_date === date);
    const photos = rows.filter(row => Number(row.has_photo));
    const url = (id: number) => '/juego/medidas/' + id + '/foto?v=' + synced;

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const input = new FormData(event.currentTarget);
        const values: Record<string, string | null> = {};
        for (const field of fields) values[field] = String(input.get(field) ?? '') || null;
        const image = input.get('image');
        setError(''); setNotice(''); setBusy(true);
        try {
            if (image instanceof File && image.size) {
                try { values.photo = await photoData(image); }
                catch { setError('No pudimos procesar la foto. Prueba con una imagen JPG o PNG más pequeña.'); return; }
            }
            if (input.get('remove_photo') && !values.photo) values.photo = null;
            if (!Object.values(values).some(Boolean) && !(existing?.has_photo && values.photo !== null)) {
                setError('Agrega una medida o una foto. Para quitar todo usa Eliminar en el historial.'); return;
            }
            await gameRequest('/juego/medidas', 'PUT', { local_date: date, ...values });
            playGameSound('save');
            const data = await refresh();
            setRevision(current => current + 1);
            setNotice(data ? 'Se guardó el registro del ' + dayLabel(date, true) + '.' : 'Registro guardado. Actualiza el panel para verlo.');
        } catch { setError('No se confirmó el registro. Revisa la fecha, las medidas y tu conexión.'); }
        finally { setBusy(false); }
    }
    async function remove(row: Measurement) {
        if (busy || !window.confirm('¿Eliminar las medidas y la foto del ' + dayLabel(row.local_date, true) + '?')) return;
        setBusy(true); setNotice(''); setError('');
        try {
            await gameRequest('/juego/medidas/' + row.id, 'DELETE');
            playGameSound('remove');
            await refresh();
            setNotice('Registro eliminado.');
        } catch { setError('No pudimos confirmar la eliminación. Actualiza el panel.'); }
        finally { setBusy(false); }
    }
    return <div className="qh-stack">
        <Trend rows={rows}/>
        <form ref={form} className="qh-card qh-form" onSubmit={save}>
            <div className="qh-between"><h3>{existing ? 'Actualizar medidas' : 'Registrar medidas'}</h3><LockKeyhole size={17}/></div>
            <fieldset disabled={busy} className="qh-form">
                <label>Fecha<input type="date" required value={date} min="1900-01-01" max={today} onChange={e => { setDate(e.target.value); setNotice(''); setError(''); }}/></label>
                <div className="qh-form" key={date + '-' + (existing?.id ?? 0) + '-' + revision}>
                    <div className="qh-pair">{fields.map(key => <label key={key}>{labels[key]} ({unit(key)})
                        <input name={key} type="number" step=".01" min=".1" max="999" inputMode="decimal" placeholder="—" defaultValue={existing?.[key] ?? ''}/></label>)}</div>
                    <label>{existing?.has_photo ? 'Reemplazar foto' : 'Foto opcional'}<input type="file" name="image" accept="image/*"/></label>
                    {!!existing?.has_photo && <label className="qh-checkbox"><input type="checkbox" name="remove_photo"/> Quitar la foto guardada</label>}
                </div>
                <small>Solo tu cuenta puede consultar estas fotos. Cada fecha guarda un registro. Puedes dejar campos vacíos.</small>
                <button className="qh-btn" type="submit">{busy ? 'Guardando…' : 'Guardar medidas'}</button>
            </fieldset>
            {notice && <p className="qb-equipped-label" role="status">{notice}</p>}
            {error && <p className="qb-alert" role="alert">{error}</p>}
        </form>
        {!!photos.length && <section className="qh-card">
            <h3><Camera size={18}/> Fotos privadas</h3>
            <div className="qh-photos">{photos.map(row => <button key={row.id} type="button" onClick={() => { setShow(row); dialog.current?.showModal(); }}>
                <img loading="lazy" src={url(row.id)} alt={'Foto del ' + dayLabel(row.local_date)}/><small>{dayLabel(row.local_date, true)}</small>
            </button>)}</div>
            <dialog ref={dialog} className="qh-dialog" aria-label="Foto privada" onClose={() => setShow(null)}>{show && <>
                <div className="qh-between"><strong>{dayLabel(show.local_date, true)}</strong><button type="button" className="qh-edit" aria-label="Cerrar foto" onClick={() => dialog.current?.close()}><X size={19}/></button></div>
                <img src={url(show.id)} alt="Foto de evolución"/>
            </>}</dialog>
        </section>}
        {!!rows.length && <section className="qh-card"><h3>Historial de medidas</h3><div className="qh-scroll">{rows.map(row => <div className="qh-row qh-history" key={row.id}>
            <div className="qh-main"><strong>{dayLabel(row.local_date, true)}</strong><small>{fields.filter(key => row[key] != null).map(key => labels[key] + ' ' + amount(Number(row[key])) + ' ' + unit(key)).join(' · ') || 'Foto'}</small></div>
            <button className="qh-edit" type="button" aria-label={'Editar medidas ' + row.local_date} disabled={busy} onClick={() => {
                setDate(row.local_date); setNotice(''); setError(''); form.current?.scrollIntoView({ block: 'center' });
            }}><Pencil size={16}/></button>
            <button className="qb-delete-log" type="button" aria-label={'Eliminar medidas ' + row.local_date} disabled={busy} onClick={() => void remove(row)}><Trash2 size={16}/></button>
        </div>)}</div></section>}
    </div>;
}
