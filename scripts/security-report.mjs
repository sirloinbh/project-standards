// Daily security report (#1611). Usage: node scripts/security-report.mjs
// Reads the open Dependabot, code scanning and secret scanning alerts of every sync target (and this repo) and writes the
// list to one rolling issue in the private shared-security repo. This repo and its workflow logs are public, so the output
// is a pass or fail line only: no alert, repo name or link. Exits 1 when a critical alert is older than 7 days, when the token is
// rejected or reads no repo for a kind of alert (#1812), or when the private report cannot be written.
// Needs SECURITY_ALERTS_TOKEN (a read-only token for security alerts, a user step, #1611; with none the report is
// skipped) and SYNC_APP_ID / SYNC_APP_PRIVATE_KEY for the issue.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, getInstallationToken, mapLimit } from './lib/github-app.mjs';
import { loadAll } from './lib/registry.mjs';
import { collectAll, publishPrivately, renderReport, TokenRejected } from './lib/security-report.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CENTRAL = 'sirloinbh/project-standards';
export const PRIVATE_REPO = 'sirloinbh/shared-security';

/** The sync targets plus this repo, without duplicates. */
export const reportRepos = (data) => [...new Set([CENTRAL, ...data.sync.targets.map((t) => t.repo)])];

/** `privateClient()` gives a GitHub client that can write issues in PRIVATE_REPO. `print` receives everything public. */
export async function run({ alertsApi, repos, privateClient, print, now = new Date() }) {
  let report;
  try {
    report = renderReport(await collectAll(alertsApi, repos, mapLimit), now);
    await publishPrivately(await privateClient(), PRIVATE_REPO, report);
  } catch (error) {
    if (error instanceof TokenRejected) {
      print('::error::security report: fail (GitHub rejected SECURITY_ALERTS_TOKEN: it is expired or wrong)');
      return 1;
    }
    // No error text: it can name a repo or repeat parts of the report.
    print('::error::security report: fail (the private report could not be written)');
    return 1;
  }
  if (report.unread.length) {
    print(`::error::security report: fail (SECURITY_ALERTS_TOKEN reads no repo for: ${report.unread.join(', ')})`);
    return 1;
  }
  if (report.overdue.length) {
    print('::error::security report: fail (see the private report)');
    return 1;
  }
  print('security report: pass');
  return 0;
}

async function main() {
  const token = process.env.SECURITY_ALERTS_TOKEN;
  if (!token) {
    console.log('SECURITY_ALERTS_TOKEN is not set: skipping the security report (#1611).');
    return 0;
  }
  const { data } = loadAll(root);
  return run({
    alertsApi: createClient({ token }),
    repos: reportRepos(data),
    privateClient: async () => {
      const app = await getInstallationToken({ appId: process.env.SYNC_APP_ID, privateKey: process.env.SYNC_APP_PRIVATE_KEY, repo: PRIVATE_REPO, permissions: { issues: 'write' } });
      return createClient({ token: app.token });
    },
    print: (line) => {
      console.log(line);
      if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line.replace('::error::', '')}\n`);
    },
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
