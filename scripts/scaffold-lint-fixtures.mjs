// Lints fixture sources through the real ESLint of a rendered scaffold (or any app checkout) and fails when a rule the
// managed config promises does not fire (#1346, #1406): a lucide-react icon the shared icon map covers, a route that
// imports another route, a non-HTTP caller that imports a route, and a feature that imports another feature's internals.
// It also checks that allowed imports pass. The checkout needs its dependencies installed and `boundaries` turned on
// (CI flips the flag in the scaffold's eslint.config.mjs before running this).
// Usage: node scripts/scaffold-lint-fixtures.mjs <checkout dir>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const FIXTURES = [
  { name: 'a lucide-react icon the icon map covers', file: 'frontend/src/zz-fixture.tsx', code: "import { Pen } from 'lucide-react';\nexport const Icon = Pen;\n", fails: /EditIcon/ },
  { name: 'a route importing another route', file: 'backend/src/routes/zz-fixture.ts', code: "import { journal } from './journal.js';\nexport const goals = journal;\n", fails: /rout/i },
  { name: 'a job importing a route', file: 'backend/src/jobs/zz-fixture.ts', code: "import { goals } from '../routes/goals.js';\nexport const job = goals;\n", fails: /rout/i },
  { name: 'a feature importing another feature internals', file: 'frontend/src/journal/zz-fixture.ts', code: "import { row } from '../goals/row';\nexport const x = row;\n", fails: /./ },
  { name: 'a nested file importing another feature internals', file: 'frontend/src/journal/parts/zz-fixture.ts', code: "import { row } from '../../goals/row';\nexport const x = row;\n", fails: /only through its index/ },
  {
    name: 'allowed imports from a nested folder: shared folders, the contract, the own feature, another feature index',
    file: 'frontend/src/journal/parts/zz-fixture-ok.ts',
    code: "import { link } from '../../components/external-link/external-link';\nimport { goals } from '../../goals';\nimport { api } from '../../lib/api';\nimport { entry } from '../../../../shared/contract';\nimport { row } from '../rows/row';\nexport const x = [api, entry, goals, link, row];\n",
    fails: null,
  },
  { name: 'an allowed import of the contract', file: 'frontend/src/journal/zz-fixture-contract.ts', code: "import { entry } from '../../../shared/contract';\nexport const x = entry;\n", fails: null },
  { name: 'an allowed route import of ./shared', file: 'backend/src/routes/zz-fixture-ok.ts', code: "import { shared } from './shared.js';\nexport const goals = shared;\n", fails: null },
  { name: 'an allowed feature import of another feature index and lib', file: 'frontend/src/journal/zz-fixture-ok.ts', code: "import { goals } from '../goals';\nimport { api } from '../lib/api';\nexport const x = [goals, api];\n", fails: null },
  { name: 'an icon from the shared map', file: 'frontend/src/zz-fixture-ok.tsx', code: "import { EditIcon } from './lib/icons';\nexport const Icon = EditIcon;\n", fails: null },
];

/** Returns one line per fixture that did not behave as expected; empty when all did. */
export async function lintFixtureProblems(dir) {
  const { ESLint } = await import(pathToFileURL(path.join(dir, 'node_modules', 'eslint', 'lib', 'api.js')).href);
  const eslint = new ESLint({ cwd: dir });
  const problems = [];
  // The type-aware rules need real files that the tsconfig includes, so the fixtures are written and removed again.
  const written = [];
  try {
    for (const fixture of FIXTURES) {
      const file = path.join(dir, fixture.file);
      if (fs.existsSync(file)) throw new Error(`${fixture.file} already exists in ${dir}`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, fixture.code);
      written.push(file);
    }
    const results = await eslint.lintFiles(written);
    for (const fixture of FIXTURES) {
      const result = results.find((r) => r.filePath === path.join(dir, fixture.file));
      check(fixture, result, problems);
    }
  } finally {
    for (const file of written) fs.rmSync(file, { force: true });
  }
  return problems;
}

function check(fixture, result, problems) {
  const restricted = result.messages.filter((m) => m.ruleId === 'no-restricted-imports');
  const fatal = result.messages.filter((m) => m.fatal);
  if (fatal.length) problems.push(`${fixture.name}: ESLint could not read the fixture (${fatal[0].message})`);
  else if (fixture.fails === null && restricted.length) problems.push(`${fixture.name}: should pass but failed (${restricted[0].message})`);
  else if (fixture.fails && !restricted.some((m) => fixture.fails.test(m.message))) problems.push(`${fixture.name}: should fail no-restricted-imports but did not`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const dir = path.resolve(process.argv[2] ?? '.');
  const problems = await lintFixtureProblems(dir);
  if (problems.length) {
    for (const problem of problems) console.error(`error: ${problem}`);
    process.exit(1);
  }
  console.log(`scaffold-lint-fixtures: ${FIXTURES.length} fixtures behave as expected in ${dir}`);
}
