// tools/server-ip.ps1 and tools/server-ssh.ps1 (#794): Windows only, with a fake aws on PATH. server-ssh calls Windows' ssh by its
// full path (#1946), so its tests run a copy of the scripts whose path points at a fake ssh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const tool = (name) => join(root, 'tools', name);
const windows = process.platform === 'win32';
const timeout = 60000;

function fixture({ awsOut = '', awsExit = 0 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'server-ip-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  // aws prints AWS_OUT and exits AWS_EXIT; ssh records its arguments.
  writeFileSync(join(bin, 'aws.cmd'), '@echo off\r\nif defined AWS_OUT echo %AWS_OUT%\r\nexit /b %AWS_EXIT%\r\n');
  mkdirSync(join(dir, 'fake ssh'));
  writeFileSync(join(dir, 'fake ssh', 'ssh.cmd'), `@echo off\r\necho %* > "${join(dir, 'ssh-args.txt')}"\r\nexit /b 0\r\n`);
  writeFileSync(join(bin, 'ssh.cmd'), '@echo off\r\necho the ssh on PATH ran 1>&2\r\nexit /b 99\r\n');
  const env = { ...process.env, PATH: bin + delimiter + process.env.PATH, AWS_OUT: awsOut, AWS_EXIT: String(awsExit), SIRLOINBH_AWS_PROFILE: 'test-profile' };
  const run = (script, args = []) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tool(script), ...args], { encoding: 'utf8', env, timeout });
  // A copy of tools/ whose server-ssh starts `ssh` instead of Windows' own; the ssh on PATH is a decoy that must never run.
  const withSsh = (ssh = join(dir, 'fake ssh', 'ssh.cmd')) => {
    const copy = join(dir, 'tools');
    for (const name of ['server-ip.ps1', 'server-ssh.ps1', 'bin/server-ip.cmd', 'bin/server-ssh.cmd']) cpSync(tool(name), join(copy, name));
    for (const [name, from, to] of [
      ['server-ssh.ps1', String.raw`Join-Path $env:SystemRoot 'System32\OpenSSH\ssh.exe'`, `'${ssh}'`],
      ['bin/server-ssh.cmd', String.raw`%SystemRoot%\System32\OpenSSH\ssh.exe`, ssh],
    ]) {
      const text = readFileSync(join(copy, name), 'utf8');
      assert.equal(text.split(from).length, 2, `${name} names Windows' ssh once`);
      writeFileSync(join(copy, name), text.replace(from, () => to));
    }
    return {
      ps1: (args) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(copy, 'server-ssh.ps1'), ...args], { encoding: 'utf8', env, timeout }),
      cmd: (line) => spawnSync('cmd', ['/d', '/s', '/c', `""${join(copy, 'bin/server-ssh.cmd')}" ${line}"`], { encoding: 'utf8', env, timeout, windowsVerbatimArguments: true }),
    };
  };
  return { dir, run, withSsh, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('server-ip prints the address from the SSM parameter', { skip: !windows }, () => {
  const f = fixture({ awsOut: '203.0.113.7' });
  try {
    const r = f.run('server-ip.ps1');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), '203.0.113.7');
    assert.equal(r.stderr.trim(), '');
  } finally {
    f.cleanup();
  }
});

test('server-ip falls back to DNS with a warning when SSM fails or returns something else', { skip: !windows }, () => {
  for (const options of [{ awsExit: 255 }, { awsOut: 'None' }, { awsOut: 'not-an-address' }]) {
    const f = fixture(options);
    try {
      const r = f.run('server-ip.ps1', ['-HostName', 'localhost']);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stdout.trim(), '127.0.0.1', JSON.stringify(options));
      assert.match(r.stderr, /could not read \/sirloinbh\/shared\/server-static-ip with profile test-profile; using the DNS address of localhost/);
    } finally {
      f.cleanup();
    }
  }
});

test('server-ssh connects to ubuntu at that address with the shared key and passes the arguments on', { skip: !windows }, () => {
  const f = fixture({ awsOut: '203.0.113.7' });
  try {
    const r = f.withSsh().ps1(['uptime']);
    assert.equal(r.status, 0, r.stderr);
    const args = readFileSync(join(f.dir, 'ssh-args.txt'), 'utf8').trim();
    assert.match(args, /^-i .*workout-memo-lightsail ubuntu@203\.0\.113\.7 uptime$/);
  } finally {
    f.cleanup();
  }
});

test('the .cmd shims run the scripts next to them in any terminal (#798)', { skip: !windows }, () => {
  const f = fixture({ awsOut: '203.0.113.7' });
  try {
    const ip = spawnSync('cmd', ['/c', tool('bin/server-ip.cmd')], { encoding: 'utf8', env: { ...process.env, PATH: join(f.dir, 'bin') + delimiter + process.env.PATH, AWS_OUT: '203.0.113.7', AWS_EXIT: '0', SIRLOINBH_AWS_PROFILE: 'p' }, timeout });
    assert.equal(ip.status, 0, ip.stderr);
    assert.equal(ip.stdout.trim(), '203.0.113.7');
    const ssh = f.withSsh().cmd('uptime');
    assert.equal(ssh.status, 0, ssh.stderr);
    assert.match(readFileSync(join(f.dir, 'ssh-args.txt'), 'utf8'), /ubuntu@203\.0\.113\.7 uptime/);
  } finally {
    f.cleanup();
  }
});

test('install copies the shims and adds the tools folder to the user PATH once (#798)', { skip: !windows }, () => {
  const f = fixture();
  try {
    const dest = join(f.dir, 'sirloinbh-tools');
    const pathFile = join(f.dir, 'user-path.txt');
    const before = ['C:' + sep + 'Other', 'C:' + sep + 'Tools' + sep].join(';');
    writeFileSync(pathFile, before);
    const install = () => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tool('install.ps1'), '-Destination', dest, '-UserPathFile', pathFile], { encoding: 'utf8', timeout });
    const first = install();
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /updated {4}user PATH/);
    assert.equal(readFileSync(pathFile, 'utf8'), `${before};${join(dest, 'bin')}`);
    assert.ok(readFileSync(join(dest, 'bin/server-ip.cmd'), 'utf8').includes('-ExecutionPolicy Bypass'));
    assert.ok(readFileSync(join(dest, 'bin/server-ssh.cmd'), 'utf8').includes('"%ssh%" -i'));
    const second = install();
    assert.match(second.stdout, /unchanged {2}user PATH/);
    assert.equal(readFileSync(pathFile, 'utf8'), `${before};${join(dest, 'bin')}`);
    // Without -UserPathFile a custom destination never touches the real PATH.
    const plain = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tool('install.ps1'), '-Destination', dest], { encoding: 'utf8', timeout });
    assert.doesNotMatch(plain.stdout, /user PATH/);
  } finally {
    f.cleanup();
  }
});

test('install removes the tools folder itself from the user PATH, so PowerShell never picks the blocked .ps1 (#798)', { skip: !windows }, () => {
  const f = fixture();
  try {
    const dest = join(f.dir, 'sirloinbh-tools');
    const pathFile = join(f.dir, 'user-path.txt');
    writeFileSync(pathFile, ['C:' + sep + 'Other', dest + sep].join(';'));
    const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tool('install.ps1'), '-Destination', dest, '-UserPathFile', pathFile], { encoding: 'utf8', timeout });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(pathFile, 'utf8'), ['C:' + sep + 'Other', join(dest, 'bin')].join(';'));
  } finally {
    f.cleanup();
  }
});

test('server-ssh.cmd starts ssh itself and hands a command with && to it in one piece (#804)', { skip: !windows }, () => {
  const f = fixture({ awsOut: '203.0.113.7' });
  try {
    const remote = 'sudo cp /tmp/a /opt/b && rm /tmp/a && cd /opt && sudo bash c.sh reload';
    const r = f.withSsh().cmd(`"${remote}"`);
    assert.equal(r.status, 0, r.stderr);
    const recorded = readFileSync(join(f.dir, 'ssh-args.txt'), 'utf8').trim();
    assert.ok(recorded.endsWith(`ubuntu@203.0.113.7 "${remote}"`), recorded);
    // The command reached ssh itself: no PowerShell sits between the shim and ssh.
    assert.doesNotMatch(readFileSync(tool('bin/server-ssh.cmd'), 'utf8'), /^(?!rem).*powershell/im);
  } finally {
    f.cleanup();
  }
});

test("server-ssh stops with a clear message when Windows' ssh is missing (#1946)", { skip: !windows }, () => {
  const f = fixture({ awsOut: '203.0.113.7' });
  try {
    const missing = join(f.dir, 'none', 'ssh.exe');
    const ssh = f.withSsh(missing);
    for (const r of [ssh.ps1(['uptime']), ssh.cmd('uptime')]) {
      assert.equal(r.status, 1, r.stderr);
      // PowerShell wraps its error text at the console width.
      const flat = (text) => text.replace(/\s+/g, '');
      assert.ok(flat(r.stderr).includes(flat(`server-ssh: ${missing} is missing`)), r.stderr);
    }
  } finally {
    f.cleanup();
  }
});
