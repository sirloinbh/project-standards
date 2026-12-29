// Runs the rendered backup.sh with fakes (shared by the deploy-backup*.test.mjs files). Not a test file itself.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rendered, project, has } from './deploy-helpers.mjs';

// Runs the rendered backup.sh with fake docker, curl and flock on PATH, in a temporary app folder.
export function backupRun(args, { dockerTool, failSnapshot = false, env = '', shared = null, restored = 'public.a|2\npublic.b|5\n', setup, failCounts = false, failDump = false, failCurl = false, stallCurl = false, uid = 1000, noAge = false, failAge = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-'));
  const bin = path.join(dir, 'bin');
  const app = path.join(dir, 'app');
  const store = path.join(dir, 'store');
  for (const d of [bin, app, store]) fs.mkdirSync(d);
  const posix = (p) => p.split(path.sep).join('/');
  const script = rendered['study-log']['deploy/backup.sh']
    .replace('cd /opt/study-log', `cd '${posix(app)}'`)
    .replace('dir=/var/backups/$db', `dir='${posix(store)}'`)
    .replace('/run/lock/apps-backup.lock', `'${posix(dir)}/backup.lock'`);
  const tool = (name, lines) => fs.writeFileSync(path.join(bin, name), ['#!/bin/bash', ...lines, ''].join('\n'), { mode: 0o755 });
  tool('flock', ['exit 0']);
  // The script refuses uid 0 (#1679); a fake id makes the test independent of who runs it.
  tool('id', [`echo ${uid}`]);
  // The upload file is copied, so a test can see what would have left the server.
  tool('curl', ['echo "$*" >> "$FAKE_LOG.curl-args"', 'cat >> "$FAKE_LOG.curl-stdin"', 'while [ $# -gt 0 ]; do if [ "$1" = --upload-file ]; then head -c 40 "$2" >> "$FAKE_LOG.uploaded"; echo >> "$FAKE_LOG.uploaded"; fi; shift; done', 'if [ -n "$STALL_CURL" ]; then echo "curl: (28) Operation too slow. Less than 1024 bytes/sec transferred the last 60 seconds" >&2; exit 28; fi', 'if [ -n "$FAIL_CURL" ]; then echo "curl: (22) The requested URL returned error: 400" >&2; exit 22; fi']);
  // A fake age: records the recipient and writes "AGE-ENCRYPTED" before the plain content. With failAge it writes part of its output and fails.
  if (!noAge) tool('age', ['echo "$*" >> "$FAKE_LOG.age"', 'out=""; in=""; while [ $# -gt 0 ]; do case "$1" in -o) out=$2; shift ;; -r) shift ;; *) in=$1 ;; esac; shift; done', 'if [ -n "$FAIL_AGE" ]; then echo AGE-PARTIAL > "$out"; echo "age: error: no space left on device" >&2; exit 1; fi', '{ echo AGE-ENCRYPTED; cat "$in"; } > "$out"']);
  tool('docker', dockerTool ?? [
    'echo "$*" >> "$FAKE_LOG.docker"',
    // The session that holds the snapshot (#1784): it answers each query of its input, or ends at once.
    'if [[ "$*" == "exec -i cid "* ]]; then if [ -n "$FAIL_SNAPSHOT" ]; then exit 1; fi; while IFS= read -r line; do case "$line" in *pg_export_snapshot*) echo 00000003-0000001B-1 ;; *query_to_xml*) if [ -n "$FAIL_COUNTS" ]; then exit 3; fi; printf "public.a|2\\npublic.b|5\\n" ;; esac; done; exit 0; fi',
    'case "$1 $2" in',
    '  "exec cid") if [[ "$*" == *pg_dump* ]]; then if [ -n "$FAIL_DUMP" ]; then echo partial; exit 1; fi; echo "-- dump"; fi ;;',
    '  "ps -q") echo cid ;;',
    '  "inspect --format") echo postgres:17 ;;',
    '  "exec -i") cat > /dev/null ;;',
    '  "exec "*) if [[ "$*" == *pg_isready* ]]; then exit 0; fi; printf "%b" "$RESTORED" ;;',
    'esac',
  ]);
  fs.writeFileSync(path.join(app, '.env'), env);
  // The shared server file stands in for /opt/project-standards/.env; absent unless given.
  const sharedFile = path.join(dir, 'shared.env');
  if (shared !== null) fs.writeFileSync(sharedFile, shared);
  // A fake deploy/notify.sh records the healthchecks.io signals (#284).
  fs.mkdirSync(path.join(app, 'deploy'));
  fs.writeFileSync(path.join(app, 'deploy/notify.sh'), 'echo "$*" >> "$FAKE_LOG.notify"\n');
  setup?.({ app, store, write: (name, content) => fs.writeFileSync(path.join(store, name), content) });
  const log = path.join(dir, 'log');
  // Git Bash on Windows takes a POSIX PATH; prepend the fake tools.
  const pathVar = process.platform === 'win32' ? `${posix(bin).replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)}:$PATH` : `${bin}:$PATH`;
  // The script goes in a file: a long command line with many quotes is mangled by Windows argument quoting.
  const scriptFile = path.join(dir, 'backup.sh');
  // noAge must also hide a real age on this machine, so `command -v age` finds nothing.
  const hideAge = noAge ? 'command() { if [ "${2:-}" = age ]; then return 1; fi; builtin command "$@"; }\n' : '';
  fs.writeFileSync(scriptFile, `export PATH="${pathVar}"\n${hideAge}${script.replace(/^#!.*\n/, '')}`);
  const r = spawnSync('bash', [posix(scriptFile), ...args], {
    encoding: 'utf8',
    env: { ...process.env, FAKE_LOG: posix(log), RESTORED: restored, FAIL_COUNTS: failCounts ? '1' : '', FAIL_SNAPSHOT: failSnapshot ? '1' : '', FAIL_DUMP: failDump ? '1' : '', FAIL_CURL: failCurl ? '1' : '', STALL_CURL: stallCurl ? '1' : '', FAIL_AGE: failAge ? '1' : '', STANDARDS_ENV_FILE: posix(sharedFile) },
  });
  const read = (suffix) => (fs.existsSync(log + suffix) ? fs.readFileSync(log + suffix, 'utf8') : '');
  const result = { status: r.status, stdout: r.stdout, stderr: r.stderr, files: fs.readdirSync(store).sort(), contents: Object.fromEntries(fs.readdirSync(store).map((f) => [f, fs.readFileSync(path.join(store, f))])), curlArgs: read('.curl-args'), curlStdin: read('.curl-stdin'), docker: read('.docker'), notify: read('.notify'), uploaded: read('.uploaded'), age: read('.age') };
  fs.rmSync(dir, { recursive: true, force: true });
  return result;
}
export const S3_ENV = 'BACKUP_S3_BUCKET=sirloinbh-backups\nBACKUP_AWS_ACCESS_KEY_ID=fake-id\nBACKUP_AWS_SECRET_ACCESS_KEY=fake-secret-value\n';
export const canRunBackup = has('bash') && has('gzip');
