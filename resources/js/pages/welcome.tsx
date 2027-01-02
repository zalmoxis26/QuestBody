import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowRight, ChevronRight, Dumbbell, Pause, Play, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { login, register, game } from '@/routes';
import HeroWeight from '../game/hero-weight';
import '../../css/landing.css';

const messages = [
    'La primera serie empieza con la decisión de volver.',
    'A tu ritmo también se llega lejos.',
    'Cada repetición cuenta. Cada pausa también.',
    'Compara tu progreso con tu propio punto de partida.',
    'Un día de descanso también es parte del plan.',
    'Hoy puedes empezar con un solo ejercicio.',
];

export default function Welcome() {
    const { auth } = usePage().props;
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    useEffect(() => {
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const sync = () => setPaused(motion.matches);
        sync();
        motion.addEventListener('change', sync);
        return () => motion.removeEventListener('change', sync);
    }, []);
    useEffect(() => {
        if (paused) return;
        const timer = window.setTimeout(() => setIndex(i => (i + 1) % messages.length), 7000);
        return () => window.clearTimeout(timer);
    }, [paused, index]);
    return <div className="qb-shell ql-home" data-paused={paused}>
        <Head title="Entrena. Evoluciona."/>
        <header className="qb-header">
            <Link href="/" className="qb-brand"><span className="qb-logo"><Dumbbell size={22}/></span><span>Quest<span className="qb-accent">Body</span></span></Link>
            <Link className="ql-account" href={auth.user ? game() : login()}>{auth.user ? 'Mi partida' : 'Iniciar sesión'} <ChevronRight size={16}/></Link>
        </header>
        <main className="ql-main">
            <HeroWeight/>
            <div className="ql-copy">
                <div className="ql-kicker"><Zap size={16} fill="currentColor"/> RPG de entrenamiento</div>
                <h1>Tu esfuerzo<br/><em>sube de nivel.</em></h1>
                <p>Arma tu rutina, registra tus series y desbloquea equipo para tu avatar.</p>
                <Link className="qb-primary" href={auth.user ? game() : register()}>{auth.user ? 'Continuar partida' : 'Crear mi personaje'}<ArrowRight size={23}/></Link>
            </div>
            <section className="ql-messages" aria-label="Motivación">
                <div className="ql-quote">
                    <p key={index}>{messages[index]}</p>
                    <div className="ql-steps" aria-hidden="true">{messages.map((message,i) => <i key={message} data-active={i === index}/>)}</div>
                </div>
                <button type="button" aria-label={paused ? 'Reanudar animación y mensajes' : 'Pausar animación y mensajes'} onClick={() => setPaused(!paused)}>{paused ? <Play size={16}/> : <Pause size={16}/>}</button>
                <button type="button" aria-label="Siguiente mensaje" onClick={() => setIndex((index + 1) % messages.length)}><ChevronRight size={19}/></button>
            </section>
        </main>
    </div>;
}
