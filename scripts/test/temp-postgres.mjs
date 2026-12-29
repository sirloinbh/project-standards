// A throwaway PostgreSQL server for tests, from the binaries on this machine (GitHub's Ubuntu runners have them), and a
// client with the two methods of `pg` that the managed files use. No npm package, no existing database is touched.
// Not a test file itself.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const exe = process.platform === 'win32' ? '.exe' : '';
const versions = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort((a, b) => Number(b) - Number(a)).map((v) => path.join(dir, v, 'bin')) : []);
const candidates = [process.env.PG_BIN, ...versions('/usr/lib/postgresql'), ...versions('C:/Program Files/PostgreSQL')];
/** The folder of initdb, postgres, psql and pg_dump; undefined when PostgreSQL is not installed. */
export const pgBin = candidates.find((dir) => dir && fs.existsSync(path.join(dir, `initdb${exe}`)));
// CI must run these tests, so a runner without PostgreSQL fails there instead of skipping them.
export const skipWithoutPostgres = !pgBin && !process.env.CI && 'PostgreSQL is not installed';

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** Starts an empty server. The superuser is `postgres`, sign-in needs no password, and only 127.0.0.1 can connect. */
export async function startPostgres() {
  if (!pgBin) throw new Error('PostgreSQL is not installed (set PG_BIN to its bin folder)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'temp-postgres-'));
  const data = path.join(dir, 'data');
  const init = spawnSync(path.join(pgBin, `initdb${exe}`), ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C', '--no-sync'], { encoding: 'utf8' });
  if (init.status !== 0) throw new Error(`initdb failed: ${init.stderr}`);
  const port = await freePort();
  const settings = ['listen_addresses=127.0.0.1', `port=${port}`, 'fsync=off', 'shared_buffers=16MB', 'max_connections=20'];
  if (process.platform !== 'win32') settings.push(`unix_socket_directories=${dir}`);
  let log = '';
  const child = spawn(path.join(pgBin, `postgres${exe}`), ['-D', data, ...settings.flatMap((s) => ['-c', s])], { stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr.on('data', (chunk) => (log += chunk));
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const stop = async () => {
    // `pg_ctl stop` also ends the child processes on Windows, where a signal would not.
    spawnSync(path.join(pgBin, `pg_ctl${exe}`), ['stop', '-D', data, '-m', 'immediate', '-w'], { stdio: 'ignore' });
    await exited;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  for (let i = 0; ; i++) {
    try {
      (await connect({ port })).release();
      break;
    } catch (error) {
      if (i === 100 || child.exitCode !== null) {
        await stop();
        throw new Error(`PostgreSQL did not start: ${error.message}\n${log}`);
      }
      await sleep(100);
    }
  }
  return { port, dir, stop, pool: (user = 'postgres', database = 'postgres') => ({ connect: () => connect({ port, user, database }) }) };
}

const int = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const short = (n) => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b; };
const text = (s) => Buffer.from(`${s}\0`);
const message = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([Buffer.from(type), int(body.length + 4), body]); };
// The parsers of `pg` for the types the tests read; like `pg`, bigint and numeric stay text.
const parsers = { 16: (v) => v === 't', 21: Number, 23: Number, 114: JSON.parse, 3802: JSON.parse };

/** One connection: `query(sql, values)` and `release()`, over the PostgreSQL wire protocol. */
async function connect({ port, user = 'postgres', database = 'postgres' }) {
  const socket = net.connect(port, '127.0.0.1');
  let buffer = Buffer.alloc(0);
  let pending;
  const settle = (error) => {
    const p = pending;
    pending = undefined;
    if (error) p?.reject(error);
    else p?.resolve({ rows: p.rows });
  };
  const wait = () => new Promise((resolve, reject) => (pending = { resolve, reject, rows: [], fields: [] }));
  socket.on('error', settle).on('close', () => settle(new Error('connection closed')));
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 5 && buffer.length > buffer.readInt32BE(1)) {
      const [type, body] = [String.fromCharCode(buffer[0]), buffer.subarray(5, buffer.readInt32BE(1) + 1)];
      buffer = buffer.subarray(buffer.readInt32BE(1) + 1);
      if (!pending) continue;
      if (type === 'E') pending.error = new Error(/\0M([^\0]*)/.exec(`\0${body}`)[1]);
      if (type === 'T') {
        let at = 2;
        for (let i = body.readInt16BE(0); i > 0; i--) {
          const end = body.indexOf(0, at);
          pending.fields.push({ name: body.toString('utf8', at, end), type: body.readInt32BE(end + 7) });
          at = end + 19;
        }
      }
      if (type === 'D') {
        let at = 2;
        const row = {};
        for (const field of pending.fields) {
          const size = body.readInt32BE(at);
          at += 4;
          const value = size < 0 ? null : body.toString('utf8', at, at + size);
          row[field.name] = value === null ? null : (parsers[field.type] ?? String)(value);
          at += Math.max(size, 0);
        }
        pending.rows.push(row);
      }
      if (type === 'Z') settle(pending.error);
      else if (type === 'E' && !pending.ready) settle(pending.error); // refused before the first ReadyForQuery
    }
  });
  const started = wait();
  const parameters = Buffer.concat([int(196608), text('user'), text(user), text('database'), text(database), Buffer.from([0])]);
  socket.write(Buffer.concat([int(parameters.length + 4), parameters]));
  await started;
  return {
    release: () => socket.end(message('X')),
    query(sql, values = []) {
      const result = wait();
      pending.ready = true;
      if (values.length === 0) socket.write(message('Q', text(sql)));
      else {
        const bound = values.map((v) => (v === null || v === undefined ? int(-1) : Buffer.concat([int(Buffer.byteLength(String(v))), Buffer.from(String(v))])));
        socket.write(Buffer.concat([
          message('P', text(''), text(sql), short(0)),
          message('B', text(''), text(''), short(0), short(values.length), ...bound, short(0)),
          message('D', Buffer.from('P'), text('')),
          message('E', text(''), int(0)),
          message('S'),
        ]));
      }
      return result;
    },
  };
}
