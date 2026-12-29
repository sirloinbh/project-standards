// Checks GitHub Actions workflow files without external tools:
// every `uses:` is pinned to a commit SHA listed in versions.json, and every workflow
// declares top-level permissions, every `runs-on:` uses versions.json "runner",
// and every job with a runner has `timeout-minutes`. Covers .github/workflows/ and workflow templates.
// Usage: node scripts/check-workflows.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function workflowFiles(root) {
  const out = [];
  const visit = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) visit(full);
      else if (/\.ya?ml(\.tmpl)?$/.test(e.name) && full.split(path.sep).join('/').includes('.github/workflows')) out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  visit(path.join(root, '.github'));
  visit(path.join(root, 'templates'));
  return out.sort();
}

/**
 * Returns problems for one workflow text. `actions` is versions.json "actions";
 * `runner` is versions.json "runner" (every `runs-on:` must use it when given);
 * `windowsRunner` is the optional pinned Windows runner, also accepted when given.
 */
export function checkWorkflow(file, text, actions, runner, windowsRunner) {
  const problems = [];
  const pinned = new Map(Object.values(actions).map((a) => [a.repo, a]));
  const runners = [runner, windowsRunner].filter(Boolean);
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const r = /^\s*runs-on:\s*([^\s#]+)/.exec(line);
    if (r && runner && !runners.includes(r[1].replace(/^['"]|['"]$/g, ''))) problems.push(`${file}:${i + 1}: runs-on must be ${runners.join(' or ')} (versions.json runner), got ${r[1]}`);
    const m = /^\s*(?:-\s*)?uses:\s*([^\s#]+)(?:\s*#\s*(\S+))?/.exec(line);
    if (!m) continue;
    const [, ref, comment] = m;
    const where = `${file}:${i + 1}`;
    if (ref.startsWith('./') || ref.startsWith('sirloinbh/project-standards/')) continue; // local or central reusable workflow
    const [repo, version] = ref.split('@');
    const expected = pinned.get(repo);
    if (!expected) problems.push(`${where}: ${repo} is not listed in versions.json actions`);
    else if (version !== expected.sha) problems.push(`${where}: ${repo} must be pinned to ${expected.sha} (${expected.version}), got ${version}`);
    else if (comment !== expected.version) problems.push(`${where}: add the version comment "# ${expected.version}"`);
  }
  if (!/^permissions:/m.test(text)) problems.push(`${file}: top-level permissions are missing`);
  problems.push(...expressionsInRun(file, text), ...jobsWithoutTimeout(file, text));
  return problems;
}

// Without `timeout-minutes` a job that hangs runs for GitHub's default of 6 hours and holds
// its concurrency group, so later runs wait behind it (#1803). A job that calls a reusable
// workflow has no `runs-on` and cannot take a limit; the jobs it calls have their own.
export function jobsWithoutTimeout(file, text) {
  const problems = [];
  let inJobs = false;
  let job = null;
  const finish = () => {
    if (job?.runner && !job.timeout) problems.push(`${file}:${job.line}: job ${job.name} has no timeout-minutes`);
    job = null;
  };
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (/^[^\s#]/.test(line)) {
      finish();
      inJobs = /^jobs:/.test(line);
    }
    if (!inJobs) continue;
    const name = /^ {2}(['"]?)([\w-]+)\1:/.exec(line);
    if (name) {
      finish();
      job = { name: name[2], line: i + 1 };
    } else if (job && /^ {4}runs-on:/.test(line)) job.runner = true;
    else if (job && /^ {4}timeout-minutes:\s*[^\s#]/.test(line)) job.timeout = true;
  }
  finish();
  return problems;
}

// `${{ }}` inside a run script is pasted into the shell before it runs, so a tag name, branch
// name, or input can inject commands. Values must reach scripts through `env:` instead.
export function expressionsInRun(file, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  let blockIndent = -1; // indent of a multi-line `run: |` key while inside its body
  lines.forEach((line, i) => {
    const indent = line.length - line.trimStart().length;
    if (blockIndent >= 0) {
      if (line.trim() === '' || indent > blockIndent) {
        if (line.includes('${{')) problems.push(`${file}:${i + 1}: \${{ }} inside a run script; pass it through env: instead`);
        return;
      }
      blockIndent = -1;
    }
    const m = /^(\s*)(?:-\s*)?run:\s*(.*)$/.exec(line);
    if (!m) return;
    if (/^[|>][-+]?\s*$/.test(m[2])) blockIndent = indent + (line.trimStart().startsWith('-') ? 2 : 0);
    else if (m[2].includes('${{')) problems.push(`${file}:${i + 1}: \${{ }} inside a run script; pass it through env: instead`);
  });
  return problems;
}

export function checkAll(root) {
  const { actions, runner, windowsRunner } = JSON.parse(fs.readFileSync(path.join(root, 'versions.json'), 'utf8'));
  return workflowFiles(root).flatMap((file) => checkWorkflow(file, fs.readFileSync(path.join(root, file), 'utf8'), actions, runner, windowsRunner));
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const problems = checkAll(root);
  for (const p of problems) console.error(`error: ${p}`);
  if (problems.length) process.exit(1);
  console.log(`check-workflows: ok (${workflowFiles(root).length} files)`);
}
