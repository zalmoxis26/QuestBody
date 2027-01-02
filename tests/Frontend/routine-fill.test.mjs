import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseGroup, fillRoutineGroup, previousRoutine } from '../../resources/js/game/routine-fill.ts';

const item = (code, muscle_group, category = 'strength') => ({ code, name: code, muscle_group, category });
const chest = ['bench_press', 'incline_press', 'pec_deck', 'chest_press', 'qb-cruces-en-polea-alta', 'qb-flexiones-clasicas']
    .map(code => item(code, 'Pecho, tríceps'));
const arms = [
    item('dumbbell_curl', 'Bíceps'), item('triceps_pushdown', 'Tríceps'),
    item('hammer_curl', 'Bíceps, antebrazo'), item('overhead_triceps', 'Tríceps'),
    item('preacher_curl', 'Bíceps'), item('qb-extension-de-triceps-en-maquina', 'Tríceps'),
];
const catalog = [...arms, ...chest, item('walking', 'Cuerpo completo', 'cardio')].reverse();

test('a group adds four ordered suggestions or fills up to six without duplicates', () => {
    const first = fillRoutineGroup(catalog, [], 'Brazos', 4);
    assert.deepEqual(first.added, arms.slice(0, 4).map(e => e.code));
    const repeat = fillRoutineGroup(catalog, first.codes, 'Brazos', 4);
    assert.deepEqual(repeat.added, []);
    const six = fillRoutineGroup(catalog, first.codes, 'Brazos', 6);
    assert.equal(six.added.length, 2);
    assert.equal(new Set(six.codes).size, 6);
});

test('a second group preserves existing order and respects the ten-exercise day limit', () => {
    const selected = fillRoutineGroup(catalog, ['walking'], 'Pecho', 6).codes;
    const mixed = fillRoutineGroup(catalog, selected, 'Brazos', 6);
    assert.equal(mixed.codes.length, 10);
    assert.deepEqual(mixed.codes.slice(0, selected.length), selected);
    assert.equal(mixed.count, 3);
    assert.equal(mixed.limited, true);
    assert.deepEqual(fillRoutineGroup(catalog, mixed.codes, 'Brazos', 6).added, []);
});

test('missing suggestions use only matching visible catalog alternatives', () => {
    const custom = item('mine', 'Brazos');
    const result = fillRoutineGroup([custom, ...chest], [], 'Brazos', 6);
    assert.deepEqual(result.codes, ['mine']);
    assert.equal(result.limited, false);
    assert.equal(exerciseGroup(item('ride', 'Piernas', 'cardio')), 'Cardio');
    assert.equal(exerciseGroup(chest[0]), 'Pecho');
});

test('reuse only the latest earlier workout for the group, in its original order, then complete defaults', () => {
    const history = [
        { date: '2027-01-09', codes: ['overhead_triceps'] },
        { date: '2027-01-08', codes: ['bench_press'] },
        { date: '2027-01-06', codes: ['preacher_curl', 'hammer_curl', 'bench_press', 'preacher_curl', 'not-visible'] },
        { date: '2027-01-04', codes: ['qb-extension-de-triceps-en-maquina'] },
    ];
    const last = previousRoutine(catalog, 'Brazos', '2027-01-09', history, []);
    assert.deepEqual(last, { source: 'history', date: '2027-01-06', codes: ['preacher_curl', 'hammer_curl'] });
    assert.deepEqual(fillRoutineGroup(catalog, [], 'Brazos', 4, last.codes).codes,
        ['preacher_curl', 'hammer_curl', 'dumbbell_curl', 'triceps_pushdown']);
    assert.deepEqual(fillRoutineGroup(catalog, ['hammer_curl'], 'Brazos', 4, last.codes).codes,
        ['hammer_curl', 'preacher_curl', 'dumbbell_curl', 'triceps_pushdown']);
    assert.equal(previousRoutine(catalog, 'Brazos', '2027-01-06', history, []).date, '2027-01-04');
});

test('an earlier custom planned day is a fallback, and missing history uses defaults', () => {
    const planned = [
        { date: '2027-01-08', codes: ['hammer_curl', 'preacher_curl'] },
        { date: '2027-01-10', codes: ['triceps_pushdown'] },
    ];
    assert.deepEqual(previousRoutine(catalog, 'Brazos', '2027-01-09', [], planned),
        { source: 'plan', date: '2027-01-08', codes: ['hammer_curl', 'preacher_curl'] });
    assert.equal(previousRoutine(catalog, 'Pecho', '2027-01-09', [], planned), null);
    assert.equal(previousRoutine(catalog, 'Brazos', '2027-01-08', [], planned), null);
    const historical = [{ date: '2026-12-28', codes: ['overhead_triceps'] }];
    assert.equal(previousRoutine(catalog, 'Brazos', '2027-01-09', historical, planned).source, 'history');
    assert.equal(fillRoutineGroup(catalog, [], 'Pecho', 6).codes.length, 6);
});
