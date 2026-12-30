// Scheduled repo audit by a Claude Managed Agent on credit A (ADR-0036, #1720). Each run picks the next repos in a fixed
// rotation, mounts each one (public, read-only) in a Managed Agents session, asks the agent to find at most a few real,
// verified problems, and files them as issues in that repo under one "agent audit" epic, skipping titles that are
// already open. Security findings are filed in the private PRIVATE_REPO instead, and only their number is printed. Spend follows the pace of ADR-0036: this cycle's spend is the sum of the sessions of the audit agent
// (their `usage`), and the level picks the model, the number of repos and the cost cap of each session.
//
//   node scripts/agent-audit.mjs                run the due audits (needs ANTHROPIC_API_KEY_AGENTS, SYNC_APP_ID, SYNC_APP_PRIVATE_KEY)
//   node scripts/agent-audit.mjs --dry-run      audit, print the findings, file nothing
//   node scripts/agent-audit.mjs --repo <name>  audit one repo of sync.config.json instead of the rotation
//
// Settings: AGENT_CREDIT_BUDGET_USD (default 200) and AGENT_CREDIT_CYCLE_DAY (default 1, Asia/Seoul).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient, getInstallationToken } from './lib/github-app.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.anthropic.com/v1';
const AGENT_NAME = 'sirloinbh-repo-audit';
const ENV_NAME = 'sirloinbh-repo-audit';
const EPIC_TITLE = 'Findings from the scheduled agent audit';
const MAX_FINDINGS = 5;
export const PRIVATE_REPO = 'sirloinbh/shared-security';
const SESSION_TIMEOUT_MS = 40 * 60_000;
const POLL_MS = 15_000;

// ---- pace (same rule as shared-ai src/pace.ts) ----

/** USD per million tokens, Claude pricing page 2026-12-22 (5-minute cache writes). Unknown models cost like Fable 5.2. */
export const PRICES = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export function priceOf(model) {
  const key = Object.keys(PRICES).find((k) => model === k || String(model).startsWith(`${k}-`));
  return PRICES[key ?? 'claude-fable-5-2'];
}

/**
 * Dollars of one session from its `usage`: the larger of the reported list cost (whole cents) and an estimate from the
 * tokens, because a small list cost can round down to 0 cents.
 */
export function sessionCostUsd(session) {
  const usage = session?.usage ?? {};
  const listed = Number(usage.list_cost?.amount ?? 0) / 100;
  const model = session?.agent?.model?.id ?? session?.agent?.model ?? '';
  const p = priceOf(model);
  const cacheWrite = Number(usage.cache_creation?.ephemeral_5m_input_tokens ?? 0) + 1.6 * Number(usage.cache_creation?.ephemeral_1h_input_tokens ?? 0);
  const estimate = (Number(usage.input_tokens ?? 0) * p.input + Number(usage.output_tokens ?? 0) * p.output + Number(usage.cache_read_input_tokens ?? 0) * p.cacheRead + cacheWrite * p.cacheWrite) / 1_000_000;
  return Math.max(listed, estimate);
}

const SEOUL_OFFSET_MS = 9 * 3_600_000;
const seoulMidnight = (year, month, day) => new Date(Date.UTC(year, month, Math.min(day, new Date(Date.UTC(year, month + 1, 0)).getUTCDate())) - SEOUL_OFFSET_MS);

export function cycleBounds(now, cycleDay) {
  const s = new Date(now.getTime() + SEOUL_OFFSET_MS);
  let start = seoulMidnight(s.getUTCFullYear(), s.getUTCMonth(), cycleDay);
  if (start > now) start = seoulMidnight(s.getUTCFullYear(), s.getUTCMonth() - 1, cycleDay);
  const t = new Date(start.getTime() + SEOUL_OFFSET_MS);
  return { start, end: seoulMidnight(t.getUTCFullYear(), t.getUTCMonth() + 1, cycleDay) };
}

/** The level of ADR-0036: 10% reserve, a band of 10% of the usable budget around the target. */
export function paceLevel(spentUsd, budgetUsd, cycleDay, now) {
  const { start, end } = cycleBounds(now, cycleDay);
  const usable = budgetUsd * 0.9;
  const passed = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const target = usable * passed;
  if (spentUsd >= usable) return { level: 'stop', target, start, end };
  if (spentUsd < target - 0.1 * usable) return { level: 'high', target, start, end };
  if (spentUsd > target + 0.1 * usable) return { level: 'low', target, start, end };
  return { level: 'normal', target, start, end };
}

/** Model, repos per run and the cost cap of one session (whole US cents) for a level; null when the credit is spent. */
export function planFor(level) {
  return (
    {
      high: { model: 'claude-fable-5-2', repos: 3, capCents: 2000 },
      normal: { model: 'claude-opus-5-5', repos: 2, capCents: 1200 },
      low: { model: 'claude-sonnet-5-5', repos: 1, capCents: 500 },
    }[level] ?? null
  );
}

// ---- which repos ----

/** sync.config.json targets in file order. */
export function auditRepos(config) {
  return config.targets.map((t) => t.repo);
}

/** `count` repos starting at the day's place in the rotation, so every repo comes up in turn. */
export function rotation(repos, now, count) {
  const day = Math.floor((now.getTime() + SEOUL_OFFSET_MS) / 86_400_000);
  const first = (day * count) % repos.length;
  return Array.from({ length: Math.min(count, repos.length) }, (_, i) => repos[(first + i) % repos.length]);
}

// ---- the prompt and the answer ----

export function auditPrompt(repo) {
  return [
    `Audit the repository ${repo}, cloned read-only at /workspace/repo. Read AGENTS.md (and AGENTS.project.md if present) first; they say how this repo is built and which rules apply.`,
    'Look for real problems that a maintainer would fix: security issues, correctness bugs, broken accessibility, missing input checks, dead or duplicated code, and broken rules from AGENTS.md. Run read-only commands only (ls, cat, grep, find, git log). Do not install packages or run the app.',
    `Report at most ${MAX_FINDINGS} findings, most important first. Each one must be verified in the code: give the file paths and line numbers and say exactly what goes wrong and when. Leave out style opinions and anything you are not sure about. Zero findings is a good answer when nothing is wrong.`,
    'Use the type "security" for anything a person could abuse (access control, injection, data or secret exposure, missing input checks, missing limits), and whenever you are unsure. Describe such a problem only in its own security finding, never in another one.',
    'Finish with one fenced ```json block and nothing after it, in this shape:',
    '{"findings":[{"title":"Short imperative issue title, at most 80 characters","severity":"high|medium|low","type":"security|feature|chore|docs","body":"Markdown: what is wrong, where (path:line), how it fails, and a suggested fix"}]}',
  ].join('\n');
}

const SEVERITY_PRIORITY = { high: 'priority/P1', medium: 'priority/P2', low: 'priority/P3' };
const TYPES = new Set(['security', 'feature', 'chore', 'docs']);

/** The findings from the agent's final text: the last ```json block, checked and cut to at most 5. */
export function parseFindings(text) {
  const blocks = [...String(text).matchAll(/```json\s*([\s\S]*?)```/g)];
  if (blocks.length === 0) throw new Error('the agent answer has no json block');
  let data;
  try {
    data = JSON.parse(blocks.at(-1)[1]);
  } catch {
    // The parser's own message quotes the text, and the text can describe a security problem.
    throw new Error('the json block of the agent answer does not parse');
  }
  if (!Array.isArray(data?.findings)) throw new Error('the json block has no findings list');
  return data.findings
    .filter((f) => f && typeof f.title === 'string' && f.title.trim() && typeof f.body === 'string' && f.body.trim())
    .slice(0, MAX_FINDINGS)
    .map((f) => ({
      title: f.title.trim().slice(0, 120),
      body: f.body.trim(),
      priority: SEVERITY_PRIORITY[f.severity] ?? 'priority/P3',
      type: TYPES.has(f.type) ? `type/${f.type}` : 'type/security',
    }));
}

const norm = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Findings whose title is not already an open issue (case and punctuation ignored). */
export function newFindings(findings, openTitles) {
  const open = new Set(openTitles.map(norm));
  return findings.filter((f) => !open.has(norm(f.title)));
}

export function issueBody(finding, repo, sessionId) {
  return [
    '## Summary',
    finding.title,
    '',
    '## Why',
    finding.body,
    '',
    '## Tasks',
    '- [ ] Confirm the problem in the code, then fix it with a test.',
    '',
    '## Done when',
    '- [ ] The described failure no longer happens and a test covers it.',
    '',
    '## Blocked by',
    '- None',
    '',
    '## Notes',
    `- Priority: ${finding.priority.replace('priority/', '')} — from the severity the audit gave; re-check it`,
    '- Parent issue: (linked epic) agent audit',
    `- Found by the scheduled agent audit of ${repo} (sirloinbh/project-standards#1720, Managed Agents session ${sessionId}). The agent can be wrong: close the issue as not planned if the finding does not hold.`,
  ].join('\n');
}

/** Security findings (an unknown or missing type counts as one) apart from the ones that may be public. */
export function splitFindings(findings) {
  return { open: findings.filter((f) => f.type !== 'type/security'), secret: findings.filter((f) => f.type === 'type/security') };
}

// ---- Claude Managed Agents ----

function claude(key, fetchImpl = fetch) {
  return async (method, p, body) => {
    const response = await fetchImpl(`${API}${p}`, {
      method,
      headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'managed-agents-2026-04-01', 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Claude API ${method} ${p.split('?')[0]} failed: ${response.status} ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  };
}

async function listAll(api, p) {
  const out = [];
  let page;
  for (let i = 0; i < 50; i++) {
    const res = await api('GET', `${p}${p.includes('?') ? '&' : '?'}limit=100${page ? `&page=${encodeURIComponent(page)}` : ''}`);
    out.push(...(res?.data ?? []));
    page = res?.next_page;
    if (!page) break;
  }
  return out;
}

const TOOLS = [{ type: 'agent_toolset_20260401', configs: [{ name: 'web_search', enabled: false }, { name: 'web_fetch', enabled: false }] }];
const SYSTEM = 'You are a careful code auditor for a personal portfolio of TypeScript web apps. You only read code and report verified problems.';

/** The environment and the agent, created once and found by name later; the agent's model follows the plan. */
async function ensureAgent(api, model) {
  const environments = await listAll(api, '/environments');
  const environment = environments.find((e) => e.name === ENV_NAME && !e.archived_at) ?? (await api('POST', '/environments', { name: ENV_NAME, config: { type: 'cloud', networking: { type: 'limited' } } }));
  const agents = (await api('GET', '/agents'))?.data ?? [];
  let agent = agents.find((a) => a.name === AGENT_NAME && !a.archived_at);
  if (!agent) agent = await api('POST', '/agents', { name: AGENT_NAME, model, system: SYSTEM, tools: TOOLS });
  else if ((agent.model?.id ?? agent.model) !== model) agent = await api('POST', `/agents/${agent.id}`, { model });
  return { environmentId: environment.id, agentId: agent.id };
}

/** Dollars of every session of the audit agent since `start`. runSession archives each one, and the list leaves archived sessions out by default. */
export async function spentThisCycle(api, agentId, start) {
  const sessions = await listAll(api, `/sessions?agent_id=${agentId}&include_archived=true&order=desc`);
  return sessions.filter((s) => new Date(s.created_at) >= start).reduce((sum, s) => sum + sessionCostUsd(s), 0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One session: mount the repo, ask, wait for the end of the turn, return the agent's text. Archives the session. */
async function runSession(api, ids, repo, capCents) {
  const session = await api('POST', '/sessions', {
    agent: ids.agentId,
    environment_id: ids.environmentId,
    title: `audit ${repo}`,
    budget: { type: 'limit', max_list_cost: { amount: String(capCents), currency: 'USD' } },
    resources: [{ type: 'github_repository', url: `https://github.com/${repo}`, mount_path: '/workspace/repo' }],
  });
  try {
    await api('POST', `/sessions/${session.id}/events?beta=true`, { events: [{ type: 'user.message', content: [{ type: 'text', text: auditPrompt(repo) }] }] });
    const started = Date.now();
    for (;;) {
      await sleep(POLL_MS);
      const events = await listAll(api, `/sessions/${session.id}/events?beta=true`);
      const idle = events.findLast((e) => e.type === 'session.status_idle');
      const error = events.find((e) => e.type === 'session.error');
      if (error) throw new Error(`session error: ${error.error?.message ?? 'unknown'}`);
      if (idle && ['end_turn', 'budget_reached'].includes(idle.stop_reason?.type)) {
        const text = events.filter((e) => e.type === 'agent.message').flatMap((e) => e.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
        return { id: session.id, text, stop: idle.stop_reason.type };
      }
      if (Date.now() - started > SESSION_TIMEOUT_MS) {
        await api('POST', `/sessions/${session.id}/events?beta=true`, { events: [{ type: 'user.interrupt' }] }).catch(() => {});
        throw new Error('the session did not finish in time');
      }
    }
  } finally {
    await sleep(2000);
    await api('POST', `/sessions/${session.id}/archive`).catch(() => {});
  }
}

// ---- GitHub ----

async function ensureEpic(gh, repo) {
  const open = (await gh('GET', `/repos/${repo}/issues?state=open&labels=epic&per_page=100`)) ?? [];
  const found = open.find((i) => i.title === EPIC_TITLE);
  if (found) return found;
  return gh('POST', `/repos/${repo}/issues`, {
    title: EPIC_TITLE,
    labels: ['epic', 'priority/P3', 'type/chore', 'area/app'],
    body: [
      '## Summary',
      'Problems found by the scheduled Claude agent audit (sirloinbh/project-standards#1720) are linked here as sub-issues.',
      '',
      '## Why',
      'A Managed Agent reads this repo on a rotation paid by the agents credit (ADR-0036) and files verified findings. Each sub-issue says which session found it.',
      '',
      '## Tasks',
      'Work issues are linked as sub-issues.',
      '',
      '## Done when',
      '- [ ] Keep open even when all sub-issues are closed: the audit adds new ones over time.',
      '',
      '## Blocked by',
      '- None',
      '',
      '## Notes',
      '- Priority: P3 — the parent takes the highest priority of its open sub-issues',
      '- Parent issue: None (this is the area parent)',
    ].join('\n'),
  });
}

async function openTitles(gh, repo) {
  const titles = [];
  for (let page = 1; page <= 10; page++) {
    const batch = (await gh('GET', `/repos/${repo}/issues?state=open&per_page=100&page=${page}`)) ?? [];
    titles.push(...batch.map((i) => i.title));
    if (batch.length < 100) break;
  }
  return titles;
}

async function fileFindings(gh, repo, findings, sessionId, audited = repo) {
  const fresh = newFindings(findings, await openTitles(gh, repo));
  if (fresh.length === 0) return [];
  const epic = await ensureEpic(gh, repo);
  const filed = [];
  for (const f of fresh) {
    const body = issueBody(f, audited, sessionId).replace('(linked epic)', `#${epic.number}`);
    const issue = await gh('POST', `/repos/${repo}/issues`, { title: f.title, body, labels: [f.priority, f.type, 'area/app'] });
    await gh('POST', `/repos/${repo}/issues/${epic.number}/sub_issues`, { sub_issue_id: issue.id });
    filed.push(issue.html_url);
  }
  return filed;
}

/**
 * Reports and files the findings of one repo. Nothing about a security finding reaches `report`; they are only
 * counted in `tally`. When they cannot be filed privately they are counted as unfiled and filed nowhere.
 * `clientFor(repo)` gives a GitHub client that can write issues in that repo.
 */
export async function publishFindings({ repo, findings, sessionId, dryRun, clientFor, report, tally }) {
  const { open, secret } = splitFindings(findings);
  for (const f of open) report(`  - [${f.priority}] ${f.title}`);
  tally.security += secret.length;
  if (dryRun) return;
  if (secret.length > 0) {
    try {
      const name = repo.split('/')[1];
      const titled = secret.map((f) => ({ ...f, title: `${f.title} (${name})` }));
      await fileFindings(await clientFor(PRIVATE_REPO), PRIVATE_REPO, titled, sessionId, repo);
    } catch {
      // No error text: a GitHub error answer can repeat parts of the request.
      tally.unfiled += secret.length;
    }
  }
  if (open.length === 0) return;
  for (const url of await fileFindings(await clientFor(repo), repo, open, sessionId)) report(`  - filed ${url}`);
}

// ---- main ----

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const only = args.includes('--repo') ? args[args.indexOf('--repo') + 1] : undefined;
  const key = process.env.ANTHROPIC_API_KEY_AGENTS;
  if (!key) {
    console.log('agent-audit: ANTHROPIC_API_KEY_AGENTS is not set; nothing to do');
    process.exit(0);
  }
  const budget = Number(process.env.AGENT_CREDIT_BUDGET_USD || 200);
  const cycleDay = Number(process.env.AGENT_CREDIT_CYCLE_DAY || 1);
  const now = new Date();
  const api = claude(key);
  const summary = [];
  const report = (line) => (console.log(line), summary.push(line));
  // The pace needs the agent's sessions, so the agent is found (or made) with the normal model first.
  let ids = await ensureAgent(api, planFor('normal').model);
  const spent = await spentThisCycle(api, ids.agentId, cycleBounds(now, cycleDay).start);
  const pace = paceLevel(spent, budget, cycleDay, now);
  report(`agent-audit: cycle ${pace.start.toISOString().slice(0, 10)} to ${pace.end.toISOString().slice(0, 10)}, spent $${spent.toFixed(2)} of $${budget}, target $${pace.target.toFixed(2)}, level ${pace.level}`);
  const plan = planFor(pace.level);
  if (!plan) {
    report('agent-audit: the usable credit is spent; no audit this run');
  } else {
    ids = await ensureAgent(api, plan.model);
    const config = JSON.parse(fs.readFileSync(path.join(root, 'sync.config.json'), 'utf8'));
    const repos = only ? [only.includes('/') ? only : `sirloinbh/${only}`] : rotation(auditRepos(config), now, plan.repos);
    let failed = 0;
    const tally = { security: 0, unfiled: 0 };
    const clientFor = async (target) => {
      const { token } = await getInstallationToken({ appId: process.env.SYNC_APP_ID, privateKey: process.env.SYNC_APP_PRIVATE_KEY, repo: target, permissions: { issues: 'write' } });
      return createClient({ token });
    };
    for (const repo of repos) {
      try {
        const result = await runSession(api, ids, repo, plan.capCents);
        const findings = parseFindings(result.text);
        report(`- ${repo}: ${splitFindings(findings).open.length} public finding(s) with ${plan.model} (session ${result.id}, ${result.stop})`);
        await publishFindings({ repo, findings, sessionId: result.id, dryRun, clientFor, report, tally });
      } catch (error) {
        failed++;
        report(`- ${repo}: failed (${error.message})`);
      }
    }
    report(`agent-audit: ${tally.security} security finding(s) in this run, ${dryRun ? 'none filed (dry run)' : `${tally.security - tally.unfiled} handled privately, ${tally.unfiled} not filed`}`);
    if (tally.unfiled > 0) report('agent-audit: read the unfiled findings in the Claude Console sessions above');
    if (failed === repos.length || tally.unfiled > 0) process.exitCode = 1;
  }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary.join('\n')}\n`);
}
