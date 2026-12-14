// Scheduled host checks (#1609). Usage: node scripts/host-check.mjs [--out <file>] [--json]
// Probes every active app and shared service host from the registry, appends the report to the job summary and exits 1
// when a check fails that scripts/host-check-known.json does not list.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapLimit } from './lib/github-app.mjs';
import { evaluateHost, hostsOf, judge, probeHost, renderHostReport } from './lib/host-check.mjs';
import { loadAll } from './lib/registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function main() {
  const { data } = loadAll(root);
  const known = JSON.parse(fs.readFileSync(path.join(root, 'scripts/host-check-known.json'), 'utf8')).hosts;
  const now = new Date();
  const results = await mapLimit(hostsOf(data), async (host) => ({ host, checks: evaluateHost(await probeHost(host), now) }), 4);
  const verdict = judge(results, known);
  const markdown = renderHostReport(results, verdict, now);
  if (process.argv.includes('--json')) console.log(JSON.stringify(results, null, 1));
  else process.stdout.write(markdown);
  const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
  if (out) fs.writeFileSync(out, markdown);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  if (verdict.regressions.length) {
    console.error(`::error::${verdict.regressions.length} host check regression(s): ${verdict.regressions.map((r) => `${r.host} ${r.id}`).join(', ')}`);
    return 1;
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
