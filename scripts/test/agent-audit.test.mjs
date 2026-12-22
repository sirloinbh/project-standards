import assert from 'node:assert/strict';
import test from 'node:test';

import { auditPrompt, auditRepos, cycleBounds, issueBody, newFindings, paceLevel, parseFindings, planFor, rotation, sessionCostUsd } from '../agent-audit.mjs';

test('a session costs the larger of its list cost and its token estimate', () => {
  const tokens = { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_input_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 } };
  // Opus 5.5: $4 input + $2 output.
  assert.equal(sessionCostUsd({ agent: { model: { id: 'claude-opus-5-5' } }, usage: { ...tokens, list_cost: { amount: '0', currency: 'USD' } } }), 6);
  assert.equal(sessionCostUsd({ agent: { model: { id: 'claude-opus-5-5' } }, usage: { ...tokens, list_cost: { amount: '750', currency: 'USD' } } }), 7.5);
  assert.equal(sessionCostUsd({}), 0);
});

test('the cycle starts at midnight Seoul on the cycle day', () => {
  const { start, end } = cycleBounds(new Date('2026-12-22T03:00:00Z'), 1);
  assert.equal(start.toISOString(), '2026-11-30T15:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-31T15:00:00.000Z');
});

test('the level follows the pace and the plan follows the level', () => {
  const mid = new Date('2027-03-16T03:00:00Z'); // half of March, Seoul
  assert.equal(paceLevel(0, 200, 1, mid).level, 'high');
  assert.equal(paceLevel(90, 200, 1, mid).level, 'normal');
  assert.equal(paceLevel(120, 200, 1, mid).level, 'low');
  assert.equal(paceLevel(180, 200, 1, mid).level, 'stop');
  assert.deepEqual(planFor('high'), { model: 'claude-fable-5-2', repos: 3, capCents: 2000 });
  assert.equal(planFor('stop'), null);
});

test('the rotation walks every repo in turn', () => {
  const repos = auditRepos({ targets: [{ repo: 'a/1' }, { repo: 'a/2' }, { repo: 'a/3' }, { repo: 'a/4' }, { repo: 'a/5' }] });
  const day = (n) => new Date(Date.UTC(2027, 0, 1 + n, 3));
  const seen = new Set();
  for (let n = 0; n < 5; n++) for (const r of rotation(repos, day(n), 2)) seen.add(r);
  assert.equal(seen.size, 5);
  assert.equal(rotation(repos, day(0), 2).length, 2);
  assert.notDeepEqual(rotation(repos, day(0), 2), rotation(repos, day(1), 2));
  assert.equal(rotation(['only/one'], day(0), 3).length, 1);
});

test('the findings come from the last json block, checked and capped at five', () => {
  const answer = [
    'Notes first. ```json {"findings":[]} ```',
    '```json',
    JSON.stringify({
      findings: [
        { title: ' Escape the search term in the SQL query ', severity: 'high', type: 'security', body: 'src/a.ts:10 builds SQL from input.' },
        { title: 'No body', severity: 'low' },
        ...Array.from({ length: 6 }, (_, i) => ({ title: `Finding ${i}`, severity: 'weird', type: 'other', body: 'x' })),
      ],
    }),
    '```',
  ].join('\n');
  const findings = parseFindings(answer);
  assert.equal(findings.length, 5);
  assert.deepEqual(findings[0], { title: 'Escape the search term in the SQL query', body: 'src/a.ts:10 builds SQL from input.', priority: 'priority/P1', type: 'type/security' });
  assert.deepEqual([findings[1].priority, findings[1].type], ['priority/P3', 'type/chore']);
  assert.throws(() => parseFindings('no block'), /no json block/);
  assert.deepEqual(parseFindings('```json\n{"findings":[]}\n```'), []);
});

test('a finding whose title is already open is skipped, ignoring case and punctuation', () => {
  const findings = [{ title: 'Escape the search term!' }, { title: 'Add a limit' }];
  assert.deepEqual(newFindings(findings, ['escape the search term']), [{ title: 'Add a limit' }]);
});

test('the issue body follows the task template and names the session', () => {
  const body = issueBody({ title: 'T', body: 'B', priority: 'priority/P2', type: 'type/chore' }, 'sirloinbh/x', 'sesn_1');
  for (const heading of ['## Summary', '## Why', '## Tasks', '## Done when', '## Blocked by', '## Notes']) assert.ok(body.includes(heading), heading);
  assert.match(body, /Priority: P2/);
  assert.match(body, /session sesn_1/);
  assert.match(auditPrompt('sirloinbh/x'), /at most 5 findings/);
});
