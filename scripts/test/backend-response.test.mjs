// Tests the managed response checker templates/app/backend/test/standard/response.ts (#1336) with stand-in schemas that
// have the one method it uses (safeParse), and the response part of the document builder templates/app/backend/src/standard/openapi.ts.
// Zod is not installed in this repository; the same check with real Zod runs in the scaffold's backend/test/openapi.test.ts.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'zod/v4') return { url: 'data:text/javascript,export const toJSONSchema = (schema, o) => ({ $schema: "x", io: o.io, ...schema.json });', shortCircuit: true };
    // The templates import each other as '.js' (the TypeScript way); the files here are '.ts'.
    if (specifier.endsWith('.js') && context.parentURL?.endsWith('.ts')) return next(specifier.replace(/.js$/, '.ts'), context);
    return next(specifier, context);
  },
});
const { errorStatuses, buildOpenApi } = await import('../../templates/app/backend/src/standard/openapi.ts');
const { expectResponse, responseProblems } = await import('../../templates/app/backend/test/standard/response.ts');

// safeParse of an object schema with one required string field `name`: unknown keys are dropped, as Zod does.
const nameSchema = {
  json: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  safeParse(data) {
    if (data === null || typeof data !== 'object' || typeof data.name !== 'string') return { success: false, error: { issues: [{ path: ['name'], message: 'expected string' }] } };
    return { success: true, data: { name: data.name } };
  },
};
const operations = {
  'GET /api/things/:id': { summary: 'Read', response: ['Thing', nameSchema], status: [200, 404] },
  'POST /api/things': { summary: 'Create', body: ['NewThing', nameSchema], status: [201, 400] },
  'GET /api/health': { summary: 'Health', status: [200, 500], public: true },
};

test('errorStatuses adds 401 and 429 for guarded routes, 413 for a body, and drops the success status', () => {
  assert.deepEqual(errorStatuses(operations['GET /api/things/:id']), [401, 404, 429]);
  assert.deepEqual(errorStatuses(operations['POST /api/things']), [400, 401, 413, 429]);
  assert.deepEqual(errorStatuses(operations['GET /api/health']), [500]);
});

test('a matching success answer and a documented error answer have no problems', () => {
  assert.deepEqual(responseProblems(operations, 'GET /api/things/:id', { status: 200, data: { name: 'a' } }), []);
  assert.deepEqual(responseProblems(operations, 'GET /api/things/:id', { status: 404, data: { error: 'Not found' } }), []);
  assert.deepEqual(responseProblems(operations, 'GET /api/things/:id', { status: 401, data: { error: 'unauthorized' } }), []);
  assert.deepEqual(responseProblems(operations, 'POST /api/things', { status: 201, data: { anything: 1 } }), [], 'a route without a response schema accepts any success body');
});

test('a deliberately wrong answer fails: wrong body, extra field, undocumented status, bad error shape, unknown route', () => {
  assert.match(responseProblems(operations, 'GET /api/things/:id', { status: 200, data: { name: 5 } })[0], /name expected string/);
  assert.match(responseProblems(operations, 'GET /api/things/:id', { status: 200, data: { name: 'a', secret: 1 } })[0], /does not describe/);
  assert.match(responseProblems(operations, 'GET /api/things/:id', { status: 418, data: {} })[0], /status 418 is not documented \(documented: 200, 401, 404, 429\)/);
  assert.match(responseProblems(operations, 'GET /api/things/:id', { status: 404, data: { message: 'x' } })[0], /\{ error: string \}/);
  assert.match(responseProblems(operations, 'GET /api/nope', { status: 200, data: {} })[0], /not in the operation table/);
  assert.throws(() => expectResponse(operations, 'GET /api/things/:id', { status: 200, data: { name: 5 } }), assert.AssertionError);
  expectResponse(operations, 'GET /api/things/:id', { status: 200, data: { name: 'a' } });
});

test('a route with two success statuses checks and documents the body of each (#1898)', () => {
  const doneSchema = {
    json: { type: 'object', properties: { done: { type: 'boolean' } } },
    safeParse: (data) => (typeof data?.done === 'boolean' ? { success: true, data: { done: data.done } } : { success: false, error: { issues: [{ path: ['done'], message: 'expected boolean' }] } }),
  };
  const put = { summary: 'Write', body: ['NewThing', nameSchema], response: ['Thing', nameSchema], responses: { 201: ['Thing', nameSchema], 202: ['Done', doneSchema], 204: null }, status: [200, 201, 202, 204, 400] };
  const table = { 'PUT /api/things/:id': put };
  const problems = (status, data) => responseProblems(table, 'PUT /api/things/:id', { status, data });
  for (const [status, data] of [[200, { name: 'a' }], [201, { name: 'a' }], [202, { done: true }], [204, null], [400, { error: 'x' }]]) assert.deepEqual(problems(status, data), [], String(status));
  assert.match(problems(201, { name: 5 })[0], /201: name expected string/);
  assert.match(problems(202, { name: 'a' })[0], /202: done expected boolean/);
  assert.match(problems(418, {})[0], /documented: 200, 201, 202, 204, 400, 401, 413, 429/);
  assert.deepEqual(errorStatuses(put), [400, 401, 413, 429]);
  const build = (op) => buildOpenApi({ title: 'T', description: 'D', operations: { 'PUT /api/things/:id': { ...put, ...op } } });
  const { responses } = build({}).paths['/api/things/{id}'].put;
  const ref = (status) => responses[status].content?.['application/json'].schema.$ref;
  assert.deepEqual([200, 201, 202, 204, 400].map(ref), ['#/components/schemas/Thing', '#/components/schemas/Thing', '#/components/schemas/Done', undefined, '#/components/schemas/Error']);
  assert.throws(() => build({ responses: { 404: null } }), /responses lists 404, which is not a success status/);
  assert.throws(() => build({ responses: { 200: null } }), /the first status; describe its body with response/);
  assert.throws(() => build({ responses: { 206: null } }), /responses lists 206, which is not in status/);
  assert.throws(() => build({ responses: { 204: ['Thing', nameSchema] } }), /a 204 answer has no body/);
});

test('the document describes a response as the output type and rejects a name used for two schemas', () => {
  const doc = buildOpenApi({ title: 'T', description: 'D', operations: { 'GET /api/things/:id': operations['GET /api/things/:id'] } });
  assert.deepEqual(doc.paths['/api/things/{id}'].get.responses['200'].content['application/json'].schema, { $ref: '#/components/schemas/Thing' });
  assert.equal(doc.components.schemas.Thing.io, 'output');
  const other = { json: { type: 'string' } };
  assert.throws(
    () => buildOpenApi({ title: 'T', description: 'D', operations: { 'GET /api/a': { summary: 'A', response: ['Thing', nameSchema], status: [200] }, 'GET /api/b': { summary: 'B', response: ['Thing', other], status: [200] } } }),
    /component name 'Thing' is already used/,
  );
  assert.throws(() => buildOpenApi({ title: 'T', description: 'D', operations: { 'GET /api/a': { summary: 'A', response: ['A', nameSchema], produces: 'text/csv', status: [200] } } }), /cannot both describe/);
  assert.throws(() => buildOpenApi({ title: 'T', description: 'D', operations: { 'DELETE /api/a': { summary: 'A', response: ['A', nameSchema], status: [204] } } }), /204/);
});
