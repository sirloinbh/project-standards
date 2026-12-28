import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { overdueImages, renderCompliance } from '../lib/compliance.mjs';
import { loadAll } from '../lib/registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { versions } = loadAll(root).data;

test('every reviewed image is pinned to the branch its review date is about (#1820)', () => {
  assert.ok(versions.imageReview.nginx, 'nginx has a review date');
  for (const [name, { branch }] of Object.entries(versions.imageReview)) assert.match(versions.images[name], new RegExp(`:${branch.replace('.', '\\.')}(\\.\\d+)?-`), name);
});

test('the compliance report flags a branch after its review date (#1820)', () => {
  const imageReview = { nginx: { branch: '1.30', reviewBy: '2027-04-30', note: 'note' } };
  assert.deepEqual(overdueImages(imageReview, '2027-04-30'), []);
  const report = (now) => renderCompliance([], { generatedAt: 'x', centralSha: 'abcdef0', now: new Date(now), imageReview });
  assert.doesNotMatch(report('2027-04-01'), /## Base images/);
  assert.match(report('2027-05-02'), /## Base images[\s\S]*nginx 1\.30: review was due 2027-04-30/);
});
