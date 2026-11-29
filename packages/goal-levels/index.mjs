// Goal levels (ADR-0032): targets, dates, achievement rate, status, and re-plan for the Level menu.
// Pure functions with no imports, so the same code runs in an app's backend and frontend.

/** The last level. Lv0 is the measured baseline and Lv11 the final goal. */
export const LAST_LEVEL = 11;

/** Base of the exponential curve. */
export const EXPONENTIAL_BASE = 1.6;

export const CURVES = Object.freeze(['log', 'linear', 'exponential', 'geometric', 'table']);

/** Status thresholds on the achievement rate (1 = 100 %), highest first. */
export const STATUS_THRESHOLDS = Object.freeze([
  { status: 'over', min: 1.1 },
  { status: 'met', min: 1 },
  { status: 'partial', min: 0.8 },
  { status: 'missed', min: -Infinity },
]);

const DAY_MS = 86_400_000;

function checkLevel(n, { from = 0, to = LAST_LEVEL } = {}) {
  if (!Number.isInteger(n) || n < from || n > to) throw new RangeError(`level must be an integer from ${from} to ${to}, got ${n}`);
}

function checkNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${name} must be a finite number, got ${value}`);
}

function checkDirection(direction) {
  if (direction !== 'up' && direction !== 'down') throw new TypeError(`direction must be "up" or "down", got ${direction}`);
}

/** Progress from 0 (Lv0) to 1 (Lv11) for the log, linear, and exponential curves. */
export function progress(curve, n) {
  checkLevel(n);
  if (curve === 'log') return Math.log(1 + n) / Math.log(LAST_LEVEL + 1);
  if (curve === 'linear') return n / LAST_LEVEL;
  if (curve === 'exponential') return (EXPONENTIAL_BASE ** n - 1) / (EXPONENTIAL_BASE ** LAST_LEVEL - 1);
  throw new TypeError(`progress is defined for log, linear, and exponential, got ${curve}`);
}

function decimals(unit) {
  const text = String(unit);
  if (text.includes('e-')) return Number(text.split('e-')[1]);
  return text.includes('.') ? text.split('.')[1].length : 0;
}

/** Rounds a value to the nearest multiple of unit, without float noise such as 0.30000000000000004. */
export function roundToUnit(value, unit) {
  checkNumber(value, 'value');
  if (unit === undefined) return value;
  checkNumber(unit, 'unit');
  if (unit <= 0) throw new RangeError(`unit must be above 0, got ${unit}`);
  // Trim the quotient first, so a midpoint such as 0.15 / 0.1 = 1.4999999999999998 still rounds up.
  const steps = Math.round(Number((value / unit).toFixed(9)));
  return Number((steps * unit).toFixed(decimals(unit)));
}

function checkCurveMetric(metric) {
  if (!CURVES.includes(metric.curve)) throw new TypeError(`curve must be one of ${CURVES.join(', ')}, got ${metric.curve}`);
  checkDirection(metric.direction);
  if (metric.curve === 'table') {
    const { table } = metric;
    if (!Array.isArray(table) || table.length !== LAST_LEVEL + 1) throw new TypeError(`table must list ${LAST_LEVEL + 1} values, Lv0 to Lv${LAST_LEVEL}`);
    table.forEach((v, i) => checkNumber(v, `table[${i}]`));
    return;
  }
  checkNumber(metric.baseline, 'baseline');
  checkNumber(metric.final, 'final');
  if (metric.curve === 'geometric' && (metric.baseline <= 0 || metric.final <= 0)) {
    throw new RangeError('a geometric metric needs baseline and final above 0');
  }
}

/** The baseline of a curve metric: Lv0 of its table, or its baseline field. */
export function baselineOf(metric) {
  return metric.curve === 'table' ? metric.table[0] : metric.baseline;
}

/** The final value of a curve metric: Lv11 of its table, or its final field. */
export function finalOf(metric) {
  return metric.curve === 'table' ? metric.table[LAST_LEVEL] : metric.final;
}

/**
 * Targets for Lv0 to Lv11 of a curve metric, rounded to metric.unit.
 * Lv0 is the exact baseline and Lv11 the exact final value; a table is used as written.
 */
export function levelTargets(metric) {
  checkCurveMetric(metric);
  if (metric.curve === 'table') return [...metric.table];
  const { baseline, final, unit } = metric;
  return Array.from({ length: LAST_LEVEL + 1 }, (_, n) => {
    if (n === 0) return baseline;
    if (n === LAST_LEVEL) return final;
    const raw = metric.curve === 'geometric'
      ? baseline * (final / baseline) ** (n / LAST_LEVEL)
      : baseline + (final - baseline) * progress(metric.curve, n);
    return roundToUnit(raw, unit);
  });
}

/** True when actual is at or past target in the metric's direction. */
export function reached(direction, actual, target) {
  checkDirection(direction);
  return direction === 'up' ? actual >= target : actual <= target;
}

/**
 * Achievement rate (1 = 100 %) of a curve metric at a level:
 * (actual - baseline) / (target - baseline). Lv0 counts as 1 once a value is recorded.
 * When a rounded target equals the baseline, the rate is 1 if the target is reached and 0 if not.
 */
export function curveRate(metric, targets, level, actual) {
  checkLevel(level);
  checkNumber(actual, 'actual');
  if (level === 0) return 1;
  const baseline = baselineOf(metric);
  const target = targets[level];
  checkNumber(target, `targets[${level}]`);
  if (target === baseline) return reached(metric.direction, actual, target) ? 1 : 0;
  return (actual - baseline) / (target - baseline);
}

/** Rate of a hold metric: 1 inside [min, max], 0 outside. */
export function holdRate(band, actual) {
  checkNumber(band.min, 'min');
  checkNumber(band.max, 'max');
  checkNumber(actual, 'actual');
  if (band.min > band.max) throw new RangeError('min must not be above max');
  return actual >= band.min && actual <= band.max ? 1 : 0;
}

/**
 * Rate of a milestone metric at a level: done items among all items assigned to Lv1 through that level.
 * Returns null when no item is assigned up to that level, so the metric is skipped.
 */
export function milestoneRate(items, level) {
  checkLevel(level);
  const due = items.filter((item) => {
    checkLevel(item.level, { from: 1 });
    return item.level <= level;
  });
  if (!due.length) return null;
  return due.filter((item) => item.done).length / due.length;
}

/** Level rate: the lowest metric rate. Metrics without a rate (null or undefined) are skipped; null if none is left. */
export function levelRate(rates) {
  const known = rates.filter((r) => r !== null && r !== undefined);
  if (!known.length) return null;
  known.forEach((r, i) => checkNumber(r, `rates[${i}]`));
  return Math.min(...known);
}

/** Status for a rate: over (>= 110 %), met (>= 100 %), partial (>= 80 %), or missed. */
export function statusOf(rate) {
  checkNumber(rate, 'rate');
  return STATUS_THRESHOLDS.find((t) => rate >= t.min - 1e-9).status;
}

/** "YYYY-MM-DD" -> UTC milliseconds, checking the date exists. */
function parseDate(text, name) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text ?? '');
  if (!match) throw new TypeError(`${name} must be YYYY-MM-DD, got ${text}`);
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (formatDate(ms) !== text) throw new RangeError(`${name} is not a real date: ${text}`);
  return ms;
}

function formatDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Default dates of ADR-0032: Lv0 from 2026-11-29, Lv1 from 2027-01-01. */
export const DEFAULT_SCHEDULE = Object.freeze({ lv0Start: '2026-11-29', lv1Start: '2027-01-01' });

/**
 * Start and end of Lv0 to Lv11. end is exclusive: a level runs from start up to the day before end.
 * Lv0 runs from lv0Start to lv1Start; Lv1 to Lv11 are one calendar year each from lv1Start (a Jan 1).
 */
export function levelDates({ lv0Start, lv1Start } = DEFAULT_SCHEDULE) {
  const lv0 = parseDate(lv0Start, 'lv0Start');
  const lv1 = parseDate(lv1Start, 'lv1Start');
  if (!lv1Start.endsWith('-01-01')) throw new RangeError(`lv1Start must be a Jan 1, got ${lv1Start}`);
  if (lv0 >= lv1) throw new RangeError('lv0Start must be before lv1Start');
  const year = Number(lv1Start.slice(0, 4));
  const jan1 = (y) => `${String(y).padStart(4, '0')}-01-01`;
  return Array.from({ length: LAST_LEVEL + 1 }, (_, n) =>
    n === 0 ? { level: 0, start: lv0Start, end: lv1Start } : { level: n, start: jan1(year + n - 1), end: jan1(year + n) },
  );
}

/**
 * The year structure of one level: four 12-week plans, each followed by a review week
 * (weeks 13, 26, 39, and 52). Week 1 starts on start. The days after week 52 belong to the last review week.
 * Every end is exclusive.
 */
export function levelBlocks({ start, end }) {
  const from = parseDate(start, 'start');
  const to = parseDate(end, 'end');
  const days = (to - from) / DAY_MS;
  if (days < 364 || days > 366) throw new RangeError(`a level is one calendar year (364 to 366 days), got ${days} days; Lv0 has no blocks`);
  const week = (w) => from + (w - 1) * 7 * DAY_MS; // start of week w
  const blocks = [];
  for (let i = 0; i < 4; i++) {
    blocks.push({ kind: 'plan', index: i + 1, start: formatDate(week(13 * i + 1)), end: formatDate(week(13 * i + 13)) });
    blocks.push({ kind: 'review', index: i + 1, start: formatDate(week(13 * i + 13)), end: i === 3 ? end : formatDate(week(13 * i + 14)) });
  }
  return blocks;
}

/** True when a level was reached after its end date (end is exclusive). */
export function isLate(reachedOn, end) {
  return parseDate(reachedOn, 'reachedOn') >= parseDate(end, 'end');
}

/**
 * Re-plan (ADR-0032 section 5): keep targets of Lv0 to Lv k, and recompute Lv k+1 to Lv11 from the actual
 * value at Lv k to the unchanged final value, on the same curve shape. k is 0 to 10.
 * A table metric has no curve to follow, so its remaining values are edited by hand instead.
 */
export function replan(metric, targets, k, actual) {
  checkCurveMetric(metric);
  checkLevel(k, { to: LAST_LEVEL - 1 });
  checkNumber(actual, 'actual');
  if (metric.curve === 'table') throw new TypeError('a table metric is re-planned by editing its remaining values');
  if (!Array.isArray(targets) || targets.length !== LAST_LEVEL + 1) throw new TypeError(`targets must list ${LAST_LEVEL + 1} values`);
  const { final, unit } = metric;
  if (metric.curve === 'geometric' && actual <= 0) throw new RangeError('a geometric re-plan needs an actual value above 0');
  return targets.map((old, n) => {
    if (n <= k) return old;
    if (n === LAST_LEVEL) return final;
    const raw = metric.curve === 'geometric'
      ? actual * (final / actual) ** ((n - k) / (LAST_LEVEL - k))
      : actual + (final - actual) * ((progress(metric.curve, n) - progress(metric.curve, k)) / (1 - progress(metric.curve, k)));
    return roundToUnit(raw, unit);
  });
}
