import assert from 'node:assert/strict';
import test from 'node:test';
import { addHeader, commentStyle, hasHeader, mergeSection, PROJECT_MARKER, renderFile, renderText } from '../lib/render.mjs';

const vars = { project: { name: 'study-log' }, ports: { web: 8102 }, versions: { node: '24.21.0' }, features: { e2e: false } };

test('fills dotted variables with or without spaces', () => {
  assert.equal(renderText('{{project.name}}:{{ ports.web }} node {{versions.node}} e2e={{features.e2e}}', vars), 'study-log:8102 node 24.21.0 e2e=false');
});

test('accepts npm package names as keys', () => {
  assert.equal(renderText('{{versions.packages.@sirloinbh/tsconfig}}', { versions: { packages: { '@sirloinbh/tsconfig': '1.0.0' } } }), '1.0.0');
});

test('leaves GitHub Actions ${{ }} expressions untouched', () => {
  const yml = 'image: node:{{versions.node}}\nref: ${{ github.sha }}\ntoken: ${{secrets.NODE_AUTH_TOKEN}}';
  assert.equal(renderText(yml, vars), 'image: node:24.21.0\nref: ${{ github.sha }}\ntoken: ${{secrets.NODE_AUTH_TOKEN}}');
});

test('fails on missing or non-scalar variables and names the file', () => {
  assert.throws(() => renderText('{{project.title}} {{ports}}', vars, 'templates/app/x'), {
    message: 'templates/app/x: undefined template variable(s): project.title, ports',
  });
});

test('keeps a JSX object literal such as style={{ height }} as code, not a variable (#1510)', () => {
  const tsx = '<div style={{ height }} /><span style={{ height: 1 }} />';
  assert.equal(renderText(tsx, vars), tsx);
  assert.throws(() => renderText('x {{ports}}', vars, 'f'), /undefined template variable\(s\): ports/);
});

test('picks a comment style per file type', () => {
  assert.equal(commentStyle('.editorconfig'), 'hash');
  assert.equal(commentStyle('frontend/Dockerfile'), 'hash');
  assert.equal(commentStyle('.github/workflows/ci.yml'), 'hash');
  assert.equal(commentStyle('deploy/autodeploy.service'), 'hash');
  assert.equal(commentStyle('deploy/autodeploy.timer'), 'hash');
  assert.equal(commentStyle('scripts/claude-skills.mjs'), 'slash');
  assert.equal(commentStyle('AGENTS.md'), 'html');
  assert.equal(commentStyle('src/theme.css'), 'css');
  assert.equal(commentStyle('.prettierrc.json'), null);
  assert.equal(commentStyle('.nvmrc'), null);
});

test('adds the header on the first line pointing to the template folder', () => {
  assert.equal(
    addHeader('root = true\n', '.editorconfig', 'templates/common/.editorconfig'),
    '# Managed file. Edit it in sirloinbh/project-standards templates/common/\nroot = true\n',
  );
});

test('a file synced before #455 with the Korean header still counts as having the header', () => {
  assert.equal(hasHeader('# 중앙 관리 파일. 수정은 sirloinbh/project-standards의 templates/common/에서\nroot = true\n'), true);
  assert.equal(hasHeader('root = true\n'), false);
});

test('keeps shebangs, Dockerfile directives, and Markdown frontmatter first', () => {
  assert.match(addHeader('#!/usr/bin/env bash\necho\n', 'deploy/run.sh', 'templates/app/deploy/run.sh'), /^#!\/usr\/bin\/env bash\n# Managed file/);
  assert.match(addHeader('# syntax=docker/dockerfile:1\nFROM node\n', 'Dockerfile', 'templates/app/Dockerfile'), /^# syntax=docker\/dockerfile:1\n# Managed file/);
  const skill = addHeader('---\nname: std-x\n---\n\n# Title\n', 'skills/std-x/SKILL.md', 'templates/common/skills/std-x/SKILL.md');
  assert.match(skill, /^---\nname: std-x\n---\n\n<!-- Managed file\. Edit it in sirloinbh\/project-standards templates\/common\/skills\/std-x\/ -->\n\n# Title/);
});

test('a delivered UI kit Markdown file gets a blank line after the header, other Markdown files do not (#1219)', () => {
  const kit = addHeader('# Markdown\n\nText\n', 'frontend/src/components/markdown/markdown.md', 'templates/ui/frontend/src/components/markdown/markdown.md');
  assert.equal(kit, '<!-- Managed file. Edit it in sirloinbh/project-standards templates/ui/frontend/src/components/markdown/ -->\n\n# Markdown\n\nText\n');
  assert.match(addHeader('# Doc\n', 'docs/x.md', 'templates/common/docs/x.md'), /-->\n# Doc\n$/);
});

test('does not add a second header or a header to JSON', () => {
  const once = addHeader('root = true\n', '.editorconfig', 'templates/common/.editorconfig');
  assert.equal(addHeader(once, '.editorconfig', 'templates/common/.editorconfig'), once);
  assert.equal(addHeader('{}\n', '.prettierrc.json', 'templates/app/.prettierrc.json'), '{}\n');
});

test('section files keep the target project part below the marker', () => {
  const rendered = `node_modules/\n.env\n${PROJECT_MARKER}\n`;
  assert.equal(mergeSection(rendered, `old/\n${PROJECT_MARKER}\r\ntest-results/\r\n`, '.gitignore'), `node_modules/\n.env\n${PROJECT_MARKER}\ntest-results/\n`);
  assert.equal(mergeSection(rendered, null, '.gitignore'), `node_modules/\n.env\n${PROJECT_MARKER}\n`);
  // First sync without a marker: lines the central part lacks move below the marker instead of being lost.
  assert.equal(mergeSection(rendered, 'node_modules/\r\n.env\r\n\r\ntest-results/\r\nplaywright-report/\r\n', '.gitignore'), `node_modules/\n.env\n${PROJECT_MARKER}\ntest-results/\nplaywright-report/\n`);
  assert.throws(() => mergeSection('node_modules/\n', null, '.gitignore'), /must end with "# --- project ---"/);
});

test('renderFile normalizes CRLF templates, fills variables, and adds the header', () => {
  const out = renderFile({ text: '﻿param()\r\nWrite-Host {{project.name}}\r\n', file: 'scripts/x.ps1', source: 'templates/app/scripts/x.ps1', vars });
  assert.equal(out, '# Managed file. Edit it in sirloinbh/project-standards templates/app/scripts/\nparam()\nWrite-Host study-log\n');
});

test('.ps1 headers stay ASCII for Windows PowerShell 5.1 and are not added twice', () => {
  const once = addHeader('param()\n', 'scripts/x.ps1', 'templates/app/scripts/x.ps1');
  assert.ok([...once].every((ch) => ch.charCodeAt(0) < 128), once);
  assert.equal(addHeader(once, 'scripts/x.ps1', 'templates/app/scripts/x.ps1'), once);
});

test('a hand-written header line in a template matches the header text, so the sync adds no second header (#494)', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const bad = [];
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else for (const line of (await readFile(path, 'utf8')).split('\n')) if (/managed file\. edit it in/i.test(line) && !hasHeader(line)) bad.push(`${path}: ${line.trim()}`);
    }
  };
  await walk(new URL('../../templates', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  assert.deepEqual(bad, []);
});
