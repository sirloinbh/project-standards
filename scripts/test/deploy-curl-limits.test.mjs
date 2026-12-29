// No curl call of the deploy scripts may wait without a limit: they run while holding a lock all apps share (#1811).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { backupRun, canRunBackup } from './deploy-backup-helpers.mjs';
import { rendered, root } from './deploy-helpers.mjs';

const dir = path.join(root, 'templates/deploy/deploy');
/** The curl commands of a script, each with its continued lines, without comments. */
const curlCalls = (text) =>
  text
    .replace(/\r\n/g, '\n')
    .replace(/^\s*#.*$/gm, '')
    .replace(/\\\n\s*/g, ' ')
    .split('\n')
    .flatMap((line) => [...line.matchAll(/\bcurl\s+-[^|;)]*/g)].map((m) => m[0]));
const limited = (call) => /\s(-m|--max-time) \d+/.test(call) || (/\s--speed-time \d+/.test(call) && /\s--connect-timeout \d+/.test(call));

test('every curl call in templates/deploy/deploy has a time limit', () => {
  const calls = fs.readdirSync(dir).filter((f) => /\.sh(\.tmpl)?$/.test(f)).flatMap((f) => curlCalls(fs.readFileSync(path.join(dir, f), 'utf8')).map((call) => [f, call]));
  assert.ok(calls.length >= 7, `found ${calls.length}`);
  for (const [file, call] of calls) assert.ok(limited(call), `${file}: ${call}`);
  assert.equal(limited(curlCalls('x=$(curl -fsS "https://x")')[0]), false);
});

test('the backup lock is released after the dump and before the upload', () => {
  const text = rendered['study-log']['deploy/backup.sh'];
  const release = text.indexOf('exec 8>&-');
  assert.ok(text.indexOf('echo "dumped $file') < release && release < text.indexOf('if ! { upload "$file"'));
});

test('a stalled upload keeps the dump and exits 3', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: 'BACKUP_S3_BUCKET=b\nBACKUP_AWS_ACCESS_KEY_ID=i\nBACKUP_AWS_SECRET_ACCESS_KEY=s\n', stallCurl: true });
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.curlArgs, /--connect-timeout 10 --speed-limit 1024 --speed-time 60 --retry 2/);
  assert.doesNotMatch(r.stdout, /uploaded/);
  assert.ok(r.files.some((f) => f.endsWith('.sql.gz')));
});
