// Deploy script templates: the daily report (#285, #644).
import assert from 'node:assert/strict';
import test from 'node:test';
import { rendered, has } from './deploy-helpers.mjs';
import { reportRun, errLine } from './deploy-report-helpers.mjs';

test('the daily report is one line with memory, disk, deployed commit and container memory', { skip: !has('bash') && 'bash not found' }, () => {
  const r = reportRun(['line']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'memory=45% disk=41% deployed=abc123def456 errors=0 containers: study-log-api-1 120.5MiB, study-log-db-1 45MiB\n');
  assert.equal(r.notify, '', 'line only prints');
  const failed = reportRun(['line'], { failed: 'fff000' });
  assert.match(failed.stdout, /deployed=abc123def456 autodeploy-failed=fff000 errors=0 containers:/);
});

test('the report sends ok, and fail over the memory or disk threshold', { skip: !has('bash') && 'bash not found' }, () => {
  const ok = reportRun([]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.notify, 'ping|report|ok|memory=45% disk=41% deployed=abc123def456 errors=0 containers: study-log-api-1 120.5MiB, study-log-db-1 45MiB|\n');
  assert.match(reportRun([], { usedMb: 1800 }).notify, /^ping\|report\|fail\|memory=90%/);
  assert.match(reportRun([], { diskPercent: 95 }).notify, /^ping\|report\|fail\|/);
  assert.match(reportRun([], { usedMb: 1800, env: 'REPORT_MEMORY_PERCENT=95\n' }).notify, /^ping\|report\|ok\|/, 'the threshold comes from .env');
  for (const [name, files] of Object.entries(rendered)) {
    assert.match(files['deploy/report.timer'], /^OnCalendar=\*-\*-\* 04:00:00 Asia\/Seoul$/m, name);
    assert.match(files['deploy/install-backup.sh'], /^units="backup restore-check health report"$/m, name);
  }
});

test('the report counts the errors saved before a deploy and empties the file', { skip: !has('bash') && 'bash not found' }, () => {
  const saved = errLine('old-1', 502, '/api/old') + '\n';
  const r = reportRun([], { saved, logs: errLine('new-1', 500, '/api/new') + '\n' });
  assert.match(r.notify, /^ping\|report\|fail\|.* errors=2 \[old-1 502 \/api\/old, new-1 500 \/api\/new\] containers:/);
  assert.equal(r.savedAfter, '', 'the saved lines are counted once');
  const lineOnly = reportRun(['line'], { saved });
  assert.match(lineOnly.stdout, / errors=1 /);
  assert.equal(lineOnly.savedAfter, saved, 'line does not empty the file');
  assert.equal(reportRun([]).savedAfter, null, 'no file is created when there is none');
});

test('the report records its send time and the next window starts there, so a saved line is not counted twice (#644)', { skip: !has('bash') && 'bash not found' }, () => {
  const first = reportRun([]);
  assert.match(first.logArgs, /--since 24h --until \S+ api/, 'first run without the file uses 24 hours');
  assert.match(first.lastSentAfter ?? '', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n$/, 'the send time is recorded');
  const stamp = '2026-11-17T19:00:00Z';
  const next = reportRun([], { lastSent: stamp + '\n' });
  assert.match(next.logArgs, /--since 2026-11-17T19:00:00Z --until \S+ api/, 'the window starts at the last send');
  assert.notEqual(next.lastSentAfter, stamp + '\n', 'the time moves forward after a send');
  assert.match(reportRun([], { lastSent: 'garbage' }).logArgs, /--since 24h --until \S+ api/, 'a bad file falls back to 24 hours');
  const lineOnly = reportRun(['line'], { lastSent: stamp + '\n' });
  assert.match(lineOnly.logArgs, /--since 2026-11-17T19:00:00Z --until \S+ api/, 'line uses the same window');
  assert.equal(lineOnly.lastSentAfter, stamp + '\n', 'line does not record a send');
});

test('report keeps the saved error lines and the window start when the ping fails (#1030)', { skip: !has('bash') && 'bash not found' }, () => {
  const saved = errLine('old', 500, '/api/old') + '\n';
  const failed = reportRun([], { saved, lastSent: '2026-11-17T00:00:00Z', notifyExit: 1 });
  assert.equal(failed.savedAfter, saved);
  assert.equal(failed.lastSentAfter, '2026-11-17T00:00:00Z');
  const sent = reportRun([], { saved, lastSent: '2026-11-17T00:00:00Z' });
  assert.equal(sent.savedAfter, '');
  assert.notEqual(sent.lastSentAfter, '2026-11-17T00:00:00Z');
});

test('a non-numeric memory or disk limit in .env falls back to the default (#1033)', { skip: !has('bash') && 'bash not found' }, () => {
  assert.match(reportRun([], { usedMb: 1800, env: 'REPORT_MEMORY_PERCENT=90%\n' }).notify, /^ping\|report\|fail\|/, 'default 85 still alerts at 90%');
  assert.match(reportRun([], { diskPercent: 95, env: 'REPORT_DISK_PERCENT=high\n' }).notify, /^ping\|report\|fail\|/, 'default 90 still alerts at 95%');
  assert.match(reportRun([], { usedMb: 1800, env: 'REPORT_MEMORY_PERCENT=95\n' }).notify, /^ping\|report\|ok\|/, 'a number still wins');
});

test('the sent report lists the top queries when pg_stat_statements answers, and nothing when it does not (#1343)', { skip: !has('bash') && 'bash not found' }, () => {
  const queries = '1200 ms total, 40 calls, 30.0 ms avg: SELECT * FROM workouts\n300 ms total, 9 calls, 33.3 ms avg: SELECT day FROM workouts\n';
  const withQueries = reportRun([], { queries });
  assert.equal(withQueries.status, 0, withQueries.stderr);
  assert.match(withQueries.notify, /^ping\|report\|ok\|memory=45% .* containers: [^\n]*\ntop queries by total time:\n1200 ms total, 40 calls, 30\.0 ms avg: SELECT \* FROM workouts\n300 ms total/);
  const without = reportRun([]);
  assert.equal(without.notify, 'ping|report|ok|memory=45% disk=41% deployed=abc123def456 errors=0 containers: study-log-api-1 120.5MiB, study-log-db-1 45MiB|\n', 'a failing or empty query adds nothing');
  assert.equal(reportRun(['line'], { queries }).stdout.includes('top queries'), false, 'line stays one line');
});

test('report.sh queries prints the statements, or says pg_stat_statements is not enabled (#1343)', { skip: !has('bash') && 'bash not found' }, () => {
  const queries = '1200 ms total, 40 calls, 30.0 ms avg: SELECT * FROM workouts\n';
  assert.equal(reportRun(['queries'], { queries }).stdout, queries);
  assert.match(reportRun(['queries']).stdout, /^pg_stat_statements not enabled/);
  assert.equal(reportRun(['queries']).notify, '', 'it sends nothing');
});

test('the sent report adds the 75th percentile web vitals when the table answers, and nothing when it does not (#1344)', { skip: !has('bash') && 'bash not found' }, () => {
  const vitals = 'CLS p75 0.040 (12 samples)\nINP p75 180 ms (12 samples)\nLCP p75 2100 ms (12 samples)\n';
  const withVitals = reportRun([], { vitals });
  assert.equal(withVitals.status, 0, withVitals.stderr);
  assert.match(withVitals.notify, /\nweb vitals \(7 days\):\nCLS p75 0\.040 \(12 samples\)\nINP p75 180 ms .*\nLCP p75 2100 ms/);
  assert.equal(reportRun([]).notify.includes('web vitals'), false, 'a missing table adds nothing');
  assert.equal(reportRun(['line'], { vitals }).stdout.includes('web vitals'), false, 'line stays one line');
});

test('report.sh vitals prints the percentiles, or says none were recorded (#1344)', { skip: !has('bash') && 'bash not found' }, () => {
  const vitals = 'LCP p75 2100 ms (12 samples)\n';
  assert.equal(reportRun(['vitals'], { vitals }).stdout, vitals);
  assert.match(reportRun(['vitals']).stdout, /^no web vitals recorded/);
  assert.equal(reportRun(['vitals']).notify, '', 'it sends nothing');
});

test('the sent report adds the new feedback count and the usage counts, and nothing when the tables answer nothing (#1328)', { skip: !has('bash') && 'bash not found' }, () => {
  const sent = reportRun([], { feedback: '3\n', usage: 'save-workout 12, add-meal 4\n' });
  assert.equal(sent.status, 0);
  assert.match(sent.notify, /\nfeedback \(24h\): 3 new\nusage \(2 days\): save-workout 12, add-meal 4\|/);
  const none = reportRun([], { feedback: '0\n', usage: '\n' });
  assert.equal(none.notify.includes('feedback'), false, 'no new feedback adds no line');
  assert.equal(none.notify.includes('usage'), false, 'no usage adds no line');
  assert.equal(reportRun([]).notify.includes('usage'), false, 'missing tables add nothing');
  assert.equal(reportRun([], { feedback: 'ERROR: relation does not exist\n' }).notify.includes('feedback'), false, 'text that is not a number is ignored');
  assert.equal(reportRun(['line'], { feedback: '3\n', usage: 'a 1\n' }).stdout.includes('usage'), false, 'line stays one line');
});

test('report.sh usage prints the counts, or says none were recorded, and sends nothing (#1328)', { skip: !has('bash') && 'bash not found' }, () => {
  assert.equal(reportRun(['usage'], { feedback: '2\n', usage: 'save-workout 5\n' }).stdout, 'feedback (24h): 2 new\nusage (2 days): save-workout 5\n');
  assert.match(reportRun(['usage']).stdout, /^no feedback or usage recorded/);
  assert.equal(reportRun(['usage']).notify, '', 'it sends nothing');
});

test('the sent report adds active users per day when the table answers, and nothing otherwise (#1328)', { skip: !has('bash') && 'bash not found' }, () => {
  const sent = reportRun([], { active: '2026-12-16 3, 2026-12-17 1\n' });
  assert.match(sent.notify, /\nactive users \(2 days\): 2026-12-16 3, 2026-12-17 1\|/);
  assert.equal(reportRun([], { active: '\n' }).notify.includes('active users'), false);
  assert.equal(reportRun([]).notify.includes('active users'), false, 'a missing table adds nothing');
});
