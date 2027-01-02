import { Head, Link, router } from '@inertiajs/react';
import { ArrowRight, Backpack, CalendarDays, Check, ChevronDown, Dumbbell, HeartPulse, LogOut, Shield, Trophy, UserRound, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { gearFor } from '@/game/gear';
import '../../../css/gear.css';
import AvatarEditor, { AvatarPortrait } from '@/game/avatar-editor';
import AvatarViewer from '@/game/avatar-viewer';
import TodayMission from '@/game/today-mission';
import PlayerCollection, { type Page } from '@/game/player-collection';
import { Journal, useJournalState, WorkoutBar } from '@/game/journal';
import Training from '@/game/training';
import { FramePortrait, frameStyle } from '@/game/frame-art';
import type { InventoryTab } from '@/game/wardrobe';
import GymMode from '@/game/gym-mode';
import NotificationBell, { type Notice } from '@/game/notification-bell';
import ProgressHud, { type Celebrate, type XpNotice } from '@/game/progress-hud';
import { startingProgress, type XpGain } from '@/game/xp-timeline';
import { MedalDetail } from '@/game/medal-gallery';
import MedalCelebration from '@/game/medal-celebration';
import { playGameSound, playMedalSound, prepareGameSound } from '@/game/game-sound';
import { GameError, gameRequest } from '@/game/http';
import type { AvatarAppearance, AvatarCatalog, GameStep, Goal, PlayerProfile, PlayerProgress, ProgressHandler, SavedProfile } from '@/game/types';
import { logout } from '@/routes';
import '../../../css/game-board.css';
import '../../../css/training-hub.css';
import '../../../css/notifications.css';
import '../../../css/medals.css';
import '../../../css/gym-mode.css';
import '../../../css/wardrobe.css';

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
    const [gym, setGym] = useState(false);
    const [selectedMedal, setSelectedMedal] = useState<string | null>(null);
    const [shop, setShop] = useState<InventoryTab>('Rangos');
    const [page, setPage] = useState<Page>('Medallas');
    const [activeTab, setActiveTab] = useState<'today' | 'training' | 'inventory' | 'progress'>('today');
    const [celebration, setCelebration] = useState(0);
    const [collectionVersion, setCollectionVersion] = useState(0);
    const [appearance, setAppearance] = useState(avatar);
    const [progress, setProgress] = useState<PlayerProgress | null>(null);
    const previousProgress = useRef<PlayerProgress | null>(null);
    const noticeCounter = useRef(0);
    const [xpNotice, setXpNotice] = useState<XpNotice | null>(null);
    const [gains, setGains] = useState<XpGain[]>([]);
    const [gymMeter, setGymMeter] = useState<HTMLDivElement | null>(null);
    const finishGain = useCallback((id: number) => {
        setGains(queue => queue[0]?.id === id ? queue.slice(1) : queue);
    }, []);
    const [missionRevision, setMissionRevision] = useState(0);
    const [showCharacter, setShowCharacter] = useState(false);
    const [dailyCodes, setDailyCodes] = useState<string[]>([]);
    const refreshMissions = useCallback(() => setMissionRevision((value) => value + 1), []);
    const celebrate = useCallback<Celebrate>((effect, label, detail) => {
        setXpNotice({ id: ++noticeCounter.current, delta: 0, label, unlocks: [], effect, detail });
        playGameSound(effect);
        if (effect !== 'bell') setCelebration(Date.now());
    }, []);
    useEffect(() => {
        document.addEventListener('pointerdown', prepareGameSound);
        document.addEventListener('keydown', prepareGameSound);
        return () => {
            document.removeEventListener('pointerdown', prepareGameSound);
            document.removeEventListener('keydown', prepareGameSound);
        };
    }, []);
    const updateProgress = useCallback<ProgressHandler>((next, delta = 0, unlocks = [], action) => {
        const previous = previousProgress.current;
        previousProgress.current = next;
        setProgress(next);
        if (!action && !delta) return;
        const id = ++noticeCounter.current;
        const label = action === 'edit' || action === 'remove' || delta < 0 ? 'Registro corregido'
            : action === 'purchase' ? '¡Compra recompensada!' : action === 'mission' ? '¡Misión completada!' : action === 'set' ? '¡Buen avance!' : '¡Actividad registrada!';
        if (delta > 0) {
            const before = startingProgress(previous, next, delta);
            setXpNotice(null);
            setGains(queue => [...queue, { id, before, after: next, delta, label, mission: action === 'mission', purchase: action === 'purchase', unlocks }]);
            if (next.level > before.level || action === 'mission') setCelebration(Date.now());
        } else {
            if (delta < 0) setGains([]);
            setXpNotice({ id, delta, label, unlocks });
            playGameSound(action === 'remove' || delta < 0 ? 'remove' : unlocks.length ? 'medal' : action === 'set' ? 'set' : 'save');
        }
        setCollectionVersion((value) => value + 1);
    }, []);
    const updateFromHistory = useCallback<ProgressHandler>((next, delta, unlocks, action) => {
        updateProgress(next, delta, unlocks, action);
        if (action === 'edit' || action === 'remove') refreshMissions();
    }, [updateProgress, refreshMissions]);
    function switchTab(tab: typeof activeTab) {
        playGameSound('navigate');
        setXpNotice(null);
        setActiveTab(tab);
        setShowCharacter(false);
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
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

    const playing = !editing && !showAvatar;
    const journal = useJournalState(playing, collectionVersion + missionRevision);
    const gymVisible = playing && gym;
    function openGym() {
        setGym(true);
        playGameSound('open');
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
    function closeGym() {
        setGym(false);
        refreshMissions();
        void journal.refresh();
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
    const detail = journal.report?.medals.find(m => m.code === selectedMedal);
    function inspectMedal(code: string) {
        const medal = journal.report?.medals.find(m => m.code === code);
        if (!medal) return;
        if (medal.tier) playMedalSound(medal.tier);
        else playGameSound('open');
        setSelectedMedal(code);
    }
    function visitNotice(item: Notice) {
        if (item.target === 'today') {
            switchTab('today');
            if (item.exercise) journal.goToMission(item.exercise);
        } else if (item.target === 'gifts') {
            setShop(item.kind === 'welcome' ? 'Títulos' : 'Marcos');
            switchTab('inventory');
            playGameSound(item.kind === 'welcome' ? 'welcome' : 'aurora');
        } else {
            setPage(item.target === 'quests' ? 'Retos' : item.target === 'medals' ? 'Medallas' : 'Rendimiento');
            switchTab('progress');
            if (item.target === 'medals') inspectMedal(item.id.split(':')[1]);
        }
    }
    const equipped = journal.report?.adventure.items.filter(item => item.equipped);
    const questCount = journal.report?.adventure.quests.filter(q => !q.claimed && q.current >= q.target).length ?? 0;
    const frame = equipped?.find(item => item.slot === 'frame')?.code;
    const title = equipped?.find(item => item.slot === 'title')?.name;

    return (
        <div style={frameStyle(frame)} data-frame={frame} className={playing ? 'qb-shell qb-playing' : 'qb-shell'}>
            <Head title={editing ? 'Tu perfil' : showAvatar ? 'Tu avatar' : 'Tu partida'} />
            <header className="qb-header" hidden={gymVisible}>
                <Link href="/" className="qb-brand"><span className="qb-logo"><Dumbbell size={22}/></span><span>Quest<span className="qb-accent">Body</span></span></Link>
                {playing && <NotificationBell report={journal.report} refresh={journal.refresh} navigate={visitNotice}
                    celebrate={celebrate} alias={form.alias} timezone={form.timezone}/>}
                {playing && (
                    <button type="button" className="qb-profile-trigger" aria-label={showCharacter ? 'Ocultar mi avatar' : 'Mi avatar'}
                        aria-expanded={showCharacter} aria-controls="qb-character-sheet"
                        onClick={() => { playGameSound(showCharacter ? 'close' : 'open'); setShowCharacter(!showCharacter); }}>
                        {appearance && <FramePortrait code={frame}><AvatarPortrait catalog={avatarCatalog} selection={appearance}/></FramePortrait>}
                        <span>{showCharacter ? 'Ocultar' : 'Mi avatar'}</span><ChevronDown size={17}/>
                    </button>
                )}
                <Link href={logout()} as="button" className="qb-text-button" aria-label="Salir"><LogOut size={17}/> <span>Salir</span></Link>
            </header>
            <main className="qb-onboarding" hidden={gymVisible}>
                {!playing && <aside className="qb-aside">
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
                </aside>}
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
                        <aside className={'qb-player' + (showCharacter ? ' qb-show-player' : '')}>
                            <div id="qb-character-sheet">
                                <div className="qb-player-desktop"><span className="qb-kicker">Mi personaje</span><h2>{profile?.alias}</h2>{title && <strong className="qh-title">{title}</strong>}</div>
                                {appearance && !gymVisible && <AvatarViewer frame={frame} catalog={avatarCatalog} selection={appearance} celebration={celebration}
                                    fallback={<AvatarPortrait catalog={avatarCatalog} selection={appearance}/>}/>}
                                {gearFor(appearance?.wrist_item_code) && <p className="qb-equipped-label"><Check size={15}/> {gearFor(appearance?.wrist_item_code)?.name} · Equipado</p>}
                                <div className="qb-character-actions">
                                    <button type="button" className="qb-secondary" onClick={() => {playGameSound('select'); setEditingAvatar(true);}}>Editar avatar</button>
                                    <button type="button" className="qb-text-button" onClick={() => {playGameSound('select'); setEditing(true);}}>Editar perfil</button>
                                </div>
                            </div>
                        </aside>
                        <Journal.Provider value={journal}><div className="qb-play-area">
                            <nav className="qb-game-tabs" aria-label="Secciones del juego">
                                {([{ key: 'today', label: 'Hoy', icon: Dumbbell }, { key: 'training', label: 'Entrenar', icon: CalendarDays }, { key: 'inventory', label: 'Inventario', icon: Backpack }, { key: 'progress', label: 'Progreso', icon: Trophy }] as const).map(({ key, label, icon: Icon }) => (
                                    <button type="button" key={key} aria-pressed={activeTab === key} onClick={() => switchTab(key)}
                                        className={activeTab === key ? 'qb-game-tab-active' : ''}><Icon size={19}/>{label}</button>
                                ))}
                            </nav>
                            <ProgressHud progress={progress} notice={xpNotice} gain={gains[0]} queued={gains.length > 1}
                                finish={finishGain} gymMeter={gymMeter}/>
                            {journal.error && <div role="alert" className="qb-alert">No pudimos sincronizar el panel. <button type="button" onClick={() => void journal.refresh()}>Actualizar</button></div>}
                            <WorkoutBar onGym={openGym} visible={!gymVisible && (activeTab === 'today' || activeTab === 'training')} onLocate={() => switchTab('today')}/>
                            <div hidden={activeTab !== 'today'}><TodayMission unit={profile?.unit ?? 'kg'} onProgress={updateProgress} onAppearance={setAppearance} revision={missionRevision} onCodes={setDailyCodes} onPlan={() => switchTab('training')} /></div>
                            <div hidden={activeTab !== 'today' && activeTab !== 'training'}><Training celebrate={celebrate} goal={profile?.goal ?? 'fuerza'} mode={activeTab === 'today' ? 'today' : 'training'} visible={!gymVisible && (activeTab === 'today' || activeTab === 'training')} unit={profile?.unit ?? 'kg'} onProgress={updateProgress} onRoutineSaved={refreshMissions} dailyCodes={dailyCodes}/></div>
                            {activeTab === 'today' && journal.report && <button className="qh-shortcut" type="button" onClick={() => { setPage('Retos'); switchTab('progress'); }}>
                                <Trophy size={18}/><span>{questCount ? 'Recompensas disponibles · ' + questCount : 'Retos y jefe semanal'}</span>
                                <strong>{journal.report.adventure.coins} monedas</strong><ArrowRight size={16}/>
                            </button>}
                            <PlayerCollection portrait={appearance && <AvatarPortrait catalog={avatarCatalog} selection={appearance}/>} alias={form.alias} inspectMedal={inspectMedal} shop={shop} setShop={setShop} page={page} setPage={setPage} view={activeTab === 'training' ? 'today' : activeTab} revision={collectionVersion} onAppearance={setAppearance} onProgress={updateFromHistory}/>
                        </div></Journal.Provider>
                    </>}
                </section>
            </main>
            {gymVisible && <Journal.Provider value={journal}><GymMode unit={profile?.unit ?? 'kg'} meterRef={setGymMeter}
                onProgress={updateProgress} onExit={closeGym}/></Journal.Provider>}
            {playing && detail && <MedalDetail key={detail.code} medal={detail} close={() => setSelectedMedal(null)}/>}
            {playing && journal.report && <MedalCelebration paused={gymVisible || gains.length > 0} medals={journal.report.medals}
                delay={xpNotice?.effect === 'welcome' ? 3600 : xpNotice?.effect === 'aurora' ? 2350 : 1250}/>}
        </div>
    );
}
