// Daily security report (#1611). Usage: SECURITY_ALERTS_TOKEN=<read-only token> node scripts/security-report.mjs [--out <file>]
// Lists the open Dependabot, code scanning and secret scanning alerts of every sync target (and this repo), prints the
// markdown, appends it to the job summary, and exits 1 when a critical alert is older than 7 days.
// The token is a fine-grained read-only token for security alerts (a user step, #1611); with none the report is skipped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, mapLimit } from './lib/github-app.mjs';
import { loadAll } from './lib/registry.mjs';
import { collectAll, renderReport } from './lib/security-report.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CENTRAL = 'sirloinbh/project-standards';

/** The sync targets plus this repo, without duplicates. */
export const reportRepos = (data) => [...new Set([CENTRAL, ...data.sync.targets.map((t) => t.repo)])];

async function main() {
  const token = process.env.SECURITY_ALERTS_TOKEN;
  if (!token) {
    console.log('SECURITY_ALERTS_TOKEN is not set: skipping the security report (#1611).');
    return 0;
  }
  const { data } = loadAll(root);
  const api = createClient({ token });
  const collected = await collectAll(api, reportRepos(data), mapLimit);
  const { markdown, overdue } = renderReport(collected);
  process.stdout.write(markdown);
  const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
  if (out) fs.writeFileSync(out, markdown);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  if (overdue.length) {
    console.error(`::error::${overdue.length} critical alert(s) open for more than 7 days: ${overdue.map((a) => `${a.repo}#${a.number}`).join(', ')}`);
    return 1;
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
