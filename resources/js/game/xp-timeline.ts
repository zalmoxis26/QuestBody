import type { PlayerProgress } from './types';

export type XpGain = {
    id: number; before: PlayerProgress; after: PlayerProgress; delta: number;
    label: string; mission: boolean; purchase?: boolean; unlocks: string[];
};

// Normally both snapshots come directly from Laravel. Rebuild only the starting
// meter if a background refresh already returned the new balance.
export function startingProgress(previous: PlayerProgress | null, after: PlayerProgress, delta: number): PlayerProgress {
    const total = Math.max(0, after.total_xp - delta);
    if (previous?.total_xp === total) return previous;
    let level = 1, cost = 100, xp = total;
    while (level < 50 && xp >= cost) {
        xp -= cost;
        level++;
        cost += 50;
    }
    return { ...after, total_xp: total, level, level_xp: level === 50 ? cost : xp, next_level_cost: cost };
}

export function xpFrame(gain: XpGain, elapsed: number) {
    const { before, after, delta } = gain;
    let progress = before;
    let earned = 0;
    const duration = 470 + Math.min(780, delta * 13);
    while (earned < delta) {
        const start = progress.level_xp;
        const crossing = progress.level < after.level;
        const count = crossing ? progress.next_level_cost - start : delta - earned;
        const span = Math.max(310, duration * count / delta);
        const ratio = Math.min(1, Math.max(0, elapsed / span));
        const points = Math.floor(count * ratio);
        const full = crossing && ratio === 1;
        if (ratio < 1 || (full && elapsed < span + 230)) {
            return {
                progress: { ...progress, total_xp: before.total_xp + earned + points,
                    level_xp: progress.level === 50 ? start : start + points },
                earned: earned + points, start, full, done: false,
            };
        }
        if (!crossing) break;
        elapsed -= span + 230;
        earned += count;
        const level = progress.level + 1;
        progress = level === after.level
            ? { ...after, level_xp: level === 50 ? after.next_level_cost : 0 }
            : { ...progress, level, level_xp: 0, next_level_cost: progress.next_level_cost + 50 };
    }
    return { progress: after, earned: delta, start: progress.level_xp, full: false, done: true };
}
