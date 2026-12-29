import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import { remoteStatuses } from '../compliance.mjs';
import { createClient } from '../lib/github-app.mjs';
import { buildManifest, MANIFEST_PATH } from '../lib/manifest.mjs';
import { openRemote } from '../lib/remote-repo.mjs';
import { readTarGz } from '../lib/tar.mjs';
import { fakeRepo, tarGz } from './fake-github.mjs';

// The compliance run reads each repo as one archive, so it stays below the App's hourly request limit (#1799).

test('files are read from a repository archive, long paths included', () => {
  const long = `${'d'.repeat(90)}/${'e'.repeat(90)}/f.txt`;
  const record = (text) => {
    let length = text.length + 3;
    while (`${length} ${text}\n`.length !== length) length++;
    return `${length} ${text}\n`;
  };
  const files = readTarGz(tarGz([
    { name: 'pax_global_header', type: 'g', text: record('comment=abc') },
    { name: 'o-r-abc1234/', type: '5' },
    { name: 'a.txt', text: '한글\n' },
    { name: 'empty.txt' },
    { name: 'link', type: '2' },
    { name: 'deep/b.txt', prefix: 'o-r-abc1234/very', text: 'b' },
    { name: 'x', type: 'x', text: record(`mtime=1`) + record(`path=o-r-abc1234/${long}`) },
    { name: 'short', text: 'x'.repeat(513) },
    { name: 'last.txt', text: 'z' },
  ]));
  assert.deepEqual([...files.keys()], ['a.txt', 'empty.txt', 'very/deep/b.txt', long, 'last.txt']);
  assert.equal(files.get('a.txt').toString('utf8'), '한글\n');
  assert.equal(files.get(long).length, 513);
  assert.equal(files.get('last.txt').toString('utf8'), 'z');
});

test('a cut archive is an error, never a repo with missing files', () => {
  const tar = zlib.gunzipSync(tarGz([{ name: 'a.txt', text: 'x'.repeat(2000) }]));
  assert.throws(() => readTarGz(zlib.gzipSync(tar.subarray(0, 1024))), /incomplete/);
  assert.throws(() => readTarGz(zlib.gzipSync(tar.subarray(0, 512 + 2048))), /incomplete/);
});

test('a repo read as an archive sends no request per file', async () => {
  const { api, calls } = fakeRepo('o/r', { 'a.txt': 'one', 'b/c.txt': 'two' });
  const repo = await openRemote(api, 'o/r');
  await repo.fetchArchive();
  assert.equal(await repo.fetchText('a.txt'), 'one');
  assert.equal(await repo.fetchText('b/c.txt'), 'two');
  assert.equal(await repo.fetchText('missing.txt'), null);
  assert.equal(calls.filter((c) => c.includes('/git/blobs/')).length, 0);
});

test('the compliance run sends a small, fixed number of requests for a repo with 500 managed files', async () => {
  const contents = Array.from({ length: 500 }, (_, i) => ({ path: `src/f${i}.ts`, mode: 'full', content: `// ${i}\n` }));
  const manifest = buildManifest({ centralSha: 'c0ffee1', profile: 'service', project: null, files: contents });
  const repo = fakeRepo('o/big', { [MANIFEST_PATH]: JSON.stringify(manifest), ...Object.fromEntries(contents.map((f) => [f.path, f.content])), 'src/f7.ts': '// 한글\n' });
  const data = { projects: { projects: [] }, sync: { targets: [{ repo: 'o/big', profile: 'service', project: null }] } };
  const [status] = await remoteStatuses({ data, getClient: async () => repo.api });
  assert.equal(status.unknown, undefined);
  assert.deepEqual(status.problems, ['src/f7.ts: changed']);
  assert.deepEqual(status.korean.files, ['src/f7.ts']);
  // 20 repos at this bound are 1,000 requests, a fifth of the hourly limit.
  assert.ok(repo.calls.length <= 50, `${repo.calls.length} requests`);
});

test('the client downloads an archive as bytes and counts every request, retries included', async () => {
  const bytes = tarGz([{ name: 'a.txt', text: 'x' }]);
  let sent = 0;
  let count = 0;
  const fetchImpl = async () => (++sent === 1 ? new Response('{}', { status: 502 }) : new Response(bytes, { status: 200 }));
  const api = createClient({ token: 't', fetchImpl, sleep: async () => {}, onRequest: () => count++ });
  assert.deepEqual(await api.archive('/repos/o/r/tarball/abc'), bytes);
  assert.equal(count, 2);
  const denied = createClient({ token: 't', fetchImpl: async () => new Response(JSON.stringify({ message: 'Not allowed' }), { status: 403 }) });
  await assert.rejects(denied.archive('/x'), /failed: 403 Not allowed/);
});
