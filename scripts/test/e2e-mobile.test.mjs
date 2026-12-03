// The phone-width e2e project and the overflow helper (#1349). Playwright is not installed here, so the config is
// read as text and the helper's arithmetic is checked in test/scaffold.test.mjs through the rendered files.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const config = fs.readFileSync('templates/e2e/playwright.config.ts.tmpl', 'utf8');
const helper = fs.readFileSync('templates/e2e/e2e/support/overflow.ts', 'utf8');
const ignore = fs.readFileSync('templates/app/.prettierignore.tmpl', 'utf8');

test('the Playwright config has a desktop and a 375x812 touch mobile project that skips screenshot comparison', () => {
  assert.match(config, /projects: \[\s*\{ name: 'desktop' \},/);
  assert.match(config, /name: 'mobile',\s*use: \{ viewport: \{ width: 375, height: 812 \}, hasTouch: true, isMobile: true \},\s*ignoreSnapshots: true,/);
});

test('the overflow helper compares scrollWidth with clientWidth and guards every test through an automatic fixture', () => {
  assert.match(helper, /document\.documentElement\.scrollWidth/);
  assert.match(helper, /document\.documentElement\.clientWidth/);
  assert.match(helper, /toBeLessThanOrEqual\(clientWidth\)/);
  assert.match(helper, /\{ auto: true \}/);
  assert.match(helper, /export \{ expect \} from '@playwright\/test'/);
});

test('the helper is a managed file that Prettier leaves alone (the central repo checks it by hash)', () => {
  assert.match(ignore, /^e2e\/support\/overflow\.ts$/m);
});
