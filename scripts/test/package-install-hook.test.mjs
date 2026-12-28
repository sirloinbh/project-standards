import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { findInstall, npmCommand, splitCommands } from '../../templates/common/.claude/hooks/block-package-installs.mjs';

// The PreToolUse hook that parses commands to block package installs (#162, docs/agent-guardrails.md).
const root = path.join(import.meta.dirname, '..', '..');
const HOOK = 'templates/common/.claude/hooks/block-package-installs.mjs';
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

const BLOCKED = {
  // #629: an install may not turn install scripts on either.
  'npm install --no-ignore-scripts x': 'npm ci with install scripts',
  'npm i x --ignore-scripts=false': 'npm ci with install scripts',
  'npm_config_ignore_scripts=false npm install x': 'npm ci with install scripts',
  // The cases the prefix deny rules miss (#162 completion criteria).
  "bash -lc 'npm ci --ignore-scripts=false'": 'npm ci with install scripts',
  '& "C:\\Program Files\\nodejs\\npm.cmd" ci --no-ignore-scripts': 'npm ci with install scripts',
  // Options with values and the aliases the hook knows.
  'npm u': 'npm update',
  'npm ic --ignore-scripts false': 'npm ci with install scripts',
  // Forms npm resolves to the same setting, and the environment variables that override .npmrc.
  'npm ci --no-ignore': 'npm ci with install scripts',
  'npm ci --ignore-s=false': 'npm ci with install scripts',
  'npm ci -ignore-scripts=false': 'npm ci with install scripts',
  'npm ci --no-no-no-ignore-scripts': 'npm ci with install scripts',
  'npm_config_ignore_scripts=false npm ci': 'npm ci with install scripts',
  'NPM_CONFIG_IGNORE_SCRIPTS=false npm ci': 'npm ci with install scripts',
  'env npm_config_allow_scripts=esbuild npm ci': 'npm ci with install scripts',
  'cross-env npm_config_ignore_scripts=false npm ci': 'npm ci with install scripts',
  'export npm_config_ignore_scripts=false && npm ci': 'npm ci with install scripts',
  '$env:npm_config_ignore_scripts="false"; npm ci': 'npm ci with install scripts',
  '$env:npm_config_ignore_scripts = "false"; npm ci': 'npm ci with install scripts',
  'npm_config_ignore_scripts=false sh -c "npm ci"': 'npm ci with install scripts',
  'npm_config_ignore_scripts=0 npm ci': 'npm ci with install scripts',
  'npm_config_ignore_scripts=null npm ci': 'npm ci with install scripts',
  'env npm_config_ignore_scripts=undefined npm ci': 'npm ci with install scripts',
  'env npm_config_ignore-scripts=false npm ci': 'npm ci with install scripts',
  'Set-Item Env:npm_config_ignore_scripts false; npm ci': 'npm ci with install scripts',
  "[Environment]::SetEnvironmentVariable('npm_config_ignore_scripts','false'); npm ci": 'npm ci with install scripts',
  '${env:npm_config_ignore_scripts}="false"; npm ci': 'npm ci with install scripts',
  'npm ci --NO-ignore-scripts': 'npm ci with install scripts',
  'npm ci ---ignore-scripts=false': 'npm ci with install scripts',
  'sh -c "npm ci; npm rebuild"': 'npm rebuild',
  // `--` before the command only ends the options (#381).
  'npm --prefix frontend -- uninstall x': 'npm uninstall',
  'npm -- exec foo': 'npm exec',
  'npm -- audit fix': 'npm audit fix',
  'npm -- ci --ignore-scripts=false': 'npm ci with install scripts',
  'npm ci --allow-scripts=esbuild': 'npm ci with install scripts',
  'npm --no-ignore-scripts ci': 'npm ci with install scripts',
  'npm ci --dangerously-allow-all-scripts': 'npm ci with install scripts',
  'npm sit': 'npm install-ci-test',
  'npm unlink x': 'npm uninstall',
  'npm rb': 'npm rebuild',
  'npm x cowsay': 'npm exec',
  'npm create vite': 'npm init',
  'npm audit fix': 'npm audit fix',
  // Chains, wrappers and nested shells.
  'FOO=1 timeout 5 npx --version': 'npx',
  'nohup yarn &': 'yarn',
  'echo install | xargs npm': 'xargs npm',
  'Start-Process -FilePath npm.cmd -ArgumentList "update"': 'npm update',
  'pnpm add x': 'pnpm',
  'bunx x': 'bunx',
  'corepack enable': 'corepack',
};

const ALLOWED = [
  // #629: `npm install` and its aliases are allowed like `npm ci` (install scripts stay off). These used to be blocked.
  'npm --silent install',
  'npm --silent install --help',
  'sh -c "npm i x"',
  '"C:\\Program Files\\nodejs\\npm.cmd" install',
  'C:\\nodejs\\NPM.CMD i react',
  '/c/Program\\ Files/Volta/npm install',
  'npm --prefix frontend install',
  'npm -w app install',
  'npm --loglevel=silent add react',
  'env FOO-BAR=1 npm i',
  'npm ci && npm i x',
  'npm -- install',
  'npm -- i x',
  'npm --silent -- add react',
  'node npm-cli.js -- install',
  'sh -c "npm -- install"',
  'npm run check && npm i x',
  'echo $(npm i x)',
  'env -i PATH=/bin npm i',
  'env -S "npm i"',
  'sudo -u root npm install -g x',
  'cmd /c "npm.cmd install"',
  'pwsh -NoProfile -ExecutionPolicy Bypass -Command "npm i"',
  'powershell.exe -c npm i',
  `pwsh -EncodedCommand ${Buffer.from('npm install', 'utf16le').toString('base64')}`,
  'Invoke-Expression "npm i x"',
  "iex 'npm i'",
  'eval "npm i"',
  'Start-Process npm -ArgumentList "install","x" -Wait',
  'Get-ChildItem | ForEach-Object { npm i $_.Name }',
  'node C:/nodejs/node_modules/npm/bin/npm-cli.js i',
  'volta run npm install',
  'cd frontend\nnpm i',
  'npm install --ignore-scripts --save-exact -D x@1.0.0',
  'npm install --package-lock-only',
  // #375: installs exactly what the lockfile pins, with install scripts off.
  'npm ci',
  'npm ci --ignore-scripts',
  'npm --silent ci',
  'npm -w backend ci',
  'npm clean-install',
  'npm ic',
  'npm ci --no-no-ignore-scripts',
  'npm ci --ignore-scripts=true',
  'npm ci -d',
  'npm_config_ignore_scripts=true npm ci',
  'npm_config_ignore_scripts=falsey npm ci',
  'npm_config_ignore_scripts=false npm ls',
  'npm ci --omit=dev',
  'npm ci --allow-same-version',
  'npm run check',
  // `--` after the command passes arguments on, and is not a command (#381).
  'npm run x -- install',
  'npm test -- --watch',
  'npm test -- install',
  'npm -- run go',
  'npm -- test',
  'npm -- ci',
  'npm -- ls',
  'npm --',
  'npm run install-deps',
  'npm ls',
  'npm test',
  'npm view react version',
  'npm outdated',
  'npm audit',
  'npm --version',
  'npm -w backend run build',
  'npm --prefix frontend test',
  'node --test scripts/test/*.test.mjs',
  'git commit -m "npm install 금지 문서; npm i 설명"',
  "git commit -m \"$(cat <<'EOF'\nfeat: npm install 차단\n\n- npm i x; yarn add y\nEOF\n)\"",
  "git commit -m @'\nnpm install 막기 & npm ci\n'@",
  'echo hi # npm install',
  'command -v npm',
  'grep -rn "npm install" docs',
  'node -e "console.log(1)"',
  'pwsh -File scripts/check.ps1',
  '',
];

test('the hook resolves exact npm command words and aliases, and nothing else (#703)', () => {
  assert.equal(npmCommand('i'), 'install');
  assert.equal(npmCommand('add'), 'install');
  assert.equal(npmCommand('ic'), 'ci');
  assert.equal(npmCommand('rm'), 'uninstall');
  assert.equal(npmCommand('up'), 'update');
  assert.equal(npmCommand('run'), undefined);
  assert.equal(npmCommand('ls'), undefined);
  assert.equal(npmCommand('frontend'), undefined);
  assert.equal(npmCommand('upd'), undefined, 'abbreviations are not resolved');
  assert.equal(npmCommand('installTest'), undefined, 'camelCase names are not resolved');
  assert.equal(npmCommand('toString'), undefined, 'inherited object keys are not commands');
});

test('the first word after the options decides, so a blocked alias after run or test does not block', () => {
  assert.equal(findInstall('npm run x -- install'), null);
  assert.equal(findInstall('npm test x'), null);
  assert.equal(findInstall('npm upd'), null, 'a typo or abbreviation is not caught: the hook guards against mistakes only');
});

test('the command splitter keeps quoted text and skips here-documents and comments', () => {
  assert.deepEqual(splitCommands('a "b c" \'d\' && e|f; g'), [['a', 'b c', 'd'], ['e'], ['f'], ['g']]);
  assert.deepEqual(splitCommands('cat <<EOF\nnpm i\nEOF\nls'), [['cat'], ['ls']]);
  assert.deepEqual(splitCommands('x # npm i; y'), [['x']]);
  assert.deepEqual(splitCommands('C:\\nodejs\\npm.cmd i'), [['C:\\nodejs\\npm.cmd', 'i']]);
});

test('install commands are blocked even when the deny rules would miss them', () => {
  for (const [command, expected] of Object.entries(BLOCKED)) assert.equal(findInstall(command), expected, command);
});

test('read-only npm commands and text that only mentions installs are allowed', () => {
  for (const command of ALLOWED) assert.equal(findInstall(command), null, command);
});

test('the hook blocks with exit code 2 and lets other commands run', () => {
  const run = (input) => spawnSync(process.execPath, [path.join(root, HOOK)], { input, encoding: 'utf8' });
  const event = (tool_name, command) => JSON.stringify({ hook_event_name: 'PreToolUse', tool_name, tool_input: { command } });
  const blocked = run(event('Bash', 'npm --silent update'));
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /npm update/);
  assert.equal(run(event('PowerShell', 'sh -c "npm up x"')).status, 2);
  assert.equal(run(event('Bash', 'npm --silent install x --ignore-scripts')).status, 0, '#629: install is allowed');
  assert.equal(run(event('Bash', 'npm run check')).status, 0);
  assert.equal(run(event('PowerShell', 'npm ls')).status, 0);
  assert.equal(run(JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'x' } })).status, 0);
  assert.equal(run('not json').status, 2, 'unreadable input fails closed');
});

test('Claude Code runs the hook for Bash and PowerShell and blocks when it cannot run', () => {
  const settings = JSON.parse(read('templates/common/.claude/settings.json.tmpl'));
  const [entry] = settings.hooks.PreToolUse;
  assert.equal(entry.matcher, 'Bash|PowerShell');
  assert.deepEqual(entry.hooks, [
    { type: 'command', command: 'node', args: ['${CLAUDE_PROJECT_DIR}/.claude/hooks/block-package-installs.mjs'], timeout: 10, onFailure: 'block' },
    // #450: the forbidden-command hook runs next to it (scripts/test/forbidden-command-hook.test.mjs).
    { type: 'command', command: 'node', args: ['${CLAUDE_PROJECT_DIR}/.claude/hooks/block-forbidden-commands.mjs'], timeout: 10, onFailure: 'block' },
  ]);
  assert.equal(read('.claude/hooks/block-package-installs.mjs'), read(HOOK), 'the central repository uses the same hook it syncs');
});

// Codex reads .codex/hooks.json (#180). Its loader rejects unknown fields, so only these keys appear.
const CODEX_HOOKS = 'templates/common/.codex/hooks.json.tmpl';

test('Codex runs the same hook for shell commands from .codex/hooks.json', () => {
  const config = JSON.parse(read(CODEX_HOOKS));
  assert.deepEqual(Object.keys(config), ['hooks']);
  assert.deepEqual(Object.keys(config.hooks), ['PreToolUse']);
  const [entry, ...rest] = config.hooks.PreToolUse;
  assert.equal(rest.length, 0);
  assert.equal(entry.matcher, 'Bash', 'Codex reports every shell command as Bash, also on Windows');
  assert.equal(entry.hooks.length, 1);
  const [hook] = entry.hooks;
  assert.deepEqual(Object.keys(hook).sort(), ['command', 'statusMessage', 'timeout', 'type']);
  assert.equal(hook.type, 'command');
  assert.equal(hook.timeout, 10);
  assert.match(hook.command, /\/\.claude\/hooks\/block-package-installs\.mjs/);
  // One command string for sh -lc and cmd /C: no characters either shell would expand inside the quotes.
  assert.doesNotMatch(hook.command.replace(/^node --input-type=commonjs -e "|"$/g, ''), /["$`\\%^]/);
  assert.equal(read('.codex/hooks.json'), read(CODEX_HOOKS), 'the central repository uses the same Codex hook it syncs');
});

test('the Codex hook command blocks installs from the repository root and from a subfolder', () => {
  const { command } = JSON.parse(read(CODEX_HOOKS)).hooks.PreToolUse[0].hooks[0];
  const env = { ...process.env, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  // Same as Codex's command runner: `%COMSPEC% /C "<command>"` (raw) on Windows, `$SHELL -lc <command>` elsewhere.
  const run = (cwd, shellCommand) => {
    const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd, tool_input: { command: shellCommand } });
    return process.platform === 'win32'
      ? spawnSync(process.env.ComSpec ?? process.env.COMSPEC ?? 'cmd.exe', ['/C', `"${command}"`], { cwd, env, input, encoding: 'utf8', windowsVerbatimArguments: true })
      : spawnSync(process.env.SHELL || '/bin/sh', ['-lc', command], { cwd, env, input, encoding: 'utf8' });
  };
  for (const cwd of [root, path.join(root, 'scripts', 'test')]) {
    const blocked = run(cwd, 'npm --silent update');
    assert.equal(blocked.status, 2, blocked.stderr);
    assert.match(blocked.stderr, /npm update/);
    assert.equal(run(cwd, '& "C:\\Program Files\\nodejs\\npm.cmd" update').status, 2);
    assert.equal(run(cwd, 'npm ci').status, 0);
    const allowed = run(cwd, 'npm ls');
    assert.equal(allowed.status, 0, allowed.stderr);
  }
});

test('both guard hooks still block when started through a junction or symlink (#526)', () => {
  // Orca's Claude profile reaches plugins through a junction, so ${CLAUDE_PLUGIN_ROOT} is a link path.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-link-'));
  const link = path.join(dir, 'hooks');
  try {
    fs.symlinkSync(path.join(root, 'templates/common/.claude/hooks'), link, process.platform === 'win32' ? 'junction' : 'dir');
    const run = (file, command) =>
      spawnSync(process.execPath, [path.join(link, file)], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8' });
    const install = run('block-package-installs.mjs', 'npm update left-pad');
    assert.equal(install.status, 2, install.stderr);
    const push = run('block-forbidden-commands.mjs', 'git push --force origin main');
    assert.equal(push.status, 2, push.stderr);
    assert.equal(run('block-package-installs.mjs', 'npm run check').status, 0);
  } finally {
    if (fs.existsSync(link)) fs.rmSync(link, { recursive: false, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a command wrapped over lines is split like the one-line form', () => {
  assert.deepEqual(splitCommands('npm \\\n update foo')[0], ['npm', 'update', 'foo']);
  assert.deepEqual(splitCommands('npm `\r\n update foo')[0], ['npm', 'update', 'foo']);
  assert.deepEqual(splitCommands('npm up\\\r\ndate foo')[0], ['npm', 'update', 'foo']);
  assert.deepEqual(splitCommands('echo "a\\\nb"'), [['echo', 'ab']]);
  assert.deepEqual(splitCommands("echo 'a\\\nb'"), [['echo', 'a\\\nb']]);
  for (const command of ['npm \\\n update foo', 'npm `\n update foo', 'npm ci \\\n --ignore-scripts=false']) {
    assert.ok(findInstall(command), JSON.stringify(command));
  }
});
