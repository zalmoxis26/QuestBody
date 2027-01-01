import { Head, Link, router } from '@inertiajs/react';
import { ArrowRight, Backpack, CalendarDays, Check, Dumbbell, HeartPulse, LogOut, Shield, Trophy, UserRound, Zap } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import AvatarEditor, { AvatarPortrait } from '@/game/avatar-editor';
import AvatarViewer from '@/game/avatar-viewer';
import TodayMission from '@/game/today-mission';
import PlayerCollection from '@/game/player-collection';
import Training from '@/game/training';
import ProgressHud, { type XpNotice } from '@/game/progress-hud';
import { playGameSound } from '@/game/game-sound';
import { GameError, gameRequest } from '@/game/http';
import type { AvatarAppearance, AvatarCatalog, GameStep, Goal, PlayerProfile, PlayerProgress, SavedProfile } from '@/game/types';
import { logout } from '@/routes';

const goals = [
    { key: 'fuerza', label: 'Fuerza', detail: 'Entrenamiento con pesas', icon: Dumbbell },
    { key: 'resistencia', label: 'Resistencia', detail: 'Actividad aeróbica', icon: Zap },
    { key: 'bienestar', label: 'Bienestar', detail: 'Actividad y movimiento', icon: HeartPulse },
] as const;

function browserTimezone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
    catch { return 'UTC'; }
}

type Props = { step: GameStep; profile: PlayerProfile | null; avatar: AvatarAppearance | null; avatarCatalog: AvatarCatalog };

export default function Game({ step, profile, avatar, avatarCatalog }: Props) {
    const [activeTab, setActiveTab] = useState<'today' | 'training' | 'inventory' | 'progress'>('today');
    const [celebration, setCelebration] = useState(0);
    const [collectionVersion, setCollectionVersion] = useState(0);
    const [appearance, setAppearance] = useState(avatar);
    const [progress, setProgress] = useState<PlayerProgress | null>(null);
    const previousProgress = useRef<PlayerProgress | null>(null);
    const noticeCounter = useRef(0);
    const [xpNotice, setXpNotice] = useState<XpNotice | null>(null);
    const [missionRevision, setMissionRevision] = useState(0);
    const updateProgress = useCallback((next: PlayerProgress, delta = 0) => {
        const previous = previousProgress.current;
        previousProgress.current = next;
        setProgress(next);
        if (delta !== 0) {
            const levelUp = delta > 0 && previous !== null && next.level > previous.level;
            setXpNotice({ id: ++noticeCounter.current, delta, levelUp });
            playGameSound(levelUp ? 'level' : delta > 0 ? 'save' : 'remove');
            if (levelUp) setCelebration(Date.now());
            setCollectionVersion((value) => value + 1);
        }
    }, []);
    const updateFromHistory = useCallback((next: PlayerProgress, delta = 0) => {
        updateProgress(next, delta);
        if (delta !== 0) setMissionRevision((value) => value + 1);
    }, [updateProgress]);
    const [editing, setEditing] = useState(step === 'profile');
    const [editingAvatar, setEditingAvatar] = useState(false);
    const showAvatar = !editing && (step === 'avatar' || editingAvatar);
    const [form, setForm] = useState<PlayerProfile>(profile ?? {
        alias: '', goal: 'fuerza', timezone: browserTimezone(), unit: 'kg',
    });
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<Record<string, string[]>>({});
    const [message, setMessage] = useState('');
    const [sessionExpired, setSessionExpired] = useState(false);

    async function save(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setErrors({});
        setMessage('');
        setSessionExpired(false);
        try {
            await gameRequest<SavedProfile>('/juego/perfil', 'PUT', form);
            router.visit('/jugar', { replace: true, preserveState: false });
        } catch (error) {
            if (error instanceof GameError) {
                setErrors(error.errors);
                setMessage(error.message);
                setSessionExpired(error.status === 401 || error.status === 419);
            } else {
                setMessage('No se pudo confirmar el guardado. Revisa tu conexión e inténtalo otra vez.');
            }
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="qb-shell">
            <Head title={editing ? 'Tu perfil' : showAvatar ? 'Tu avatar' : 'Tu partida'} />
            <header className="qb-header">
                <Link href="/" className="qb-brand"><span className="qb-logo"><Dumbbell size={22}/></span><span>Quest<span className="qb-accent">Body</span></span></Link>
                <Link href={logout()} as="button" className="qb-text-button"><LogOut size={17}/> Salir</Link>
            </header>
            <main className="qb-onboarding">
                <aside className="qb-aside">
                    <div className="qb-mark"><Shield size={42} strokeWidth={1.4}/></div>
                    <h1>Tu entrenamiento.<br/>Tu evolución.</h1>
                    <p>Completa misiones reales y construye tu personaje a tu ritmo.</p>
                    <ol className="qb-steps">
                        {([{id:'profile',label:'Perfil de jugador'}, {id:'avatar',label:'Crear avatar'}, {id:'today',label:'Primera misión'}] as const).map((item, i) => {
                            const current = editing ? 'profile' : showAvatar ? 'avatar' : step;
                            const complete = (step === 'avatar' && i === 0) || (step === 'today' && i < 2);
                            return <li key={item.id} aria-current={current === item.id ? 'step' : undefined} className={current === item.id ? 'qb-step-current' : ''}>
                                <span className="qb-step-dot">{complete ? <Check size={15}/> : i+1}</span>{item.label}
                            </li>;
                        })}
                    </ol>
                </aside>
                <section className="qb-panel">
                    {editing ? <>
                        <div className="qb-panel-heading"><UserRound size={20}/><span>Perfil de jugador</span></div>
                        <h2>Crea tu identidad</h2>
                        <p className="qb-muted">Elige cómo quieres que te conozcan y configura tu jornada.</p>
                        <form className="qb-form" onSubmit={save}>
                            <label htmlFor="alias">Alias</label>
                            <input id="alias" name="alias" value={form.alias} placeholder="Ej. IronWolf" required minLength={2} maxLength={30} onChange={(e) => setForm({...form,alias:e.target.value})}/>
                            {errors.alias && <p className="qb-error">{errors.alias[0]}</p>}
                            <fieldset>
                                <legend>Objetivo principal</legend>
                                <div className="qb-goals">
                                    {goals.map(({key,label,detail,icon:Icon}) => <label key={key} className={`qb-goal ${form.goal === key ? 'qb-chosen' : ''}`}>
                                        <input type="radio" name="goal" value={key} checked={form.goal===key} onChange={() => setForm({...form,goal:key as Goal})}/>
                                        <Icon size={22}/><strong>{label}</strong><small>{detail}</small>
                                    </label>)}
                                </div>
                                {errors.goal && <p className="qb-error">{errors.goal[0]}</p>}
                            </fieldset>
                            <div className="qb-field-row">
                                <div><label htmlFor="unit">Unidad de peso</label><select id="unit" value={form.unit} onChange={(e) => setForm({...form,unit:e.target.value as PlayerProfile['unit']})}><option value="kg">Kilogramos (kg)</option><option value="lb">Libras (lb)</option></select>{errors.unit && <p className="qb-error">{errors.unit[0]}</p>}</div>
                                <div><label htmlFor="timezone">Zona horaria</label><input id="timezone" value={form.timezone} required list="timezones" onChange={(e) => setForm({...form,timezone:e.target.value})} /><datalist id="timezones">{Array.from(new Set([browserTimezone(),'America/Tijuana','America/Mexico_City','UTC',...(typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [])])).map((zone) => <option key={zone} value={zone}/>)}</datalist>{errors.timezone && <p className="qb-error">{errors.timezone[0]}</p>}</div>
                            </div>
                            <p className="qb-hint">Tu misión se renovará a medianoche según tu zona horaria.</p>
                            {message && <div role="alert" className="qb-alert">{message} {sessionExpired && <button type="button" onClick={() => window.location.reload()}>Recargar</button>}</div>}
                            <button className="qb-primary" disabled={busy} type="submit">{busy ? 'Guardando…' : 'Guardar perfil'}<ArrowRight size={20}/></button>
                            {profile && <button type="button" className="qb-text-button" onClick={() => {setForm(profile); setEditing(false);}}>Cancelar</button>}
                        </form>
                    </> : showAvatar ? (
                        <AvatarEditor catalog={avatarCatalog} avatar={appearance}
                            onSaved={() => router.visit('/jugar', { replace: true, preserveState: false })}
                            onBack={() => { if (avatar) setEditingAvatar(false); else setEditing(true); }} />
                    ) : <>
                        <div className="qb-panel-heading"><Check size={20}/><span>Personaje creado</span></div>
                        <h2>Bienvenido, {profile?.alias}.</h2>
                        {appearance && <AvatarViewer catalog={avatarCatalog} selection={appearance} celebration={celebration}
                            fallback={<AvatarPortrait catalog={avatarCatalog} selection={appearance}/>}/>}
                        {appearance?.wrist_item_code === 'violet_wraps' && <p className="qb-equipped-label"><Check size={15}/> Vendas violetas equipadas</p>}
                        <div className="qb-character-actions">
                            <button type="button" className="qb-secondary" onClick={() => setEditingAvatar(true)}>Editar avatar</button>
                            <button type="button" className="qb-text-button" onClick={() => setEditing(true)}>Editar perfil</button>
                        </div>
                        <nav className="qb-game-tabs" aria-label="Secciones del juego">
                            {([{ key: 'today', label: 'Hoy', icon: Dumbbell }, { key: 'training', label: 'Entrenar', icon: CalendarDays }, { key: 'inventory', label: 'Inventario', icon: Backpack }, { key: 'progress', label: 'Progreso', icon: Trophy }] as const).map(({ key, label, icon: Icon }) => (
                                <button type="button" key={key} aria-pressed={activeTab === key} onClick={() => { playGameSound('select'); setActiveTab(key); }}
                                    className={activeTab === key ? 'qb-game-tab-active' : ''}><Icon size={19}/>{label}</button>
                            ))}
                        </nav>
                        <ProgressHud progress={progress} notice={xpNotice}/>
                        <div hidden={activeTab !== 'today'}><TodayMission unit={profile?.unit ?? 'kg'} onProgress={updateProgress} onAppearance={setAppearance} revision={missionRevision} onUpdated={(reward) => { if (reward) setCelebration(Date.now()); }} /></div>
                        <div hidden={activeTab !== 'today' && activeTab !== 'training'}><Training mode={activeTab === 'today' ? 'today' : 'training'} visible={activeTab === 'today' || activeTab === 'training'} unit={profile?.unit ?? 'kg'} onProgress={updateProgress}/></div>
                        <PlayerCollection view={activeTab === 'training' ? 'today' : activeTab} revision={collectionVersion} onAppearance={setAppearance} onProgress={updateFromHistory}/>
                    </>}
                </section>
            </main>
        </div>
    );
}
