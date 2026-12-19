// In-app feedback and privacy-friendly usage counts for the apps (#1328), stored in the app's own database. No third party sees anything.
// Feedback is a short message the user types; usage is a counter per day and action name, with no user, session, IP or user agent.
// The daily server report prints the new feedback count and the usage counts (deploy/report.sh). Docs: docs/feedback.md in project-standards.
//
//   registerFeedbackRoutes(app, { db: pool });   // under /api, so app.use('/api', auth) guards it
//
// The tables `feedback` and `usage_counts` come from FEEDBACK_SQL; put it in the app's next migration.
import { createHmac, randomBytes } from 'node:crypto';

import type { Express, Request, Response } from 'express';

export const CATEGORIES = ['bug', 'idea', 'other'] as const;
export type FeedbackCategory = (typeof CATEGORIES)[number];
export type FeedbackInput = { category: FeedbackCategory; message: string; path: string };
/** What `new Pool()` of `pg` offers, so a test can pass a fake. */
export type FeedbackDb = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
};

/** The `feedback` and `usage_counts` tables. Put it in the app's own next migration; it is safe to run twice. */
export const FEEDBACK_SQL = `CREATE TABLE IF NOT EXISTS feedback (
  id bigserial PRIMARY KEY,
  category text NOT NULL CHECK (category IN ('bug', 'idea', 'other')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  path text NOT NULL CHECK (char_length(path) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS feedback_created_at_idx ON feedback (created_at);
CREATE TABLE IF NOT EXISTS usage_counts (
  day date NOT NULL,
  action text NOT NULL CHECK (action ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (day, action)
);`;

/**
 * Daily active users without a person's identity (#1328): one row per user and day, the user id hashed with a secret that exists for
 * one day only. The secret of an earlier day is deleted, so a hash cannot be linked to the user afterwards, and the same person cannot
 * be followed across days. Add it to the app's next migration when the app turns `activeUsers` on; it is safe to run twice.
 */
export const ACTIVE_USERS_SQL = `CREATE TABLE IF NOT EXISTS usage_day_secret (
  day date PRIMARY KEY,
  secret text NOT NULL
);
CREATE TABLE IF NOT EXISTS usage_users (
  day date NOT NULL,
  user_hash text NOT NULL CHECK (user_hash ~ '^[0-9a-f]{32}$'),
  PRIMARY KEY (day, user_hash)
);`;

export const MAX_MESSAGE = 2000;
const MAX_PATH = 100;
/** The request body limit in bytes: a feedback message is at most 2000 characters (up to 4 bytes each in JSON escapes is far past real use). */
export const MAX_BODY_BYTES = 8192;
/** One in-process window each: at most this many feedback messages an hour and usage counts a minute are stored. */
export const MAX_FEEDBACK_PER_HOUR = 20;
export const MAX_USAGE_PER_MINUTE = 120;
/** At most this many different action names are kept for one day, so a loop in a page cannot fill the table. */
export const MAX_ACTIONS_PER_DAY = 100;
/** Rows older than this are deleted. */
export const RETENTION_DAYS = 90;
/** The newest feedback that `GET /api/feedback` lists. */
export const LIST_LIMIT = 100;
export const ACTION_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** The path of the screen without a query or fragment (they can hold personal text) and with numbers as `:id`. */
export function normalizePath(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return undefined;
  const path = (raw.split(/[?#]/)[0] ?? '').replace(/\/\d+(?=\/|$)/g, '/:id');
  return path.length > 0 && path.length <= MAX_PATH ? path : undefined;
}

/** `{ category, message, path }` with a trimmed message of 1 to 2000 characters, or `undefined`. Other fields are dropped. */
export function parseFeedback(body: unknown): FeedbackInput | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const { category, message, path } = body as Record<string, unknown>;
  const clean = normalizePath(path);
  if (!CATEGORIES.includes(category as FeedbackCategory) || typeof message !== 'string' || !clean) return undefined;
  const text = message.trim();
  if (text.length < 1 || text.length > MAX_MESSAGE) return undefined;
  return { category: category as FeedbackCategory, message: text, path: clean };
}

/** The action name of `{ action }`, or `undefined`: lower-case letters, digits and hyphens, at most 40. */
export function parseAction(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const { action } = body as Record<string, unknown>;
  return typeof action === 'string' && ACTION_PATTERN.test(action) ? action : undefined;
}

/** Stores one message and returns its id. */
export async function saveFeedback(db: FeedbackDb, input: FeedbackInput): Promise<number> {
  const { rows } = await db.query('INSERT INTO feedback (category, message, path) VALUES ($1, $2, $3) RETURNING id', [input.category, input.message, input.path]);
  return Number(rows[0]?.['id']);
}

/** Counts one use of an action for today (Asia/Seoul). A new action name past the daily limit is not stored. */
export async function countAction(db: FeedbackDb, action: string): Promise<void> {
  await db.query(
    `WITH today AS (SELECT (now() AT TIME ZONE 'Asia/Seoul')::date AS day)
     INSERT INTO usage_counts (day, action, count)
     SELECT day, $1, 1 FROM today
     WHERE EXISTS (SELECT 1 FROM usage_counts u WHERE u.day = today.day AND u.action = $1)
        OR (SELECT count(*) FROM usage_counts u WHERE u.day = today.day) < ${MAX_ACTIONS_PER_DAY}
     ON CONFLICT (day, action) DO UPDATE SET count = usage_counts.count + 1`,
    [action],
  );
}

/** The signed-in user's id (`req.user.id`), or undefined. */
function userIdOf(req: Request): string | undefined {
  const user: unknown = (req as { user?: unknown }).user;
  return typeof user === 'object' && user !== null && 'id' in user && typeof user.id === 'string' && user.id !== '' ? user.id : undefined;
}

/** True when the request has no `req.user` (an owner-only app before multi-user sign-in) or the user is the owner. */
export function isOwnerRequest(req: Request): boolean {
  const user: unknown = (req as { user?: unknown }).user;
  if (user === undefined) return true;
  return typeof user === 'object' && user !== null && 'role' in user && user.role === 'owner';
}

/** Marks the user as active today (Asia/Seoul). Keeps only today's secret, then stores `hmac(secret, userId)`; the user id itself is never stored. */
export async function markActiveUser(db: FeedbackDb, userId: string): Promise<void> {
  await db.query(
    `INSERT INTO usage_day_secret (day, secret) VALUES ((now() AT TIME ZONE 'Asia/Seoul')::date, $1) ON CONFLICT (day) DO NOTHING`,
    [randomBytes(32).toString('hex')],
  );
  await db.query(`DELETE FROM usage_day_secret WHERE day < (now() AT TIME ZONE 'Asia/Seoul')::date`);
  const { rows } = await db.query(`SELECT day::text AS day, secret FROM usage_day_secret WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date`);
  const row = rows[0];
  if (!row) return;
  const hash = createHmac('sha256', String(row['secret'])).update(userId).digest('hex').slice(0, 32);
  await db.query('INSERT INTO usage_users (day, user_hash) VALUES ($1::date, $2) ON CONFLICT DO NOTHING', [String(row['day']), hash]);
}

/** Deletes rows past the retention. `activeUsers` also prunes the active-user rows. */
export async function pruneFeedback(db: FeedbackDb, activeUsers = false): Promise<void> {
  await db.query(`DELETE FROM feedback WHERE created_at < now() - make_interval(days => ${RETENTION_DAYS})`);
  await db.query(`DELETE FROM usage_counts WHERE day < (now() AT TIME ZONE 'Asia/Seoul')::date - ${RETENTION_DAYS}`);
  if (activeUsers) await db.query(`DELETE FROM usage_users WHERE day < (now() AT TIME ZONE 'Asia/Seoul')::date - ${RETENTION_DAYS}`);
}

/**
 * Registers `POST /api/feedback` (201 `{ id }`), `GET /api/feedback` (the newest 100, for the owner's list) and `POST /api/usage` (204).
 * Put them under the guarded `/api` router. `GET /api/feedback` answers 403 to a signed-in user whose role is not `owner`.
 * With `activeUsers: true` (after `ACTIVE_USERS_SQL` ran) `POST /api/usage` also marks the signed-in user as active today.
 */
export function registerFeedbackRoutes(app: Express, deps: { db: FeedbackDb; now?: () => number; activeUsers?: boolean }): void {
  const now = deps.now ?? Date.now;
  let feedbackWindow = 0;
  let feedbackCount = 0;
  let usageWindow = 0;
  let usageCount = 0;
  let lastPrune = 0;
  const tooLarge = (req: Request, res: Response) => {
    if (Number(req.headers['content-length'] ?? 0) <= MAX_BODY_BYTES) return false;
    res.status(413).json({ error: 'The request is too large.' });
    return true;
  };
  const prune = async (t: number) => {
    if (t - lastPrune < 3_600_000) return;
    lastPrune = t;
    await pruneFeedback(deps.db, deps.activeUsers === true);
  };

  app.post('/api/feedback', async (req: Request, res: Response) => {
    if (tooLarge(req, res)) return;
    const input = parseFeedback(req.body);
    if (!input) {
      res.status(400).json({ error: 'Send { category: bug, idea or other, message: 1 to 2000 characters, path }.' });
      return;
    }
    const t = now();
    if (t - feedbackWindow >= 3_600_000) {
      feedbackWindow = t;
      feedbackCount = 0;
    }
    feedbackCount += 1;
    if (feedbackCount > MAX_FEEDBACK_PER_HOUR) {
      res.status(429).json({ error: 'Too much feedback for now. Try again later.' });
      return;
    }
    try {
      const id = await saveFeedback(deps.db, input);
      await prune(t).catch(() => undefined);
      res.status(201).json({ id });
    } catch (error) {
      console.error(JSON.stringify({ level: 'error', event: 'feedback_save_failed', message: error instanceof Error ? error.message : 'unknown' }));
      res.status(500).json({ error: 'The feedback could not be saved.' });
    }
  });

  app.get('/api/feedback', async (req: Request, res: Response) => {
    if (!isOwnerRequest(req)) {
      res.status(403).json({ error: 'Only the owner can read feedback.' });
      return;
    }
    try {
      const { rows } = await deps.db.query(
        `SELECT id, category, message, path, created_at FROM feedback ORDER BY created_at DESC, id DESC LIMIT ${LIST_LIMIT}`,
      );
      res.json({
        feedback: rows.map((row) => ({ id: Number(row['id']), category: row['category'], message: row['message'], path: row['path'], createdAt: row['created_at'] })),
      });
    } catch (error) {
      console.error(JSON.stringify({ level: 'error', event: 'feedback_list_failed', message: error instanceof Error ? error.message : 'unknown' }));
      res.status(500).json({ error: 'The feedback could not be loaded.' });
    }
  });

  app.post('/api/usage', async (req: Request, res: Response) => {
    if (tooLarge(req, res)) return;
    const action = parseAction(req.body);
    if (!action) {
      res.status(400).json({ error: 'Send { action } with lower-case letters, digits and hyphens, at most 40.' });
      return;
    }
    const t = now();
    if (t - usageWindow >= 60_000) {
      usageWindow = t;
      usageCount = 0;
    }
    usageCount += 1;
    if (usageCount > MAX_USAGE_PER_MINUTE) {
      res.status(204).end();
      return;
    }
    try {
      await countAction(deps.db, action);
      const userId = deps.activeUsers === true ? userIdOf(req) : undefined;
      if (userId) await markActiveUser(deps.db, userId);
      await prune(t).catch(() => undefined);
    } catch (error) {
      // A lost count is not worth an error screen; the message is logged, the body never is.
      console.error(JSON.stringify({ level: 'error', event: 'usage_count_failed', message: error instanceof Error ? error.message : 'unknown' }));
    }
    res.status(204).end();
  });
}
