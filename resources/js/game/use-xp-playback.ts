import { useEffect, useState } from 'react';
import { playGameSound, playXpTick } from './game-sound';
import { xpFrame, type XpGain } from './xp-timeline';

export function useXpPlayback(gain: XpGain | undefined, queued: boolean, finish: (id: number) => void) {
    const [sample, setSample] = useState<{ id: number; frame: ReturnType<typeof xpFrame> }>();
    const frame = gain && (sample?.id === gain.id ? sample.frame : xpFrame(gain, 0));

    useEffect(() => {
        if (!gain) return;
        const reward = gain;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let start: number | undefined;
        let lastPoints = -1, lastTick = -100, level = reward.before.level, request = 0;
        function advance(now: number) {
            start ??= now;
            const skip = motion.matches || document.hidden;
            const next = xpFrame(reward, skip ? Infinity : now - start);
            const reached = next.progress.level + Number(next.full);
            if (!document.hidden) {
                if (reached > level) {
                    playGameSound('level');
                    level = reached;
                    lastTick = now;
                } else if (next.done && level === reward.before.level) {
                    playGameSound(reward.before.rank !== reward.after.rank ? 'promote' : reward.mission ? 'mission' : 'xp');
                } else if (!next.done && !next.full && next.earned > lastPoints && now - lastTick >= 85) {
                    playXpTick(next.earned / reward.delta);
                    lastTick = now;
                }
            }
            lastPoints = next.earned;
            setSample({ id: reward.id, frame: next });
            if (!next.done) request = requestAnimationFrame(advance);
        }
        request = requestAnimationFrame(advance);
        return () => cancelAnimationFrame(request);
    }, [gain]);

    useEffect(() => {
        if (!gain || !frame?.done) return;
        const delay = queued ? 90 : gain.after.level > gain.before.level || gain.mission || gain.purchase ? 1350 : 850;
        const timer = window.setTimeout(() => finish(gain.id), delay);
        return () => clearTimeout(timer);
    }, [gain, frame?.done, queued, finish]);
    return frame;
}
