# @sirloinbh/goal-levels

The math behind every app's Level menu ([ADR-0032](../../docs/adr/0032-goal-levels.md)): Lv0 is the measured baseline, Lv1 to Lv11 are one calendar year each, and Lv11 is the final goal. The package imports nothing, so the same functions run in the backend and the frontend. All examples use made-up numbers.

## Targets per curve

`levelTargets(metric)` returns 12 targets, Lv0 to Lv11, rounded to `unit`. Lv0 is always the exact baseline and Lv11 the exact final value.

```js
import { levelTargets } from '@sirloinbh/goal-levels';

// log: big steps early, small steps late
levelTargets({ curve: 'log', direction: 'up', baseline: 100, final: 200, unit: 5 });
// [100, 130, 145, 155, 165, 170, 180, 185, 190, 195, 195, 200]

// linear: the same step every year
levelTargets({ curve: 'linear', direction: 'up', baseline: 0, final: 110, unit: 1 });
// [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110]

// exponential (base 1.6): small steps early, big steps late; for metrics that start at 0
levelTargets({ curve: 'exponential', direction: 'up', baseline: 0, final: 1000, unit: 1 });
// [0, 3, 9, 18, 32, 54, 90, 148, 240, 387, 623, 1000]

// geometric: the same percentage every year; baseline and final above 0
levelTargets({ curve: 'geometric', direction: 'up', baseline: 10, final: 40, unit: 0.1 });
// [10, 11.3, 12.9, 14.6, 16.6, 18.8, 21.3, 24.2, 27.4, 31.1, 35.3, 40]

// table: explicit values, used as written (front-loaded or stepped plans)
levelTargets({ curve: 'table', direction: 'up', table: [0, 10, 20, 24, 28, 32, 36, 40, 44, 48, 51, 54] });

// a shrinking metric: direction "down"
levelTargets({ curve: 'log', direction: 'down', baseline: 30, final: 12, unit: 1 });
// [30, 25, 22, 20, 18, 17, 16, 15, 14, 13, 13, 12]
```

## Achievement and status

```js
import { curveRate, holdRate, milestoneRate, levelRate, statusOf } from '@sirloinbh/goal-levels';

const rate = curveRate(metric, targets, 2, actual); // (actual - baseline) / (target - baseline), 1 = 100 %
statusOf(rate);                                     // 'over' (>= 110 %), 'met' (>= 100 %), 'partial' (>= 80 %), 'missed'
holdRate({ min: 60, max: 62 }, 61);                 // 1 inside the band, 0 outside
milestoneRate(items, 3);                            // done / all items assigned to Lv1..Lv3, null if none
levelRate([rateA, rateB, null]);                    // the lowest rate; null entries are skipped
```

- At Lv0 the rate is 1 once a value is recorded.
- When a rounded target equals the baseline, the rate is 1 if the target is reached in the metric's direction and 0 if not.
- Store actual values and dates, not statuses: compute the status from the current plan each time.

## Dates

```js
import { levelDates, levelBlocks, isLate } from '@sirloinbh/goal-levels';

levelDates(); // default schedule: Lv0 2026-11-29..2027-01-01, Lv1 2027-01-01..2028-01-01, ... Lv11 ..2038-01-01
levelDates({ lv0Start: '2030-12-01', lv1Start: '2031-01-01' }); // another schedule; lv1Start must be a Jan 1
levelBlocks({ start: '2028-01-01', end: '2029-01-01' });
// plan 1, review 1, ... plan 4, review 4: 12-week plans with a review week after each;
// the days after week 52 belong to the last review week; Lv0 (the measurement weeks) has no blocks
isLate('2028-01-01', '2028-01-01'); // true: every end date is exclusive
```

## Re-plan

`replan(metric, targets, k, actual)` keeps Lv0 to Lv*k* and recomputes Lv*k*+1 to Lv11 from the actual value at Lv*k* to the unchanged final value, on the same curve. *k* is 0 to 10. Save the result as one plan revision. A `table` metric throws: edit its remaining values by hand instead.

```js
const metric = { curve: 'linear', direction: 'up', baseline: 0, final: 110, unit: 1 };
replan(metric, levelTargets(metric), 3, 50); // ahead of plan at Lv3 (target 30)
// [0, 10, 20, 30, 58, 65, 73, 80, 88, 95, 103, 110]
```

Every function throws `TypeError` or `RangeError` on bad input (unknown curve, level outside 0..11, a date that does not exist), so a bad plan fails loudly instead of showing wrong targets.
