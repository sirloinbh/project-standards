// Tests for the GitHub metadata registry, its comparison and the apply script (#1307).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { metadataCell } from '../lib/compliance.mjs';
import { desiredMetadata, liveMetadata, metadataCalls, metadataProblems } from '../lib/repo-metadata.mjs';
import { loadAll } from '../lib/registry.mjs';
import { validate } from '../lib/schema.mjs';
import { run } from '../repo-metadata.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { data } = loadAll(root);
const desired = desiredMetadata(root, data);

test('registry/repo-metadata.json matches its schema and covers every sync target', () => {
  const file = JSON.parse(fs.readFileSync(path.join(root, 'registry/repo-metadata.json'), 'utf8'));
  const schema = JSON.parse(fs.readFileSync(path.join(root, 'registry/repo-metadata.schema.json'), 'utf8'));
  assert.deepEqual(validate(schema, file), []);
  for (const t of data.sync.targets) assert.ok(desired[t.repo.split('/')[1]], `${t.repo} has no metadata entry`);
  for (const [name, m] of Object.entries(desired)) assert.ok(!/[\u3131-\uD79D]/.test(m.description + m.topics.join('')), `${name} is not English`);
});

test('an app and a shared service get their live address as the homepage; a repo without a subdomain gets none', () => {
  assert.equal(desired['workout-memo'].homepage, 'https://workout-memo.daysofme.com');
  assert.equal(desired['shared-auth'].homepage, 'https://auth.daysofme.com');
  assert.equal(desired['develop-skill'].homepage, 'https://wiki.daysofme.com/');
  assert.equal(desired['project-standards'].homepage, null);
});

const live = (over = {}) => liveMetadata({ description: 'd', homepage: '', topics: [], license: { spdx_id: 'MIT' }, ...over });

test('drift is named: description, homepage, topics and a missing license', () => {
  const want = { description: 'A thing that does stuff for the portfolio.', homepage: 'https://a.daysofme.com', topics: ['a', 'b', 'c'] };
  assert.deepEqual(metadataProblems(want, live({ description: want.description, homepage: 'https://a.daysofme.com/', topics: ['c', 'b', 'a'] })), []);
  const problems = metadataProblems(want, live({ license: null }));
  assert.deepEqual(problems, ['description differs', 'homepage is not https://a.daysofme.com', 'topics differ', 'no license detected']);
  assert.equal(liveMetadata({ license: { spdx_id: 'NOASSERTION' } }).license, null);
  assert.equal(metadataCell({ metadata: [] }), '✓');
  assert.equal(metadataCell({ metadata: ['topics differ', 'no license detected'] }), '✗ 2');
  assert.equal(metadataCell({ metadata: null }), '—');
  assert.equal(metadataCell({ metadataError: 'x' }), 'unknown');
});

test('only the differing parts are sent, and a dry run sends nothing', async () => {
  const want = { description: 'A thing that does stuff for the portfolio.', homepage: null, topics: ['a', 'b', 'c'] };
  assert.deepEqual(metadataCalls('o/r', want, live({ description: want.description, topics: ['a'] })).map((c) => c.method), ['PUT']);
  assert.deepEqual(metadataCalls('o/r', want, live({ description: want.description, topics: ['a', 'b', 'c'] })), []);
  const sent = [];
  const api = async (method, p, body) => {
    if (method === 'GET') return p.endsWith('/gone') ? null : { description: 'old', homepage: '', topics: [], license: null };
    sent.push([method, p, body]);
    return {};
  };
  const lines = await run({ api, desired: { r: want, gone: want }, owner: 'o' });
  assert.match(lines[0], /would update PATCH r \(description\); PUT topics \(names\)/);
  assert.match(lines[1], /not found/);
  assert.equal(sent.length, 0);
  await run({ api, desired: { r: want }, owner: 'o', apply: true });
  assert.deepEqual(sent.map((s) => s[0]), ['PATCH', 'PUT']);
});

test('every repo that gets the common templates receives a LICENSE file', () => {
  assert.match(fs.readFileSync(path.join(root, 'templates/common/LICENSE'), 'utf8'), /^MIT License/);
});
