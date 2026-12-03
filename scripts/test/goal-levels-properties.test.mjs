// Property-based tests for @sirloinbh/goal-levels (#1339): random inputs from a seeded generator, no dependency.
// A failure prints the seed and the case, so it can be replayed by setting CASES and SEED below.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LAST_LEVEL, levelBlocks, levelDates, levelRate, levelTargets, replan, roundToUnit, statusOf } from '../../packages/goal-levels/index.mjs';

const SEED = 20261203;
const CASES = 300;

/** mulberry32: a small seeded generator, so a run is repeatable. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs `check` on CASES random cases; the failing case is named in the error. */
function property(name, make, check) {
  test(`property: ${name}`, () => {
    const random = rng(SEED);
    for (let i = 0; i < CASES; i++) {
      const input = make(random);
      try {
        check(input);
      } catch (error) {
        error.message = `case ${i} (seed ${SEED}) ${JSON.stringify(input)}: ${error.message}`;
        throw error;
      }
    }
  });
}

const between = (r, lo, hi) => lo + (hi - lo) * r();
const pick = (r, items) => items[Math.floor(r() * items.length)];
const UNITS = [undefined, 1, 0.5, 0.1, 0.25, 2.5, 5, 0.01];
const CURVE_NAMES = ['log', 'linear', 'exponential', 'geometric'];

function metricCase(r) {
  const curve = pick(r, CURVE_NAMES);
  const baseline = Math.round(between(r, 1, 200) * 100) / 100;
  const final = Math.round(between(r, 1, 400) * 100) / 100;
  return { curve, direction: final >= baseline ? 'up' : 'down', baseline, final, unit: pick(r, UNITS) };
}

const EPS = 1e-6;

property('rounding is idempotent, lands on a multiple of the unit and moves a value by at most half a unit', (r) => ({ value: between(r, -500, 500), unit: pick(r, UNITS.slice(1)) }), ({ value, unit }) => {
  const once = roundToUnit(value, unit);
  assert.equal(roundToUnit(once, unit), once);
  assert.ok(Math.abs(once - value) <= unit / 2 + EPS, `moved ${Math.abs(once - value)}`);
  const steps = once / unit;
  assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, `${once} is not a multiple of ${unit}`);
});

property('level targets start at the baseline, end at the final value, stay between them and never turn back', metricCase, (metric) => {
  const targets = levelTargets(metric);
  assert.equal(targets.length, LAST_LEVEL + 1);
  assert.equal(targets[0], metric.baseline);
  assert.equal(targets[LAST_LEVEL], metric.final);
  const lo = Math.min(metric.baseline, metric.final) - (metric.unit ?? 0);
  const hi = Math.max(metric.baseline, metric.final) + (metric.unit ?? 0);
  for (let n = 1; n <= LAST_LEVEL; n++) {
    assert.ok(targets[n] >= lo - EPS && targets[n] <= hi + EPS, `Lv${n} ${targets[n]} is outside [${lo}, ${hi}]`);
    const step = targets[n] - targets[n - 1];
    assert.ok(metric.direction === 'up' ? step >= -(metric.unit ?? 0) - EPS : step <= (metric.unit ?? 0) + EPS, `Lv${n} moves against the direction`);
  }
});

property('a re-plan keeps the earlier targets, ends at the unchanged final value and heads from the actual value to it', (r) => {
  const metric = metricCase(r);
  const k = Math.floor(r() * LAST_LEVEL);
  const actual = Math.round(between(r, Math.min(metric.baseline, metric.final), Math.max(metric.baseline, metric.final)) * 100) / 100 || 1;
  return { metric, k, actual };
}, ({ metric, k, actual }) => {
  const targets = levelTargets(metric);
  const next = replan(metric, targets, k, actual);
  assert.deepEqual(next.slice(0, k + 1), targets.slice(0, k + 1));
  assert.equal(next[LAST_LEVEL], metric.final);
  const lo = Math.min(actual, metric.final) - (metric.unit ?? 0);
  const hi = Math.max(actual, metric.final) + (metric.unit ?? 0);
  for (let n = k + 1; n <= LAST_LEVEL; n++) assert.ok(next[n] >= lo - EPS && next[n] <= hi + EPS, `Lv${n} ${next[n]} is outside [${lo}, ${hi}]`);
});

property('a higher rate never gets a lower status', (r) => ({ a: between(r, -0.5, 1.6), b: between(r, -0.5, 1.6) }), ({ a, b }) => {
  const order = ['missed', 'partial', 'met', 'over'];
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  assert.ok(order.indexOf(statusOf(lo)) <= order.indexOf(statusOf(hi)));
});

property('the level rate is the lowest known rate and ignores missing ones', (r) => Array.from({ length: 1 + Math.floor(r() * 6) }, () => (r() < 0.2 ? null : between(r, 0, 1.5))), (rates) => {
  const known = rates.filter((x) => x !== null);
  const result = levelRate(rates);
  if (!known.length) assert.equal(result, null);
  else {
    assert.equal(result, Math.min(...known));
    for (const x of known) assert.ok(result <= x);
  }
});

property('level dates are 12 contiguous periods, and each yearly level splits into 8 contiguous blocks that end with the level', (r) => ({ year: 2027 + Math.floor(r() * 60), lv0: Math.floor(r() * 300) }), ({ year, lv0 }) => {
  const start = new Date(Date.UTC(year - 1, 0, 1) + lv0 * 86_400_000).toISOString().slice(0, 10);
  const dates = levelDates({ lv0Start: start, lv1Start: `${year}-01-01` });
  assert.equal(dates.length, LAST_LEVEL + 1);
  for (let n = 1; n < dates.length; n++) assert.equal(dates[n].start, dates[n - 1].end);
  for (const level of dates.slice(1)) {
    const blocks = levelBlocks(level);
    assert.equal(blocks.length, 8);
    assert.equal(blocks[0].start, level.start);
    assert.equal(blocks.at(-1).end, level.end);
    for (let i = 1; i < blocks.length; i++) assert.equal(blocks[i].start, blocks[i - 1].end);
    for (const plan of blocks.filter((b) => b.kind === 'plan')) assert.equal((Date.parse(plan.end) - Date.parse(plan.start)) / 86_400_000, 84);
  }
});
