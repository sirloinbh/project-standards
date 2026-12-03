// A small script-based mutation tester (#1340), a pilot with Node built-ins only.
//   node scripts/mutation-pilot.mjs [--file packages/goal-levels/index.mjs] [--tests a.test.mjs,b.test.mjs] [--limit 60] [--seed 1]
// It copies the repo's scripts and package into a temp folder, applies ONE mutation at a time to the target file (an operator or a
// boundary changed), runs the given tests, and reports which mutants survived (the tests still passed). The repo is never modified.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** [pattern, replacement, name]: each match of the pattern is one mutation site. Comments and strings are skipped by the caller. */
export const OPERATORS = [
  [/ >= /g, ' > ', '>= to >'],
  [/ <= /g, ' < ', '<= to <'],
  [/ > /g, ' >= ', '> to >='],
  [/ < /g, ' <= ', '< to <='],
  [/ === /g, ' !== ', '=== to !=='],
  [/ !== /g, ' === ', '!== to ==='],
  [/ \+ /g, ' - ', '+ to -'],
  [/ - /g, ' + ', '- to +'],
  [/ \* /g, ' / ', '* to /'],
  [/ && /g, ' || ', '&& to ||'],
  [/ \|\| /g, ' && ', '|| to &&'],
  [/Math\.min\(/g, 'Math.max(', 'Math.min to Math.max'],
  [/Math\.max\(/g, 'Math.min(', 'Math.max to Math.min'],
  [/Math\.round\(/g, 'Math.floor(', 'Math.round to Math.floor'],
  [/\btrue\b/g, 'false', 'true to false'],
  [/\bfalse\b/g, 'true', 'false to true'],
];

/** Lines that hold code: not blank, not a comment, not an import or export-only line, not a throw (messages are not behaviour). */
const isCode = (line) => line.trim() !== '' && !/^\s*(\/\/|\*|\/\*)/.test(line) && !/^\s*throw /.test(line) && !/^\s*if \(.*\) throw /.test(line);

/** Every mutation site of the source: { line, name, mutated }. */
export function mutants(source) {
  const lines = source.split('\n');
  const out = [];
  lines.forEach((line, index) => {
    if (!isCode(line)) return;
    const code = line.replace(/\/\/.*$/, '');
    for (const [pattern, replacement, name] of OPERATORS) {
      for (const match of code.matchAll(pattern)) {
        const mutated = lines.slice();
        mutated[index] = code.slice(0, match.index) + replacement + code.slice(match.index + match[0].length) + line.slice(code.length);
        out.push({ line: index + 1, name, text: mutated.join('\n') });
      }
    }
  });
  return out;
}

/** A small seeded shuffle, so a limited run is repeatable. */
function sample(items, limit, seed) {
  let a = seed >>> 0;
  const random = () => ((a = (a + 0x6d2b79f5) >>> 0), (Math.imul(a ^ (a >>> 15), a | 1) >>> 0) / 4294967296);
  return items.length <= limit ? items : items.map((x) => [random(), x]).sort((p, q) => p[0] - q[0]).slice(0, limit).map(([, x]) => x);
}

/** Runs the tests against each mutant in a temp copy; returns { killed, survived, errors }. */
export function runMutation({ file, tests, limit, seed, run = defaultRun }) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const chosen = sample(mutants(source), limit, seed);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mutation-'));
  try {
    for (const dir of ['scripts', 'packages']) fs.cpSync(path.join(root, dir), path.join(work, dir), { recursive: true, filter: (p) => !p.includes('node_modules') });
    const result = { total: chosen.length, killed: [], survived: [] };
    for (const m of chosen) {
      fs.writeFileSync(path.join(work, file), m.text);
      (run(work, tests) ? result.survived : result.killed).push({ line: m.line, name: m.name });
    }
    return result;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** True when the tests still pass (the mutant survived). A mutant that hangs is killed by the timeout. */
function defaultRun(cwd, tests) {
  const r = spawnSync(process.execPath, ['--test', ...tests], { cwd, encoding: 'utf8', timeout: 60_000 });
  return r.status === 0;
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
  const file = flag('file', 'packages/goal-levels/index.mjs');
  const tests = flag('tests', 'scripts/test/goal-levels.test.mjs,scripts/test/goal-levels-properties.test.mjs').split(',');
  const { total, killed, survived } = runMutation({ file, tests, limit: Number(flag('limit', 60)), seed: Number(flag('seed', 1)) });
  console.log(`mutation score: ${killed.length}/${total} killed (${total ? Math.round((killed.length / total) * 100) : 0} %) on ${file}`);
  for (const s of survived) console.log(`survived: line ${s.line}: ${s.name}`);
}
