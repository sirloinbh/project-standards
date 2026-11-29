export declare const LAST_LEVEL: 11;
export declare const EXPONENTIAL_BASE: 1.6;

export type Curve = 'log' | 'linear' | 'exponential' | 'geometric' | 'table';
export type Direction = 'up' | 'down';
export type Status = 'over' | 'met' | 'partial' | 'missed';

export declare const CURVES: readonly Curve[];
export declare const STATUS_THRESHOLDS: readonly { status: Status; min: number }[];

/** A `curve` metric. For `table`, `table` lists Lv0 to Lv11 and `baseline`/`final` are not used. */
export type CurveMetric =
  | { curve: 'log' | 'linear' | 'exponential' | 'geometric'; direction: Direction; baseline: number; final: number; unit?: number }
  | { curve: 'table'; direction: Direction; table: number[] };

export type MilestoneItem = { level: number; done: boolean };

export type LevelDate = { level: number; start: string; end: string };
export type LevelBlock = { kind: 'plan' | 'review'; index: 1 | 2 | 3 | 4; start: string; end: string };

export declare function progress(curve: 'log' | 'linear' | 'exponential', n: number): number;
export declare function roundToUnit(value: number, unit?: number): number;
export declare function baselineOf(metric: CurveMetric): number;
export declare function finalOf(metric: CurveMetric): number;
/** Lv0 to Lv11 targets, 12 values. */
export declare function levelTargets(metric: CurveMetric): number[];
export declare function reached(direction: Direction, actual: number, target: number): boolean;
export declare function curveRate(metric: CurveMetric, targets: number[], level: number, actual: number): number;
export declare function holdRate(band: { min: number; max: number }, actual: number): 0 | 1;
export declare function milestoneRate(items: MilestoneItem[], level: number): number | null;
export declare function levelRate(rates: (number | null | undefined)[]): number | null;
export declare function statusOf(rate: number): Status;

export declare const DEFAULT_SCHEDULE: { readonly lv0Start: '2026-11-29'; readonly lv1Start: '2027-01-01' };
/** Dates are "YYYY-MM-DD"; end is exclusive. */
export declare function levelDates(schedule?: { lv0Start: string; lv1Start: string }): LevelDate[];
export declare function levelBlocks(level: { start: string; end: string }): LevelBlock[];
export declare function isLate(reachedOn: string, end: string): boolean;
export declare function replan(metric: CurveMetric, targets: number[], k: number, actual: number): number[];
