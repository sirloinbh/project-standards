// The lists that stop an agent before a command runs (docs/agent-guardrails.md): the deny list of Claude Code and the rules of
// Codex, which has no other guard against a push to main. Removed together with tools/agents (#708), restored in #1815.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { npmCommand } from '../../templates/common/.claude/hooks/block-package-installs.mjs';

const root = path.join(import.meta.dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const RULES = 'templates/common/.codex/rules/package-installs.rules';
const GIT_RULES = 'templates/common/.codex/rules/git-branch.rules';
const { permissions } = JSON.parse(read('templates/common/.claude/settings.json.tmpl'));

// npm 11.19.0 lib/utils/cmd-list.js: every command, and the aliases of the blocked ones and of the commands that share letters.
const NPM_COMMANDS =
  'access adduser approve-scripts audit bugs cache ci completion config dedupe deny-scripts deprecate diff dist-tag docs doctor edit exec explain explore find-dupes fund get help help-search init install install-ci-test install-scripts install-test link ll login logout ls org outdated owner pack ping pkg prefix profile prune publish query rebuild repo restart root run sbom search set shrinkwrap stage star stars start stop team test token trust undeprecate uninstall unpublish unstar update version view whoami'.split(' ');
const NPM_ALIASES = {
  uninstall: 'unlink remove rm r un', rebuild: 'rb', link: 'ln', init: 'create innit', 'install-test': 'it', 'install-ci-test': 'cit clean-install-test sit',
  update: 'u up upgrade udpate', dedupe: 'ddp', exec: 'x',
  other: 'author home issues info show find add list i c s se tst t v run-script clean-install why la verison ic in ins inst insta instal isnt isnta isntal isntall install-clean isntall-clean hlep dist-tags rum urn ogr add-user',
};
// Installing with scripts off is allowed since #629, `npm ci` since #375.
const BLOCKED = Object.keys(NPM_ALIASES).filter((name) => name !== 'other');
const blockedWords = BLOCKED.flatMap((name) => [name, ...NPM_ALIASES[name].split(' ')]);
const allWords = [...NPM_COMMANDS, ...Object.values(NPM_ALIASES).flatMap((list) => list.split(' '))];
const RUNNERS = ['npx', 'pnpm', 'pnpx', 'yarn', 'bun', 'bunx', 'corepack'];

const denied = (tool) => permissions.deny.filter((rule) => rule.startsWith(`${tool}(`)).map((rule) => rule.slice(tool.length + 1, -1));

test('Claude Code denies every npm command that removes, updates or runs packages, and the other package managers', () => {
  const packages = denied('Bash').filter((rule) => !rule.startsWith('git '));
  assert.deepEqual([...packages].sort(), [...blockedWords.map((word) => `npm ${word} *`), 'npm audit fix *', ...RUNNERS.map((name) => `${name} *`)].sort());
});

test('the rules are the same for Bash and PowerShell', () => {
  for (const decision of ['allow', 'deny']) {
    const of = (tool) => permissions[decision].filter((rule) => rule.startsWith(`${tool}(`)).map((rule) => rule.slice(tool.length));
    assert.ok(of('Bash').length > 0, decision);
    assert.deepEqual(of('PowerShell'), of('Bash'), decision);
    assert.equal(of('Bash').length * 2, permissions[decision].length, `${decision}: a rule for another tool`);
  }
});

test('the hook blocks the same npm words', () => {
  for (const word of blockedWords.filter((w) => w !== 'udpate')) assert.ok(BLOCKED.includes(npmCommand(word)), word);
});

// Claude Code decides deny first, then ask, then allow; * matches any text (#361). PowerShell rules ignore case.
const matches = (rule, tool, command) => {
  if (!rule.startsWith(`${tool}(`)) return false;
  const pattern = rule.slice(tool.length + 1, -1).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${pattern}$`, tool === 'PowerShell' ? 'i' : '').test(command);
};
const claude = (tool, command) => ['deny', 'ask', 'allow'].find((d) => (permissions[d] ?? []).some((rule) => matches(rule, tool, command))) ?? 'none';

// A Codex rule compares words from the start of a command, and the strictest matching rule wins.
const codexRules = [GIT_RULES, RULES].flatMap((file) =>
  read(file).split('\nprefix_rule(\n').slice(1).map((body) => {
    const pattern = JSON.parse(body.match(/ {4}pattern = (\[[\s\S]*?\]),\n {4}decision/)[1].replace(/,\s*\]/g, ']'));
    return { pattern: pattern.map((word) => [word].flat()), decision: body.match(/decision = "(\w+)"/)[1] };
  }),
);
const codex = (command) => {
  const words = command.split(' ');
  const hits = codexRules.filter((rule) => rule.pattern.every((options, i) => options.includes(words[i]))).map((rule) => rule.decision);
  return ['forbidden', 'prompt', 'allow'].find((decision) => hits.includes(decision)) ?? 'none';
};

const FORCE_OR_MAIN = ['git push --force origin x', 'git push -f origin x', 'git push --force-with-lease origin x', 'git push origin main', 'git push origin HEAD:main'];
test('both refuse a force push and a push to main (#361)', () => {
  for (const command of FORCE_OR_MAIN) {
    assert.equal(codex(command), 'forbidden', `Codex: ${command}`);
    for (const tool of ['Bash', 'PowerShell']) assert.equal(claude(tool, command), 'deny', `${tool}: ${command}`);
  }
  // Claude Code compares the whole command, so it also sees these; a Codex rule cannot.
  for (const command of ['git push origin x --force', 'git push origin x -f', 'git push origin +x', 'git push origin x:main']) {
    for (const tool of ['Bash', 'PowerShell']) assert.equal(claude(tool, command), 'deny', `${tool}: ${command}`);
  }
});

test('both run the local branch commands without asking, the destructive ones included (#361, #418)', () => {
  const both = ['git switch main', 'git switch --create feat/1-x origin/main', 'git switch -f main', 'git switch -C x origin/main', 'git switch --discard-changes main', 'git pull --ff-only', 'git fetch origin', 'git fetch --prune origin',
    'git branch --delete feat/1-x', 'git branch -d feat/1-x', 'git branch -D feat/1-x', 'git branch --delete --force feat/1-x', 'git reset --hard', 'git reset --hard origin/main', 'git clean -fd', 'git stash', 'git stash pop', 'git rebase main'];
  for (const command of both) {
    assert.equal(codex(command), 'allow', `Codex: ${command}`);
    for (const tool of ['Bash', 'PowerShell']) assert.equal(claude(tool, command), 'allow', `${tool}: ${command}`);
  }
  for (const command of ['git pull', 'git pull origin main', 'git push origin feat/1-x']) {
    assert.equal(codex(command), 'none', `Codex: ${command}`);
    for (const tool of ['Bash', 'PowerShell']) assert.equal(claude(tool, command), 'none', `${tool}: ${command}`);
  }
});

test('Codex forbids the same package commands as Claude Code, and neither stops npm ci, npm install or a script', () => {
  for (const rule of denied('Bash').filter((r) => !r.startsWith('git '))) assert.equal(codex(rule.replace(/ \*$/, ' x')), 'forbidden', rule);
  for (const command of ['npm ci', 'npm install react', 'npm i react', 'npm run check', 'npm test', 'npm ls', 'npm view react', 'npm outdated', 'npm audit']) {
    assert.equal(codex(command), 'none', `Codex: ${command}`);
    assert.equal(claude('Bash', command), 'none', `Claude: ${command}`);
  }
});

// npm accepts a leading part that fits one command only, and `-x` written as `X` (#178). A Codex rule has no wildcard, so it lists them.
test('Codex lists every short and camelCase form that npm turns into a blocked command, and no other word', () => {
  const plain = (word) => word.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const resolves = (form) => {
    const word = plain(form);
    if (allWords.includes(word)) return blockedWords.includes(word);
    const fits = allWords.filter((w) => w.startsWith(word));
    return fits.length === 1 && blockedWords.includes(fits[0]);
  };
  const camel = (word) => {
    const i = word.search(/-[a-z]/);
    return i < 0 ? [word] : camel(word.slice(i + 2)).flatMap((rest) => [word.slice(0, i + 2) + rest, word.slice(0, i) + word[i + 1].toUpperCase() + rest]);
  };
  const forms = new Set(blockedWords.flatMap((word) => Array.from(word, (_, i) => word.slice(0, i + 1))).flatMap(camel).filter(resolves));
  const listed = codexRules.filter((rule) => rule.pattern.length === 2 && rule.pattern[0].includes('npm')).flatMap((rule) => rule.pattern[1]);
  assert.deepEqual([...listed].sort(), [...forms].sort());
});

// Runs only where the Codex CLI is installed (not in CI): its own parser judges sample commands.
const cli = (...args) => spawnSync('codex', args, { shell: process.platform === 'win32', encoding: 'utf8' });
test('the Codex CLI decides the same', { skip: cli('--version').status !== 0 && 'codex CLI not installed' }, () => {
  const check = (command) => JSON.parse(cli('execpolicy', 'check', '--rules', path.join(root, RULES), '--rules', path.join(root, GIT_RULES), '--', ...command.split(' ')).stdout);
  for (const command of [...FORCE_OR_MAIN, 'npm update', 'npx shadcn', 'yarn', 'npm audit fix', 'npm upd', 'npm installTest']) assert.equal(check(command).decision, 'forbidden', command);
  for (const command of ['npm ci', 'npm install react', 'npm run check']) assert.deepEqual(check(command).matchedRules, [], command);
});
