import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseGroup, fillRoutineGroup } from '../../resources/js/game/routine-fill.ts';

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
