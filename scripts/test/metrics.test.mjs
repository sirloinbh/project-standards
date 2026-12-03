// Tests for the engineering numbers report (#1306): the collector, the report, and the load probe.
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderReports } from '../compliance.mjs';
import { ciDuration, collectMetrics, median, mergedPrCounts, renderMetrics, runMinutes } from '../lib/metrics.mjs';
import { percentile, probe } from '../load-probe.mjs';

const NOW = new Date('2026-12-03T00:00:00Z');

test('the median takes the middle value, or the mean of the two middle ones', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

test('a run takes minutes from its start to its last update', () => {
  assert.equal(runMinutes({ run_started_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:12:30Z' }), 12.5);
  assert.equal(runMinutes({ updated_at: '2026-12-01T10:12:30Z' }), null);
});

test('merged PR counts and the CI median come from the API answers', async () => {
  const api = async (_method, path) => {
    if (path.startsWith('/search/issues')) return { total_count: decodeURIComponent(path).includes('merged:>=2026-11-03') ? 7 : 120 };
    return {
      workflow_runs: [
        { run_started_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:10:00Z' },
        { run_started_at: '2026-12-01T11:00:00Z', updated_at: '2026-12-01T11:20:00Z' },
        { run_started_at: '2026-12-01T12:00:00Z', updated_at: '2026-12-01T12:15:00Z' },
      ],
    };
  };
  assert.deepEqual(await mergedPrCounts(api, 'sirloinbh/a', NOW), { total: 120, last30d: 7 });
  assert.deepEqual(await ciDuration(api, 'sirloinbh/a'), { minutes: 15, runs: 3 });
  assert.deepEqual(await collectMetrics(api, 'sirloinbh/a', { now: NOW }), { prs: { total: 120, last30d: 7 }, ci: { minutes: 15, runs: 3 } });
});

test('a value the token cannot read is null and the others still come through', async () => {
  const api = async (_method, path) => {
    if (path.startsWith('/search/issues')) throw new Error('403');
    return { workflow_runs: [] };
  };
  assert.deepEqual(await collectMetrics(api, 'sirloinbh/a', { now: NOW }), { prs: null, ci: { minutes: null, runs: 0 } });
});

test('docs/metrics.md lists each repo, shows "-" for unread values, and says when no load run exists', () => {
  const statuses = [{ repo: 'sirloinbh/a', metrics: { prs: { total: 120, last30d: 7 }, ci: { minutes: 15, runs: 3 } } }, { repo: 'sirloinbh/b', metrics: { prs: null, ci: null } }, { repo: 'sirloinbh/c' }];
  const text = renderMetrics(statuses, { generatedAt: '2026-12-03 00:00 UTC' });
  assert.match(text, /\| sirloinbh\/a \| 120 \| 7 \| 15 min \(median of 3\) \|/);
  assert.match(text, /\| sirloinbh\/b \| - \| - \| - \|/);
  assert.doesNotMatch(text, /sirloinbh\/c/);
  assert.match(text, /No load run is recorded yet/);
  const withLatency = renderMetrics(statuses, { generatedAt: 'x', latency: { measuredAt: '2026-12-02', target: 'localhost:8101', requests: 200, concurrency: 8, endpoints: [{ path: '/api/health', p50: 4.2, p95: 11, errors: 0 }] } });
  assert.match(withLatency, /\| \/api\/health \| 4.2 \| 11 \| 0 \|/);
});

test('the compliance run writes docs/metrics.md next to the other reports', () => {
  const reports = renderReports([], { generatedAt: '2026-12-03 00:00 UTC', centralSha: 'abc' });
  assert.ok('docs/metrics.md' in reports);
});

test('the load probe computes nearest-rank percentiles and counts failed requests', async () => {
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50), 5);
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95), 10);
  assert.equal(percentile([], 50), null);
  let n = 0;
  const fetchImpl = async () => {
    n += 1;
    return { status: n % 4 === 0 ? 500 : 200, arrayBuffer: async () => new ArrayBuffer(0) };
  };
  const result = await probe('http://localhost/x', { requests: 8, concurrency: 2, fetchImpl });
  assert.equal(result.errors, 2);
  assert.equal(typeof result.p95, 'number');
});
