import test from 'node:test';
import assert from 'node:assert/strict';
import { startingProgress, xpFrame } from '../../resources/js/game/xp-timeline.ts';

function meter(total_xp, level, level_xp) {
    return { total_xp, level, level_xp, next_level_cost: 50 * (level + 1) };
}

function playback(before, after) {
    const gain = { before, after, delta: after.total_xp - before.total_xp };
    const frames = [];
    for (let t = 0; t < 5000; t += 10) {
        const frame = xpFrame(gain, t);
        assert.equal(frame.progress.total_xp, before.total_xp + frame.earned);
        assert.ok(frame.earned >= (frames.at(-1)?.earned ?? 0));
        assert.ok(frame.progress.level_xp <= frame.progress.next_level_cost);
        frames.push(frame);
        if (frame.done) break;
    }
    assert.equal(frames.at(-1).done, true);
    assert.deepEqual(frames.at(-1).progress, after);
    assert.deepEqual(xpFrame(gain, Infinity).progress, after);
    return frames;
}

test('each point is counted for a normal set and an exact level boundary', () => {
    const set = playback(meter(60, 1, 60), meter(70, 1, 70));
    assert.equal(new Set(set.map(f => f.earned)).size, 11);
    const boundary = playback(meter(90, 1, 90), meter(100, 2, 0));
    assert.ok(boundary.some(f => f.full && f.progress.level_xp === 100));
});

test('a mission fills level 2 before applying the 5 remaining points to level 3', () => {
    const frames = playback(meter(195, 2, 95), meter(255, 3, 5));
    const full = frames.filter(f => f.full);
    assert.ok(full.length > 1);
    assert.ok(full.every(f => f.earned === 55 && f.progress.level_xp === 150));
    assert.equal(frames.find(f => f.progress.level === 3).progress.level_xp, 0);
    assert.equal(new Set(frames.map(f => f.earned)).size, 61);
});

test('level 50 stays full while total XP continues increasing', () => {
    playback(meter(63695, 49, 2495), meter(63705, 50, 2550));
    const frames = playback(meter(71000, 50, 2550), meter(71060, 50, 2550));
    assert.ok(frames.every(f => f.progress.level === 50 && f.progress.level_xp === 2550));
});

test('a refresh already containing the award does not change the starting balance', () => {
    const after = meter(255, 3, 5);
    assert.deepEqual(startingProgress(after, after, 60), meter(195, 2, 95));
    assert.deepEqual(startingProgress(null, after, 60), meter(195, 2, 95));
    playback(meter(0, 1, 0), meter(260, 3, 10));
});
