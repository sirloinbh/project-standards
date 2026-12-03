// Tests for packages/goal-levels (ADR-0032). All numbers are made up; real goal values never enter this repo.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CURVES, DEFAULT_SCHEDULE, LAST_LEVEL, baselineOf, curveRate, finalOf, holdRate, isLate, levelBlocks, levelDates, levelRate, levelTargets,
  milestoneRate, progress, reached, replan, roundToUnit, statusOf,
} from '../../packages/goal-levels/index.mjs';

const up = (curve, baseline, final, unit) => ({ curve, direction: 'up', baseline, final, unit });

test('progress is 0 at Lv0 and 1 at Lv11 and grows every level for each curve', () => {
  for (const curve of ['log', 'linear', 'exponential']) {
    assert.equal(progress(curve, 0), 0);
    assert.ok(Math.abs(progress(curve, LAST_LEVEL) - 1) < 1e-12, curve);
    for (let n = 1; n <= LAST_LEVEL; n++) assert.ok(progress(curve, n) > progress(curve, n - 1), `${curve} Lv${n}`);
  }
  assert.ok(progress('log', 1) > progress('linear', 1), 'log steps are big early');
  assert.ok(progress('exponential', 1) < progress('linear', 1), 'exponential steps are small early');
  assert.equal(progress('log', 1), Math.log(2) / Math.log(12));
  assert.throws(() => progress('geometric', 1), TypeError);
  assert.throws(() => progress('log', 12), RangeError);
  assert.throws(() => progress('log', 1.5), RangeError);
  assert.deepEqual(CURVES, ['log', 'linear', 'exponential', 'geometric', 'table']);
});

test('levelTargets rounds to the unit and keeps Lv0 and Lv11 exact', () => {
  assert.deepEqual(levelTargets(up('log', 100, 200, 5)), [100, 130, 145, 155, 165, 170, 180, 185, 190, 195, 195, 200]);
  assert.deepEqual(levelTargets(up('linear', 0, 110, 1)), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110]);
  assert.deepEqual(levelTargets(up('exponential', 0, 1000, 1)), [0, 3, 9, 18, 32, 54, 90, 148, 240, 387, 623, 1000]);
  assert.deepEqual(levelTargets(up('geometric', 10, 40, 0.1)), [10, 11.3, 12.9, 14.6, 16.6, 18.8, 21.3, 24.2, 27.4, 31.1, 35.3, 40]);
  // A final value off the unit grid stays exact at Lv11.
  const run = levelTargets(up('log', 12, 42.195, 5));
  assert.equal(run[0], 12);
  assert.equal(run[LAST_LEVEL], 42.195);
  assert.ok(run.slice(1, LAST_LEVEL).every((v) => v % 5 === 0));
});

test('levelTargets works for shrinking metrics and uses a table as written', () => {
  assert.deepEqual(levelTargets({ curve: 'log', direction: 'down', baseline: 30, final: 12, unit: 1 }), [30, 25, 22, 20, 18, 17, 16, 15, 14, 13, 13, 12]);
  const table = [0, 10, 20, 24, 28, 32, 36, 40, 44, 48, 51, 54];
  assert.deepEqual(levelTargets({ curve: 'table', direction: 'up', table }), table);
  assert.notEqual(levelTargets({ curve: 'table', direction: 'up', table }), table, 'returns a copy');
  assert.throws(() => levelTargets({ curve: 'table', direction: 'up', table: [1, 2] }), TypeError);
  assert.throws(() => levelTargets(up('geometric', 0, 40)), RangeError);
  assert.throws(() => levelTargets(up('cubic', 0, 1)), TypeError);
  assert.throws(() => levelTargets({ curve: 'log', direction: 'sideways', baseline: 0, final: 1 }), TypeError);
  assert.throws(() => levelTargets(up('log', 0, Number.NaN)), TypeError);
});

test('roundToUnit avoids float noise and rejects a bad unit', () => {
  assert.equal(roundToUnit(0.1 + 0.2, 0.1), 0.3);
  assert.equal(roundToUnit(12_345, 10_000), 10_000);
  assert.equal(roundToUnit(7.25, 0.5), 7.5);
  assert.equal(roundToUnit(0.15, 0.1), 0.2, 'a float midpoint rounds up like an exact one');
  assert.equal(roundToUnit(72.5, 5), 75);
  assert.equal(roundToUnit(3.14159), 3.14159, 'no unit means no rounding');
  assert.equal(roundToUnit(1.23456, 1e-7), 1.23456);
  assert.throws(() => roundToUnit(1, 0), RangeError);
  assert.throws(() => roundToUnit(1, -5), RangeError);
});

test('curveRate follows (actual - baseline) / (target - baseline) for both directions', () => {
  const grow = up('linear', 0, 110, 1);
  const targets = levelTargets(grow);
  assert.equal(curveRate(grow, targets, 2, 20), 1);
  assert.equal(curveRate(grow, targets, 2, 22), 1.1);
  assert.equal(curveRate(grow, targets, 2, 16), 0.8);
  assert.equal(curveRate(grow, targets, 0, 5), 1, 'Lv0 counts as reached once a value exists');

  const shrink = { curve: 'linear', direction: 'down', baseline: 30, final: 8, unit: 1 };
  const down = levelTargets(shrink); // Lv1 = 28
  assert.equal(curveRate(shrink, down, 1, 28), 1);
  assert.equal(curveRate(shrink, down, 1, 27), 1.5);
  assert.equal(curveRate(shrink, down, 1, 31), -0.5, 'moving the wrong way gives a negative rate');
});

test('curveRate does not divide by zero when a rounded target equals the baseline', () => {
  const flat = up('log', 100, 104, 5); // Lv1 rounds back to 100
  const targets = levelTargets(flat);
  assert.equal(targets[1], 100);
  assert.equal(curveRate(flat, targets, 1, 100), 1);
  assert.equal(curveRate(flat, targets, 1, 99), 0);
  const fall = { curve: 'log', direction: 'down', baseline: 100, final: 96, unit: 5 };
  assert.equal(curveRate(fall, levelTargets(fall), 1, 100), 1);
  assert.equal(curveRate(fall, levelTargets(fall), 1, 101), 0);
});

test('holdRate, milestoneRate, and levelRate', () => {
  assert.equal(holdRate({ min: 60, max: 62 }, 61), 1);
  assert.equal(holdRate({ min: 60, max: 62 }, 62), 1);
  assert.equal(holdRate({ min: 60, max: 62 }, 62.1), 0);
  assert.throws(() => holdRate({ min: 3, max: 1 }, 2), RangeError);

  const items = [{ level: 1, done: true }, { level: 1, done: false }, { level: 2, done: true }, { level: 3, done: true }];
  assert.equal(milestoneRate(items, 1), 0.5);
  assert.equal(milestoneRate(items, 2), 2 / 3, 'counts cumulatively: the Lv1 leftover still counts');
  assert.equal(milestoneRate(items, 0), null, 'no item due yet');
  assert.throws(() => milestoneRate([{ level: 0, done: true }], 1), RangeError);

  assert.equal(levelRate([1.2, 0.9, null, undefined]), 0.9);
  assert.equal(levelRate([null]), null);
});

test('statusOf uses the 110 / 100 / 80 % thresholds', () => {
  assert.equal(statusOf(1.1), 'over');
  assert.equal(statusOf(1.0999), 'met');
  assert.equal(statusOf(1), 'met');
  assert.equal(statusOf(0.8), 'partial');
  assert.equal(statusOf(0.7999), 'missed');
  assert.equal(statusOf(-1), 'missed');
  assert.equal(statusOf(0.1 + 0.7), 'partial', 'float noise just under a threshold still counts');
  assert.equal(reached('down', 4, 5), true);
});

test('levelDates gives Lv0 and 11 calendar years with exclusive ends', () => {
  const dates = levelDates();
  assert.equal(dates.length, 12);
  assert.deepEqual(dates[0], { level: 0, start: DEFAULT_SCHEDULE.lv0Start, end: '2027-01-01' });
  assert.deepEqual(dates[1], { level: 1, start: '2027-01-01', end: '2028-01-01' });
  assert.deepEqual(dates[11], { level: 11, start: '2037-01-01', end: '2038-01-01' });
  for (let n = 1; n < dates.length; n++) assert.equal(dates[n].start, dates[n - 1].end);
  assert.deepEqual(levelDates({ lv0Start: '2030-12-01', lv1Start: '2031-01-01' })[11].end, '2042-01-01');
  assert.throws(() => levelDates({ lv0Start: '2026-11-29', lv1Start: '2027-02-01' }), RangeError);
  assert.throws(() => levelDates({ lv0Start: '2027-01-01', lv1Start: '2027-01-01' }), RangeError);
  assert.throws(() => levelDates({ lv0Start: '2026-02-30', lv1Start: '2027-01-01' }), RangeError);
  assert.throws(() => levelDates({ lv0Start: '29/11/2026', lv1Start: '2027-01-01' }), TypeError);
});

test('levelBlocks splits a year into four 12-week plans and review weeks', () => {
  const blocks = levelBlocks({ start: '2028-01-01', end: '2029-01-01' }); // a leap year
  assert.deepEqual(blocks.map((b) => `${b.kind}${b.index}`), ['plan1', 'review1', 'plan2', 'review2', 'plan3', 'review3', 'plan4', 'review4']);
  assert.deepEqual(blocks[0], { kind: 'plan', index: 1, start: '2028-01-01', end: '2028-03-25' });
  assert.deepEqual(blocks[1], { kind: 'review', index: 1, start: '2028-03-25', end: '2028-04-01' });
  assert.equal(blocks[7].start, '2028-12-23');
  assert.equal(blocks[7].end, '2029-01-01', 'the days after week 52 belong to the last review week');
  for (let i = 1; i < blocks.length; i++) assert.equal(blocks[i].start, blocks[i - 1].end);
  const days = (b) => (Date.parse(b.end) - Date.parse(b.start)) / 86_400_000;
  assert.deepEqual(blocks.map(days), [84, 7, 84, 7, 84, 7, 84, 9]);
  assert.throws(() => levelBlocks({ start: '2028-01-01', end: '2028-06-01' }), RangeError);
  assert.throws(() => levelBlocks({ start: '2028-01-01', end: '2030-01-01' }), RangeError, 'two years is not one level');
  assert.throws(() => levelBlocks(levelDates()[0]), RangeError, 'Lv0 has no blocks');
  assert.equal(levelBlocks(levelDates()[1]).length, 8);
});

test('isLate compares with the exclusive end date', () => {
  assert.equal(isLate('2027-12-31', '2028-01-01'), false);
  assert.equal(isLate('2028-01-01', '2028-01-01'), true);
});

test('replan keeps the final goal and the curve shape from the actual value', () => {
  const metric = up('linear', 0, 110, 1);
  const targets = levelTargets(metric);
  const ahead = replan(metric, targets, 3, 50); // 50 at Lv3, where the target was 30
  assert.deepEqual(ahead, [0, 10, 20, 30, 58, 65, 73, 80, 88, 95, 103, 110]);
  const behind = replan(metric, targets, 3, 20);
  assert.equal(behind[3], 30, 'levels up to k keep their targets');
  assert.ok(behind[4] - 20 > targets[4] - targets[3], 'falling behind makes the remaining steps bigger');
  assert.equal(behind[LAST_LEVEL], 110);

  const geo = up('geometric', 10, 40, 0.1);
  assert.deepEqual(replan(geo, levelTargets(geo), 5, 25), [10, 11.3, 12.9, 14.6, 16.6, 18.8, 27, 29.2, 31.6, 34.2, 37, 40]);
  assert.throws(() => replan(geo, levelTargets(geo), 5, 0), RangeError);

  const log = up('log', 100, 200, 5);
  const fromZero = replan(log, levelTargets(log), 0, 100);
  assert.deepEqual(fromZero, levelTargets(log), 're-planning from the baseline at Lv0 changes nothing');

  assert.throws(() => replan(metric, targets, 11, 110), RangeError, 'nothing is left to re-plan at Lv11');
  assert.throws(() => replan({ curve: 'table', direction: 'up', table: targets }, targets, 2, 5), TypeError);
  assert.throws(() => replan(metric, targets.slice(1), 2, 5), TypeError);
});

// Gaps the mutation pilot found (#1340): each assertion below kills a mutant that the earlier tests let survive.
test('a geometric metric with a final value of 0 is rejected like one with a baseline of 0', () => {
  assert.throws(() => levelTargets(up('geometric', 10, 0)), RangeError);
});

test('holdRate counts both edges of the band as inside', () => {
  assert.equal(holdRate({ min: 60, max: 62 }, 60), 1);
  assert.equal(holdRate({ min: 60, max: 62 }, 59.9), 0);
});

test('baselineOf and finalOf read a curve metric by its fields and a table metric by Lv0 and Lv11', () => {
  assert.equal(baselineOf(up('linear', 10, 40)), 10);
  assert.equal(finalOf(up('linear', 10, 40)), 40);
  const table = { curve: 'table', direction: 'up', table: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
  assert.equal(baselineOf(table), 1);
  assert.equal(finalOf(table), 12);
});
