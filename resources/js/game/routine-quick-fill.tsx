import { Activity, BicepsFlexed, Footprints, HeartPulse, MoveUp, PersonStanding, Plus, Shield, Sparkles, Waypoints, Zap } from 'lucide-react';
import { useState } from 'react';
import { fillRoutineGroup, groupCount, routineDayLimit, routineGroups } from './routine-fill';
import type { TrainingExercise } from './types';
import { playGameSound } from './game-sound';

const icons = {
    Pecho: Shield, Espalda: Waypoints, Brazos: BicepsFlexed, Piernas: Footprints,
    Hombros: MoveUp, Abdomen: Activity, Cardio: HeartPulse, Movilidad: PersonStanding, Agilidad: Zap,
};

export default function RoutineQuickFill({ catalog, codes, target, setTarget, change, disabled }: {
    catalog: TrainingExercise[]; codes: string[]; target: 4 | 6; setTarget: (target: 4 | 6) => void;
    change: (codes: string[]) => void; disabled: boolean;
}) {
    const [feedback, setFeedback] = useState<{ message: string; signature: string } | null>(null);
    const free = routineDayLimit - codes.length;
    const message = feedback?.signature === codes.join(',') ? feedback.message : '';
    return <div className="qb-quick-routine">
        <div className="qb-quick-heading">
            <div><Sparkles size={18}/><strong>Completar por grupo</strong></div>
            <span>{codes.length}/{routineDayLimit}</span>
        </div>
        <div className="qb-quick-size">
            <small>Ejercicios por grupo</small>
            <div role="group" aria-label="Cantidad por grupo">
                {([4, 6] as const).map(n => <button type="button" key={n} disabled={disabled} aria-pressed={target === n} onClick={() => {
                    playGameSound('tick'); setTarget(n); setFeedback(null);
                }}>{n}</button>)}
            </div>
        </div>
        <div className="qb-quick-groups" role="group" aria-label="Agregar grupo de ejercicios">
            {routineGroups.map(group => {
                const Icon = icons[group];
                const count = groupCount(catalog, codes, group);
                const result = fillRoutineGroup(catalog, codes, group, target);
                const complete = count >= target;
                return <button type="button" key={group} data-complete={complete} disabled={disabled || complete || !result.added.length}
                    aria-label={group + ', ' + count + ' seleccionados' + (result.added.length ? ', agregar ' + result.added.length : '')}
                    onClick={() => {
                        if (!result.added.length) return;
                        playGameSound('add'); change(result.codes);
                        setFeedback({
                            signature: result.codes.join(','),
                            message: '+' + result.added.length + ' · ' + group + ': ' + result.count + '/' + target + ' ejercicios' +
                                (result.limited ? ' · Día completo.' : result.count < target ? ' · No hay más ejercicios disponibles.' : '.'),
                        });
                    }}>
                    <Icon size={20}/><strong>{group}</strong>
                    <small>{complete ? 'Listo · ' + count : result.added.length ? '+' + result.added.length + ' ejercicios' : count ? count + ' seleccionados' : free <= 0 ? 'Sin espacio' : 'Sin catálogo'}</small>
                    {result.added.length > 0 && <Plus className="qb-quick-plus" size={13}/>}
                </button>;
            })}
        </div>
        <p role="status">{message || (free <= 0 ? 'Llegaste a 10 ejercicios. Quita alguno para agregar más.' : 'Toca un grupo y revisa los ejercicios sugeridos abajo.')}</p>
    </div>;
}
