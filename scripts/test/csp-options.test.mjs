// Per-app additions to the managed Content Security Policy: registry service.csp (#1822).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { validate } from '../lib/schema.mjs';
import { renderProfile } from '../lib/templates.mjs';
import { buildVars } from '../lib/vars.mjs';
import { appTargets, data, root } from './deploy-helpers.mjs';

const policy = (target) => {
  const files = renderProfile({ root, profile: 'app', folders: ['app'], vars: buildVars(data, target, { centralSha: 'abcdef1234567' }) });
  return files.find((f) => f.path === 'frontend/nginx.conf').content.match(/map \$host \$csp \{\s*default "([^"]*)";/)[1];
};
const directive = (csp, name) => csp.split('; ').find((d) => d.startsWith(`${name} `));

test('only workout-memo may compile WebAssembly and only dev-career-portfolio loads Google Fonts; the rest is the shared policy', () => {
  const shared = policy(appTargets.find((t) => t.project === 'home'));
  assert.equal(directive(shared, 'script-src'), "script-src 'self'");
  assert.equal(directive(shared, 'style-src'), "style-src 'self' 'unsafe-inline'");
  assert.equal(directive(shared, 'font-src'), "font-src 'self' data:");
  const expected = {
    'workout-memo': shared.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'"),
    'dev-career-portfolio': shared
      .replace("'unsafe-inline'", "'unsafe-inline' https://fonts.googleapis.com")
      .replace("font-src 'self' data:", "font-src 'self' data: https://fonts.gstatic.com"),
  };
  for (const target of appTargets) assert.equal(policy(target), expected[target.project] ?? shared, target.project);
});

test('the registry accepts full https hosts only, and no script host', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(root, 'registry/projects.schema.json'), 'utf8'));
  const errors = (csp) => {
    const projects = structuredClone(data.projects);
    projects.projects[0].service.csp = csp;
    return validate(schema, projects);
  };
  assert.deepEqual(errors({ wasm: true, styleHosts: ['https://fonts.googleapis.com'] }), []);
  for (const host of ['https:', '*', 'https://*.gstatic.com', 'http://fonts.gstatic.com', 'https://a.example/x', "https://a.example; script-src *", "'unsafe-eval'"])
    assert.notEqual(errors({ fontHosts: [host] }).length, 0, host);
  assert.notEqual(errors({ scriptHosts: ['https://cdn.jsdelivr.net'] }).length, 0);
});
