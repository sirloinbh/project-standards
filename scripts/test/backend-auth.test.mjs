// Tests the managed backend file templates/app/backend/src/standard/auth.ts (#667): sign-in is off only in explicit
// local mode. The file imports @sirloinbh/auth-client, which apps install from npm; here it points at packages/.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const source = fs.readFileSync('templates/app/backend/src/standard/auth.ts.tmpl', 'utf8');
const client = pathToFileURL(path.resolve('packages/auth-client/index.mjs')).href;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backend-auth-'));
const file = path.join(dir, 'auth.ts');
fs.writeFileSync(file, source.replace('{{project.name}}', 'test-app').replace("'@sirloinbh/auth-client'", `'${client}'`));
const { CROSS_SITE_WRITE_MESSAGE, isCrossSiteWrite, listenHost, sharedAuth } = await import(pathToFileURL(file).href);
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const quiet = () => {};

test('with AUTH_INTERNAL_URL it returns the session check in every mode', () => {
  for (const NODE_ENV of [undefined, 'production', 'staging', 'development'])
    assert.equal(typeof sharedAuth({ AUTH_INTERNAL_URL: 'http://shared-auth-api:3110', NODE_ENV }, quiet), 'function', String(NODE_ENV));
});

test('without AUTH_INTERNAL_URL it refuses to start unless the mode is explicitly local', () => {
  for (const NODE_ENV of [undefined, '', 'production', 'staging', 'prod', 'Development'])
    assert.throws(() => sharedAuth({ NODE_ENV }, quiet), /AUTH_INTERNAL_URL is required/, String(NODE_ENV));
  assert.throws(() => sharedAuth({ NODE_ENV: 'production', AUTH_DISABLED: '0' }, quiet), /AUTH_INTERNAL_URL is required/);
});

test('explicit local mode returns undefined and logs one warning', () => {
  for (const env of [{ NODE_ENV: 'development' }, { NODE_ENV: 'test' }, { AUTH_DISABLED: '1' }]) {
    const lines = [];
    assert.equal(sharedAuth(env, (m) => lines.push(m)), undefined, JSON.stringify(env));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /WITHOUT sign-in/);
  }
});

test('listenHost: all interfaces only with the sign-in, 127.0.0.1 without, and HOST wins', () => {
  assert.equal(listenHost(true, {}), '0.0.0.0');
  assert.equal(listenHost(false, {}), '127.0.0.1');
  assert.equal(listenHost(false, { HOST: '0.0.0.0' }), '0.0.0.0');
  assert.equal(listenHost(true, { HOST: '127.0.0.1' }), '127.0.0.1');
});

// #1455: fetch metadata keeps a sibling subdomain (same-site, with the shared cookie) from writing.
test('isCrossSiteWrite refuses a browser write that is not same-origin, and judges only writes', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'post'])
    for (const site of ['same-site', 'cross-site', 'bogus']) assert.equal(isCrossSiteWrite(method, site), true, `${method} ${site}`);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'])
    for (const site of ['same-origin', 'none', undefined]) assert.equal(isCrossSiteWrite(method, site), false, `${method} ${site}`);
  for (const method of ['GET', 'HEAD', 'OPTIONS']) assert.equal(isCrossSiteWrite(method, 'cross-site'), false, method);
});

test('the shared sign-in refuses a cross-site write with 403 { error } before it asks for a session, and lets other requests through to the session check', async () => {
  const middleware = sharedAuth({ AUTH_INTERNAL_URL: 'http://127.0.0.1:1' }, quiet);
  const call = async (method, headers) => {
    let status;
    let body;
    const res = { status: (code) => ((status = code), { json: (value) => (body = value) }) };
    let passed = false;
    await middleware({ method, headers, get: (name) => headers[name.toLowerCase()], cookies: {} }, res, () => (passed = true));
    return { status, body, passed };
  };
  assert.deepEqual(await call('POST', { 'sec-fetch-site': 'same-site' }), { status: 403, body: { error: CROSS_SITE_WRITE_MESSAGE }, passed: false });
  assert.equal((await call('DELETE', { 'sec-fetch-site': 'cross-site' })).status, 403);
  // Without the header, or same-origin, the request reaches the session check (unreachable here, so it is not a 403 and does not pass).
  for (const headers of [{}, { 'sec-fetch-site': 'same-origin' }]) assert.notEqual((await call('POST', headers)).status, 403, JSON.stringify(headers));
  assert.notEqual((await call('GET', { 'sec-fetch-site': 'cross-site' })).status, 403);
});
