import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowRight, Dumbbell, Shield, Target, Trophy, Zap } from 'lucide-react';
import { login, register, game } from '@/routes';

export default function Welcome() {
    const { auth } = usePage().props;
    return <div className="qb-shell qb-landing">
        <Head title="Entrena. Evoluciona."/>
        <header className="qb-header"><Link href="/" className="qb-brand"><span className="qb-logo"><Dumbbell size={22}/></span><span>Quest<span className="qb-accent">Body</span></span></Link><Link className="qb-text-button" href={auth.user ? game() : login()}>{auth.user ? 'Mi partida' : 'Iniciar sesión'}</Link></header>
        <main className="qb-hero">
            <div>
                <div className="qb-panel-heading"><Zap size={20}/> RPG DE ENTRENAMIENTO</div>
                <h1>El verdadero<br/>nivel está<br/><span>en ti.</span></h1>
                <p>Convierte tu actividad física en misiones, experiencia y recompensas para tu avatar. Cada entrenamiento forma parte de tu aventura.</p>
                <Link className="qb-primary" href={auth.user ? game() : register()}>{auth.user ? 'Continuar partida' : 'Crear mi personaje'}<ArrowRight size={22}/></Link>
            </div>
            <div className="qb-hero-art" aria-label="Concepto de escudo de QuestBody">
                <div className="qb-ring qb-ring-outer"/><div className="qb-ring qb-ring-inner"/>
                <div className="qb-emblem"><Shield size={140} strokeWidth={1}/><Dumbbell size={58} strokeWidth={1.6}/></div>
                <div className="qb-feature qb-feature-top"><Target size={23}/> Misiones</div>
                <div className="qb-feature qb-feature-bottom"><Trophy size={23}/> Recompensas</div>
            </div>
        </main>
        <footer className="qb-footer"><span>QuestBody</span><span>Entrena a tu ritmo.</span></footer>
    </div>;
}
