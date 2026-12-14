// Weekly OWASP ZAP baseline scan (#1610). Usage:
//   node scripts/zap-baseline.mjs scan     run the pinned ZAP image (passive baseline) against every reachable host; reports go to zap-out/
//   node scripts/zap-baseline.mjs report   read zap-out/, drop what scripts/zap-allowed.json explains, open one issue per new
//                                          medium or high finding in the repo that owns the host (the sync App; no duplicates)
// The scan is passive: it spiders for one minute and reads the responses; it sends no attack traffic.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, getInstallationToken } from './lib/github-app.mjs';
import { loadAll } from './lib/registry.mjs';
import { findingsOf, issueBody, issueTitle, newFindings, repoOfHost, scanHosts } from './lib/zap.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(process.cwd(), 'zap-out');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

export function scan({ data, run = spawnSync } = {}) {
  const image = data.versions.images.zap;
  const known = readJson('scripts/host-check-known.json').hosts;
  const hosts = scanHosts(data, known);
  fs.mkdirSync(OUT, { recursive: true });
  fs.chmodSync(OUT, 0o777); // the container runs as an unprivileged user
  const errors = [];
  for (const host of hosts) {
    console.log(`zap: scanning ${host}`);
    const r = run('docker', ['run', '--rm', '-v', `${OUT}:/zap/wrk:rw`, image, 'zap-baseline.py', '-t', `https://${host}`, '-J', `${host}.json`, '-m', '1', '-I'], { stdio: 'inherit' });
    if (r.status !== 0 && !fs.existsSync(path.join(OUT, `${host}.json`))) errors.push(host);
  }
  return { hosts, errors };
}

export async function report({ data, getClient, date = new Date().toISOString().slice(0, 10), outDir = OUT }) {
  const allowed = readJson('scripts/zap-allowed.json').allowed;
  const findings = [];
  const missing = [];
  for (const host of scanHosts(data, readJson('scripts/host-check-known.json').hosts)) {
    const file = path.join(outDir, `${host}.json`);
    if (!fs.existsSync(file)) {
      missing.push(host);
      continue;
    }
    findings.push(...findingsOf(JSON.parse(fs.readFileSync(file, 'utf8')), host));
  }
  const fresh = newFindings(findings, allowed);
  console.log(`zap: ${findings.length} medium or high alert(s), ${fresh.length} not in the allowed list, ${missing.length} host(s) without a report`);
  const opened = [];
  for (const f of fresh) {
    const repo = repoOfHost(f.host, data);
    if (!repo) {
      console.warn(`zap: no repo owns ${f.host}; ${f.name} is not filed`);
      continue;
    }
    const api = await getClient(repo);
    const existing = await api('GET', `/repos/${repo}/issues?state=open&labels=${encodeURIComponent('type/security')}&per_page=100`);
    if ((existing ?? []).some((i) => i.title === issueTitle(f))) continue;
    const created = await api('POST', `/repos/${repo}/issues`, { title: issueTitle(f), body: issueBody(f, date), labels: ['type/security', f.riskcode >= 3 ? 'priority/P2' : 'priority/P3'] });
    opened.push(created?.html_url);
    console.log(`zap: opened ${created?.html_url}`);
  }
  return { findings, fresh, missing, opened };
}

async function main() {
  const { data } = loadAll(root);
  const mode = process.argv[2];
  if (mode === 'scan') {
    const { errors } = scan({ data });
    if (errors.length) console.error(`::warning::ZAP could not scan ${errors.join(', ')}`);
    return 0;
  }
  if (mode === 'report') {
    const credentials = { appId: process.env.SYNC_APP_ID, privateKey: process.env.SYNC_APP_PRIVATE_KEY };
    const getClient = async (repo) => createClient({ token: (await getInstallationToken({ ...credentials, repo })).token });
    const { missing } = await report({ data, getClient });
    if (missing.length) {
      console.error(`::error::no ZAP report for ${missing.join(', ')}`);
      return 1;
    }
    return 0;
  }
  console.error('usage: zap-baseline.mjs scan|report');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
