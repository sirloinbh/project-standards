// The top bar's account entry is the design system's AccountMenu (#1597, ADR-0033 section 2). The apps own their
// sign-in tests, so the template source is checked here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = fs.readFileSync(path.join(root, 'templates/ui/frontend/src/sign-in.tsx'), 'utf8');
const account = source.slice(source.indexOf('export function AccountActions'));

test('AccountActions renders the shared AccountMenu with what the session holds', () => {
  assert.match(source, /import \{ AccountMenu \} from '\.\/components\/account-menu\/account-menu';/);
  assert.doesNotMatch(source, /lucide-react/);
  assert.match(account, /<AccountMenu\b/);
  assert.match(account, /name=\{user\.name \?\? ''\}/);
  assert.match(account, /email=\{user\.email \?\? ''\}/);
  assert.match(account, /plan=\{plan\}/);
  assert.match(account, /image=\{user\.image \?\? undefined\}/);
});

test('"My account" goes to the account center and returns to this page; sign-out returns to the app origin', () => {
  assert.match(account, /accountHref=\{accountUrl\(origin, window\.location\.href\)\}/);
  assert.match(source, /\/account\?returnTo=\$\{encodeURIComponent\(returnTo\)\}/);
  assert.match(source, /onSignOut=\{\(\) =>\s*void stopPushBeforeSignOut\(\)\.then\(\(\) =>\s*window\.location\.assign\(signOutUrl\(origin, window\.location\.origin\)\)/);
});

test('there is no sign-in, no menu: AccountActions returns nothing without a user or an auth origin', () => {
  assert.match(account, /if \(!user \|\| !origin\) return null;/);
});
