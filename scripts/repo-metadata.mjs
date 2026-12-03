// Brings the GitHub description, homepage and topics of every repo in registry/repo-metadata.json in step (#1307).
//   node scripts/repo-metadata.mjs            dry run: prints what would change, changes nothing
//   node scripts/repo-metadata.mjs --apply    sends the changes (needs GH_TOKEN or GITHUB_TOKEN with admin on the repos)
// The token is read from the environment and never printed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from './lib/github-app.mjs';
import { desiredMetadata, liveMetadata, metadataCalls } from './lib/repo-metadata.mjs';
import { loadAll } from './lib/registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Plans (and with `apply` sends) the changes; returns one line per repo. */
export async function run({ api, desired, owner = 'sirloinbh', apply = false }) {
  const lines = [];
  for (const [name, want] of Object.entries(desired)) {
    const repo = `${owner}/${name}`;
    const live = await api('GET', `/repos/${repo}`);
    if (!live) {
      lines.push(`${repo}: not found`);
      continue;
    }
    const calls = metadataCalls(repo, want, liveMetadata(live));
    if (!calls.length) {
      lines.push(`${repo}: in step`);
      continue;
    }
    lines.push(`${repo}: ${apply ? 'updating' : 'would update'} ${calls.map((c) => `${c.method} ${c.path.split('/').pop()} (${Object.keys(c.body).join(', ')})`).join('; ')}`);
    if (apply) for (const c of calls) await api(c.method, c.path, c.body);
  }
  return lines;
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const apply = process.argv.includes('--apply');
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) {
    console.error('repo-metadata: set GH_TOKEN (for example from `ghp auth token`) first');
    process.exit(2);
  }
  const { data } = loadAll(root);
  run({ api: createClient({ token }), desired: desiredMetadata(root, data), apply })
    .then((lines) => console.log([...lines, apply ? '' : 'Dry run. Add --apply to send the changes.'].join('\n')))
    .catch((error) => {
      console.error(`repo-metadata: ${error.message}`);
      process.exit(1);
    });
}
