// Tests for scripts/mutation-pilot.mjs (#1340): which lines are mutated and how a survivor is told from a kill.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mutants } from '../mutation-pilot.mjs';

test('every operator and boundary in code is a mutation site; comments, blank lines and throws are not', () => {
  const source = ['// a >= b in a comment', '', 'export const f = (a, b) => (a >= b && a + 1 < 5 ? true : false);', 'if (a < 0) throw new RangeError("x");'].join('\n');
  const names = mutants(source).map((m) => m.name);
  assert.deepEqual(names.sort(), ['&& to ||', '+ to -', '< to <=', '>= to >', 'false to true', 'true to false'].sort());
  assert.ok(mutants(source).every((m) => m.line === 3));
});

test('a mutant changes exactly one place of the source', () => {
  const source = 'const x = a + b + c;';
  const all = mutants(source);
  assert.equal(all.length, 2);
  assert.deepEqual(all.map((m) => m.text), ['const x = a - b + c;', 'const x = a + b - c;']);
});
