import assert from 'node:assert/strict';
import test from 'node:test';

import { PRIVATE_REPO, auditPrompt, auditRepos, cycleBounds, issueBody, newFindings, paceLevel, parseFindings, planFor, publishFindings, rotation, sessionCostUsd, spentThisCycle } from '../agent-audit.mjs';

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

test('the spend counts every session of the cycle, archived ones and later pages included', async () => {
  const session = (created_at, cents, archived_at = null) => ({ created_at, archived_at, agent: { model: { id: 'claude-opus-5-5' } }, usage: { list_cost: { amount: String(cents), currency: 'USD' } } });
  const pages = {
    first: { data: [session('2026-12-27T21:39:00Z', 68), session('2026-12-26T21:10:00Z', 500, '2026-12-26T21:17:00Z')], next_page: 'second' },
    second: { data: [session('2026-12-25T22:15:00Z', 400, '2026-12-25T22:23:00Z'), session('2026-11-29T21:00:00Z', 900, '2026-11-29T21:08:00Z')], next_page: null },
  };
  // Like the real API: archived sessions are left out unless the request asks for them.
  const api = async (method, path) => {
    const query = new URL(path, 'https://api.example.com').searchParams;
    assert.deepEqual([method, query.get('agent_id')], ['GET', 'agent_1']);
    const page = pages[query.get('page') ?? 'first'];
    return { ...page, data: page.data.filter((s) => query.get('include_archived') === 'true' || !s.archived_at) };
  };
  const { start } = cycleBounds(new Date('2026-12-28T03:00:00Z'), 1);
  assert.equal((await spentThisCycle(api, 'agent_1', start)).toFixed(2), '9.68');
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
  assert.deepEqual([findings[1].priority, findings[1].type], ['priority/P3', 'type/security']);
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

const answer = (findings) => `\`\`\`json\n${JSON.stringify({ findings })}\n\`\`\``;
const mixed = () =>
  parseFindings(
    answer([
      { title: 'HIDDEN-A', severity: 'high', type: 'security', body: 'HIDDEN-BODY' },
      { title: 'HIDDEN-B', severity: 'low', type: 'something-new', body: 'HIDDEN-BODY' },
      { title: 'Visible chore', severity: 'low', type: 'chore', body: 'x' },
    ]),
  );

/** A fake GitHub per repo that records every write; `failing` repos refuse all calls. */
function fakeGitHub(failing = []) {
  const writes = [];
  const clientFor = async (repo) => async (method, path, body) => {
    if (failing.includes(repo)) throw new Error(`refused: ${JSON.stringify(body ?? {})} HIDDEN-ERROR`);
    if (method === 'GET') return [];
    writes.push({ repo, path, body });
    return { number: writes.length, id: writes.length, html_url: `https://github.com/${repo}/issues/${writes.length}` };
  };
  return { writes, clientFor };
}

async function publish(options) {
  const lines = [];
  const tally = { security: 0, unfiled: 0 };
  await publishFindings({ repo: 'sirloinbh/x', findings: mixed(), sessionId: 'sesn_1', dryRun: false, report: (l) => lines.push(l), tally, ...options });
  return { log: lines.join('\n'), tally };
}

test('security findings, unknown types included, are filed only in the private repo and never printed', async () => {
  const gh = fakeGitHub();
  const { log, tally } = await publish({ clientFor: gh.clientFor });
  assert.deepEqual(tally, { security: 2, unfiled: 0 });
  assert.ok(!log.includes('HIDDEN') && !log.includes(PRIVATE_REPO), log);
  assert.match(log, /Visible chore/);
  const publicWrites = gh.writes.filter((w) => w.repo !== PRIVATE_REPO);
  assert.ok(publicWrites.length > 0 && !JSON.stringify(publicWrites).includes('HIDDEN'));
  const hidden = gh.writes.filter((w) => w.repo === PRIVATE_REPO && JSON.stringify(w.body).includes('HIDDEN'));
  assert.deepEqual(hidden.map((w) => w.body.title), ['HIDDEN-A (x)', 'HIDDEN-B (x)']);
  assert.match(hidden[0].body.body, /audit of sirloinbh\/x /);
});

test('when the private filing fails, security findings are only counted and filed nowhere', async () => {
  const gh = fakeGitHub([PRIVATE_REPO]);
  const { log, tally } = await publish({ clientFor: gh.clientFor });
  assert.deepEqual(tally, { security: 2, unfiled: 2 });
  assert.ok(!log.includes('HIDDEN'), log);
  assert.ok(!JSON.stringify(gh.writes).includes('HIDDEN'));
  assert.match(log, /filed https:\/\/github\.com\/sirloinbh\/x\//);
});

test('a dry run prints no security title and writes nothing', async () => {
  const gh = fakeGitHub();
  const { log, tally } = await publish({ clientFor: gh.clientFor, dryRun: true });
  assert.equal(tally.security, 2);
  assert.ok(!log.includes('HIDDEN'), log);
  assert.equal(gh.writes.length, 0);
});

test('a broken json block is reported without quoting the answer', () => {
  assert.throws(
    () => parseFindings('```json\n{"findings":[{"title":"HIDDEN" oops}]}\n```'),
    (error) => !error.message.includes('HIDDEN'),
  );
});
