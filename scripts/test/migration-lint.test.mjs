// Tests for scripts/migration-lint.mjs (#1341): locking and empty-table-only statements warn, safe ones do not.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { lint, statements } from '../migration-lint.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migration-lint.mjs');
const messages = (sql) => lint(sql).map((w) => w.message);

test('comments, strings and dollar-quoted bodies do not count as statements', () => {
  assert.deepEqual(statements("-- CREATE INDEX x ON t(a);\nSELECT 'a;b'; DO $$ BEGIN PERFORM 1; END $$;"), ["SELECT ''", "DO ''"]);
});

test('an apostrophe in a comment does not hide the next statement, and a comment marker in a string or a quoted name is not a comment (#1570)', () => {
  const risky = 'ALTER TABLE users ADD COLUMN age int NOT NULL;';
  assert.match(messages(`-- it's a note\n${risky}\n-- that's all\n`)[0], /fails on a table that has rows/);
  assert.match(messages(`/* it's a note */\n${risky}\n/* that's all */`)[0], /fails on a table that has rows/);
  assert.deepEqual(statements("SELECT '-- not a comment'; SELECT 1"), ["SELECT ''", 'SELECT 1']);
  assert.deepEqual(statements('SELECT "a--b" FROM t; SELECT 2'), ['SELECT "a--b" FROM t', 'SELECT 2']);
  assert.deepEqual(statements("SELECT 1; -- it's\nSELECT 2; -- don't"), ['SELECT 1', 'SELECT 2']);
});

test('an index on an existing table warns, and an index on a table created in the same file does not', () => {
  assert.match(messages('CREATE INDEX IF NOT EXISTS idx_a ON workouts (day);')[0], /blocks writes/);
  assert.deepEqual(messages('CREATE TABLE IF NOT EXISTS t (a int);\nCREATE INDEX IF NOT EXISTS idx_t ON t (a);'), []);
  assert.deepEqual(messages('CREATE INDEX CONCURRENTLY idx_a ON workouts (day);'), []);
});

test('a NOT NULL column without a default, a type change, a constraint without NOT VALID and SET NOT NULL warn', () => {
  assert.match(messages('ALTER TABLE workouts ADD COLUMN IF NOT EXISTS note text NOT NULL;')[0], /fails on a table that has rows/);
  assert.deepEqual(messages("ALTER TABLE workouts ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '';"), []);
  assert.match(messages('ALTER TABLE workouts ALTER COLUMN weight TYPE numeric(6,2);')[0], /rewrite the table/);
  assert.match(messages('ALTER TABLE workouts ADD CONSTRAINT w_fk FOREIGN KEY (a) REFERENCES b (id);')[0], /NOT VALID/);
  assert.deepEqual(messages('ALTER TABLE workouts ADD CONSTRAINT w_fk FOREIGN KEY (a) REFERENCES b (id) NOT VALID;'), []);
  assert.match(messages('ALTER TABLE workouts ALTER COLUMN a SET NOT NULL;')[0], /scans the whole table/);
  assert.match(messages('ALTER TABLE workouts ADD COLUMN token uuid DEFAULT gen_random_uuid();')[0], /volatile DEFAULT/);
  assert.match(messages('LOCK TABLE workouts IN ACCESS EXCLUSIVE MODE;')[0], /blocks other sessions/);
});

test('a test migration with a locking statement produces a warning annotation in the command line, and the exit code stays 0', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migration-lint-'));
  const file = path.join(dir, '014_locking.sql');
  fs.writeFileSync(file, 'CREATE INDEX idx_w ON workouts (day);\n');
  const run = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  assert.equal(run.status, 0);
  assert.match(run.stdout, /::warning file=.*014_locking\.sql,title=Migration::CREATE INDEX on the existing table workouts/);
  assert.match(run.stdout, /1 warning\(s\) in 1 file\(s\)/);
});
