// Checks registry, versions, sync config, and templates/index.json against them, and the app counts in the instruction files.
// Exits 1 on any error.
// Usage: node scripts/registry-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appCountErrors, INSTRUCTION_FILES } from './lib/app-count.mjs';
import { indexErrors } from './lib/index-check.mjs';
import { checkAll, loadAll } from './lib/registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const all = loadAll(root);
const { errors, warnings } = checkAll(all);
if (!errors.length) {
  const index = JSON.parse(fs.readFileSync(path.join(root, 'templates/index.json'), 'utf8'));
  errors.push(...indexErrors(index, all.data.sync, all.schemas.projects));
  const rules = fs.readdirSync(path.join(root, '.claude/rules')).filter((name) => name.endsWith('.md')).map((name) => `.claude/rules/${name}`);
  const texts = Object.fromEntries([...INSTRUCTION_FILES, ...rules].map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
  errors.push(...appCountErrors(texts, all.data.projects.projects.filter((p) => p.status !== 'retired').length));
}

for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.error(`error: ${e}`);
if (errors.length) {
  console.error(`\nregistry-check: ${errors.length} error(s). Fix registry/, versions.json, sync.config.json, templates/index.json, or the file named above.`);
  process.exit(1);
}
console.log('registry-check: ok');
