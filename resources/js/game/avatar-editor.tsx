import { ArrowRight, Check, UserRound } from 'lucide-react';
import { useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { GameError, gameRequest } from './http';
import { gearFor, gearStyle } from './gear';
import AvatarViewer from './avatar-viewer';
import type { AvatarAppearance, AvatarCatalog, AvatarColor, AvatarSelection, SavedAvatar } from './types';

export function AvatarPortrait({ catalog, selection }: { catalog: AvatarCatalog; selection: AvatarSelection & { wrist_item_code?: string | null } }) {
    const skin = catalog.skins.find((option) => option.key === selection.skin_key) ?? catalog.skins[0];
    const shirt = catalog.shirts.find((option) => option.key === selection.shirt_key) ?? catalog.shirts[0];
    const equipped = gearFor(selection.wrist_item_code);
    const colors = { ...gearStyle(equipped), '--qb-skin': skin.color, '--qb-shirt': shirt.color } as CSSProperties;

    return (
        <div className="qb-character-stage" style={colors} role="img"
            aria-label={`Vista del atleta, piel ${skin.label.toLowerCase()}, camiseta ${shirt.label.toLowerCase()}${equipped ? ', ' + equipped.name : ''}`}>
            <div className="qb-character-halo" aria-hidden="true" />
            <div className="qb-character" aria-hidden="true">
                <div className="qb-char-shadow" />
                <div className="qb-char-leg qb-char-leg-left" />
                <div className="qb-char-leg qb-char-leg-right" />
                <div className="qb-char-shoe qb-char-shoe-left" />
                <div className="qb-char-shoe qb-char-shoe-right" />
                <div className="qb-char-arm qb-char-arm-left">{equipped && <span data-gear={equipped.kind} className="qb-char-wrap"/>}</div>
                <div className="qb-char-arm qb-char-arm-right">{equipped && <span data-gear={equipped.kind} className="qb-char-wrap"/>}</div>
                <div className="qb-char-neck" />
                <div className="qb-char-shirt"><span className="qb-char-emblem">Q</span></div>
                <div className="qb-char-head">
                    <span className="qb-char-ear qb-char-ear-left" />
                    <span className="qb-char-ear qb-char-ear-right" />
                    <span className="qb-char-hair" />
                    <span className="qb-char-eyes" />
                    <span className="qb-char-nose" />
                    <span className="qb-char-mouth" />
                </div>
            </div>
        </div>
    );
}

function ColorOptions({ name, title, options, value, onChange, disabled }: {
    name: string;
    title: string;
    options: AvatarColor[];
    value: string;
    onChange: (key: string) => void;
    disabled: boolean;
}) {
    return (
        <fieldset className="qb-avatar-options" disabled={disabled}>
            <legend>{title}</legend>
            <div className="qb-swatches">
                {options.map((option) => (
                    <label className={`qb-swatch ${value === option.key ? 'qb-swatch-active' : ''}`} key={option.key}>
                        <input type="radio" name={name} checked={value === option.key}
                            value={option.key} onChange={() => onChange(option.key)} />
                        <span className="qb-swatch-color" style={{ backgroundColor: option.color }}>
                            {value === option.key && <Check size={20} strokeWidth={3} />}
                        </span>
                        <span>{option.label}</span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

export default function AvatarEditor({ catalog, avatar, onSaved, onBack }: {
    catalog: AvatarCatalog;
    avatar: AvatarAppearance | null;
    onSaved: () => void;
    onBack: () => void;
}) {
    const [selection, setSelection] = useState<AvatarSelection>({
        base_key: avatar?.base_key ?? catalog.bases[0].key,
        skin_key: avatar?.skin_key ?? catalog.skins[0].key,
        shirt_key: avatar?.shirt_key ?? catalog.shirts[0].key,
    });
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [errors, setErrors] = useState<Record<string, string[]>>({});
    const [sessionExpired, setSessionExpired] = useState(false);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setMessage('');
        setErrors({});
        setSessionExpired(false);
        try {
            await gameRequest<SavedAvatar>('/juego/avatar', 'PUT', selection);
            onSaved();
        } catch (error) {
            if (error instanceof GameError) {
                setErrors(error.errors);
                setMessage(error.status === 409 ? 'Primero guarda tu perfil.' : error.message);
                setSessionExpired(error.status === 401 || error.status === 419);
            } else {
                setMessage('No pudimos confirmar el guardado. Reintenta cuando tengas conexión.');
            }
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <div className="qb-panel-heading"><UserRound size={20}/><span>Tu avatar</span></div>
            <h2>{avatar ? 'Personaliza tu personaje' : 'Crea tu personaje'}</h2>
            <p className="qb-muted">Elige tu apariencia inicial. Podrás cambiarla más adelante.</p>
            <AvatarViewer catalog={catalog} selection={{ ...selection, wrist_item_code: avatar?.wrist_item_code ?? null }}
                fallback={<AvatarPortrait catalog={catalog} selection={{ ...selection, wrist_item_code: avatar?.wrist_item_code ?? null }}/>}/>
            <form className="qb-avatar-form" onSubmit={save}>
                <ColorOptions title="Tono de piel" name="skin_key" options={catalog.skins}
                    value={selection.skin_key} disabled={busy}
                    onChange={(skin_key) => setSelection((current) => ({ ...current, skin_key }))} />
                <ColorOptions title="Camiseta" name="shirt_key" options={catalog.shirts}
                    value={selection.shirt_key} disabled={busy}
                    onChange={(shirt_key) => setSelection((current) => ({ ...current, shirt_key }))} />
                {Object.entries(errors).map(([field, messages]) => <p key={field} className="qb-error">{messages[0]}</p>)}
                {message && <div className="qb-alert" role="alert">{message} {sessionExpired && <button type="button" onClick={() => window.location.reload()}>Recargar</button>}</div>}
                <button type="submit" className="qb-primary" disabled={busy}>
                    {busy ? 'Guardando…' : 'Guardar avatar'}<ArrowRight size={20}/>
                </button>
                <button type="button" className="qb-text-button" disabled={busy} onClick={onBack}>
                    {avatar ? 'Cancelar' : 'Editar mi perfil'}
                </button>
            </form>
        </>
    );
}
