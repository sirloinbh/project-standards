// Deploy script templates: backup.sh dumps and S3 upload (#36, ADR-0009, ADR-0010).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { rendered } from './deploy-helpers.mjs';
import { backupRun, S3_ENV, canRunBackup } from './deploy-backup-helpers.mjs';

test('backup dump writes the dump and row counts, and skips S3 without a bucket', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.files.length, 2);
  assert.match(r.files[0], /^study-\d{4}-\d\d-\d\d-\d{6}\.counts$/);
  assert.match(r.files[1], /^study-\d{4}-\d\d-\d\d-\d{6}\.sql\.gz$/);
  assert.match(r.docker, /pg_dump --no-owner --no-privileges/);
  assert.match(r.stdout, /S3 upload skipped/);
  assert.equal(r.curlArgs, '');
  const labelled = backupRun(['dump', 'predeploy']);
  assert.match(labelled.files[1], /-predeploy\.sql\.gz$/);
  // A failed row count must not fail the dump, so a deploy is never blocked by it.
  const noCounts = backupRun(['dump'], { env: S3_ENV, failCounts: true });
  assert.equal(noCounts.status, 0, noCounts.stderr);
  assert.deepEqual(noCounts.files.map((f) => f.replace(/^study-[\d-]+/, '')), ['.sql.gz']);
  assert.match(noCounts.stderr, /row counts failed/);
  assert.equal(noCounts.curlArgs.trim().split('\n').length, 1, 'only the dump is uploaded');
});

test('backup dump copies both files to S3 and passes the key pair only on standard input', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: S3_ENV });
  assert.equal(r.status, 0, r.stderr);
  const calls = r.curlArgs.trim().split('\n');
  assert.equal(calls.length, 2);
  assert.match(calls[0], /--aws-sigv4 aws:amz:ap-northeast-2:s3 .*https:\/\/sirloinbh-backups\.s3\.ap-northeast-2\.amazonaws\.com\/study-log\/study-.*\.sql\.gz$/);
  assert.match(calls[1], /\/study-log\/study-.*\.counts$/);
  assert.ok(!r.curlArgs.includes('fake-secret-value'), 'the secret must not be a curl argument');
  assert.ok(!(r.stdout + r.stderr).includes('fake-secret-value'), 'the secret must not be printed');
  assert.equal(r.curlStdin, 'user = "fake-id:fake-secret-value"\n'.repeat(2));
});

test('backup reads the S3 bucket and key pair from the shared server file first (ADR-0010)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const shared = backupRun(['dump'], { shared: S3_ENV });
  assert.equal(shared.status, 0, shared.stderr);
  assert.equal(shared.curlArgs.trim().split('\n').length, 2);
  assert.equal(shared.curlStdin, 'user = "fake-id:fake-secret-value"\n'.repeat(2));
  // The shared file wins over a stale pair left in the app .env.
  const stale = backupRun(['dump'], { shared: S3_ENV, env: 'BACKUP_AWS_ACCESS_KEY_ID=old-id\nBACKUP_AWS_SECRET_ACCESS_KEY=old-secret\n' });
  assert.equal(stale.curlStdin, 'user = "fake-id:fake-secret-value"\n'.repeat(2));
});

test('every S3 upload carries the file\'s Content-MD5, which an Object Lock bucket requires (#1754)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: S3_ENV });
  assert.equal(r.status, 0, r.stderr);
  const calls = r.curlArgs.trim().split('\n');
  assert.equal(calls.length, 2);
  for (const call of calls) assert.match(call, /-H Content-MD5: [A-Za-z0-9+/]{22}==/);
});

test('a refused S3 upload fails the copy (exit 3) and never says uploaded (#1754)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: S3_ENV, failCurl: true });
  assert.equal(r.status, 3, r.stderr);
  assert.ok(!r.stdout.includes('uploaded '), r.stdout);
  assert.match(r.stderr, /S3 upload failed: .* was refused by s3:\/\/sirloinbh-backups/);
  assert.match(r.stderr, /S3 copy failed; the local dump/);
  assert.equal(r.files.filter((f) => f.endsWith('.sql.gz')).length, 1);
});

test('a bucket without keys keeps the local dump and exits 3, which a deploy accepts', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: 'BACKUP_S3_BUCKET=sirloinbh-backups\n' });
  assert.equal(r.status, 3);
  assert.match(r.stderr, /BACKUP_AWS_ACCESS_KEY_ID or BACKUP_AWS_SECRET_ACCESS_KEY is missing/);
  assert.equal(r.files.filter((f) => f.endsWith('.sql.gz')).length, 1);
  assert.match(rendered['study-log']['deploy/remote-deploy.sh'], /dump predeploy \|\| \[ \$\? -eq 3 \]/);
  const tolerated = spawnSync('bash', ['-c', 'set -e; f() { return 3; }; f || [ $? -eq 3 ]; echo went-on'], { encoding: 'utf8' });
  assert.equal(tolerated.stdout.trim(), 'went-on');
});

test('a failed pg_dump leaves no .part file, and an old .part file is pruned (#874)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const failed = backupRun(['dump'], { failDump: true });
  assert.notEqual(failed.status, 0, 'a failed dump fails the script');
  assert.deepEqual(failed.files, [], 'no .part or partial dump remains');
  // A .part file from a killed script (no exit handler ran) is deleted after a day; a fresh one is kept.
  const pruned = backupRun(['dump'], {
    setup: ({ store }) => {
      const old = path.join(store, 'study-2020-01-01-000000.sql.gz.part');
      const fresh = path.join(store, 'study-2999-01-01-000000.sql.gz.part');
      fs.writeFileSync(old, 'x');
      fs.writeFileSync(fresh, 'x');
      const past = new Date(Date.now() - 3 * 24 * 3600 * 1000);
      fs.utimesSync(old, past, past);
    },
  });
  assert.equal(pruned.status, 0, pruned.stderr);
  assert.ok(!pruned.files.includes('study-2020-01-01-000000.sql.gz.part'), 'old .part file is deleted');
  assert.ok(pruned.files.includes('study-2999-01-01-000000.sql.gz.part'), 'fresh .part file is kept');
});

test('a root run refuses before the exit handler: no dump, no lock, no signal (#1679)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  for (const args of [['dump'], ['verify']]) {
    const r = backupRun(args, { uid: 0 });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /not as root/);
    assert.equal(r.notify, '');
    assert.equal(r.docker, '');
    assert.deepEqual(r.files, []);
  }
});

const RECIPIENT = 'age1qyqszqgpqyqszqgpqyqszqgpqyqszqgpqyqszqgpqyqszqgpqyqszqgpqyq3h5k4x';

test('without BACKUP_AGE_RECIPIENT the S3 copy is plain and warns, so backups keep working (#36)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: S3_ENV });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /BACKUP_AGE_RECIPIENT is not set; .*sql\.gz goes to S3 UNENCRYPTED/);
  assert.ok(!r.uploaded.includes('AGE-ENCRYPTED'));
  assert.equal(r.age, '');
  assert.match(r.curlArgs.trim().split('\n')[0], /\.sql\.gz$/);
});

test('with BACKUP_AGE_RECIPIENT the dump and its counts are encrypted before the upload and named .age (#36)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: S3_ENV, shared: `BACKUP_AGE_RECIPIENT=${RECIPIENT}\n${S3_ENV}` });
  assert.equal(r.status, 0, r.stderr);
  const calls = r.curlArgs.trim().split('\n');
  assert.equal(calls.length, 2);
  assert.match(calls[0], /\/study-log\/study-.*\.sql\.gz\.age$/);
  assert.match(calls[1], /\/study-log\/study-.*\.counts\.age$/);
  assert.equal(r.uploaded.trim().split('\n').filter((l) => l.startsWith('AGE-ENCRYPTED')).length, 2, 'both uploaded files are encrypted');
  assert.equal(r.age.trim().split('\n').length, 2);
  assert.ok(r.age.includes(`-r ${RECIPIENT}`), 'only the public key is passed');
  assert.ok(!r.stderr.includes('UNENCRYPTED'));
  // The local dump stays a plain .sql.gz for the weekly restore check, and no temporary encrypted file is left.
  assert.equal(r.files.filter((f) => f.endsWith('.sql.gz')).length, 1);
  assert.deepEqual(r.files.filter((f) => f.includes('.age')), []);
});

test('a recipient that is set but unusable never falls back to a plain upload (#36)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const bad = backupRun(['dump'], { env: S3_ENV + 'BACKUP_AGE_RECIPIENT=not-a-key\n' });
  assert.equal(bad.status, 3);
  assert.match(bad.stderr, /BACKUP_AGE_RECIPIENT is not an age public key/);
  assert.equal(bad.curlArgs, '');
  const missing = backupRun(['dump'], { env: S3_ENV + `BACKUP_AGE_RECIPIENT=${RECIPIENT}\n`, noAge: true });
  assert.equal(missing.status, 3);
  assert.match(missing.stderr, /age is not installed/);
  assert.equal(missing.curlArgs, '');
  assert.equal(missing.files.filter((f) => f.endsWith('.sql.gz')).length, 1, 'the local dump is kept');
});

test('a failing age stops the S3 copy: its partial output is never uploaded (#1764)', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { env: S3_ENV + `BACKUP_AGE_RECIPIENT=${RECIPIENT}\n`, failAge: true });
  assert.equal(r.status, 3);
  assert.match(r.stderr, /age could not encrypt study-.*\.sql\.gz/);
  assert.equal(r.curlArgs, '', 'nothing is uploaded');
  assert.ok(!r.stdout.includes('uploaded'));
  assert.match(r.notify, /backup fail/);
  assert.equal(r.files.filter((f) => f.endsWith('.sql.gz')).length, 1, 'the local dump is kept');
  assert.deepEqual(r.files.filter((f) => f.includes('.age')), [], 'the partial file is removed');
});
