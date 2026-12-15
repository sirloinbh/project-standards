// Shared security events for the apps (#1606): the 401, 403 and 429 answers of the API are counted in memory and sent to
// shared-security once a minute as one event per kind, never one per request. The contract is docs/sending-events.md in
// sirloinbh/shared-security; the standard is docs/security-events.md in project-standards. This file imports only types and
// uses the global fetch, so the central repository tests it with a fake.
//
//   const securityEvents = createSecurityEvents();   // once, near the top of app.ts
//   app.use(requestLog);
//   app.use(securityEvents.middleware);                                     // before the routes, after requestLog
//   securityEvents.start();                                                 // once in server.ts; stop() on shutdown
//
// Without SECURITY_EVENTS_URL and SECURITY_EVENTS_TOKEN (the intake token of this app) it does nothing, so an app can
// adopt it before shared-security is deployed. A failed send is one log line and the batch is dropped: it never breaks a request.
import type { NextFunction, Request, Response } from 'express';

export type SecurityEventsOptions = {
  /** Intake URL, default `process.env.SECURITY_EVENTS_URL` (for example `http://shared-security-api:3118/events`). */
  url?: string;
  /** This app's intake token, default `process.env.SECURITY_EVENTS_TOKEN`. */
  token?: string;
  /** Length of one aggregation window. Default 60 seconds. */
  windowMs?: number;
  /** Time limit for one send. Default 2 seconds. */
  timeoutMs?: number;
  /** Replaces the global fetch (tests). */
  fetch?: (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number }>;
  /** Where the one-line failure message goes. Default `console.error`. */
  log?: (line: string) => void;
  now?: () => number;
};

/** The answers that count and the event type each one becomes. */
export const STATUS_TYPES: Readonly<Record<number, string>> = { 401: 'app.unauthorized', 403: 'app.forbidden', 429: 'app.rate_limited' };

type Bucket = { count: number; paths: Map<string, number>; ips: Set<string> };

const TOP_PATHS = 5;
const MAX_TRACKED_PATHS = 200;
const MAX_TRACKED_IPS = 1000;

/** The first two path segments with no query string, so /api/entries/12 and /api/entries/13 are one path. */
export function groupPath(url: string): string {
  const path = url.split('?')[0] ?? '';
  return `/${path.split('/').filter(Boolean).slice(0, 2).join('/')}`.slice(0, 100);
}

export type SecurityEvents = {
  middleware: (req: Request, res: Response, next: NextFunction) => void;
  /** Sends what has been counted so far; resolves when the sends are over. Called by the timer. */
  flush: () => Promise<void>;
  start: () => void;
  stop: () => Promise<void>;
};

export function createSecurityEvents(options: SecurityEventsOptions = {}): SecurityEvents {
  const url = options.url ?? process.env['SECURITY_EVENTS_URL'];
  const token = options.token ?? process.env['SECURITY_EVENTS_TOKEN'];
  const windowMs = options.windowMs ?? 60_000;
  const timeoutMs = options.timeoutMs ?? 2000;
  const send = options.fetch ?? ((u, init) => fetch(u, init));
  const log = options.log ?? ((line: string) => console.error(line));
  const enabled = Boolean(url && token);
  let buckets = new Map<string, Bucket>();
  let timer: ReturnType<typeof setInterval> | undefined;

  const middleware = (req: Request, res: Response, next: NextFunction): void => {
    if (enabled) {
      res.on('finish', () => {
        const type = STATUS_TYPES[res.statusCode];
        if (!type) return;
        const bucket = buckets.get(type) ?? { count: 0, paths: new Map<string, number>(), ips: new Set<string>() };
        bucket.count += 1;
        const path = groupPath(req.originalUrl || req.url);
        if (bucket.paths.has(path) || bucket.paths.size < MAX_TRACKED_PATHS) bucket.paths.set(path, (bucket.paths.get(path) ?? 0) + 1);
        if (req.ip && bucket.ips.size < MAX_TRACKED_IPS) bucket.ips.add(req.ip);
        buckets.set(type, bucket);
      });
    }
    next();
  };

  const flush = async (): Promise<void> => {
    if (!enabled || !url || !token || buckets.size === 0) return;
    const batch = buckets;
    buckets = new Map();
    const window = `${Math.round(windowMs / 1000)}s`;
    for (const [type, bucket] of batch) {
      const topPaths = Object.fromEntries([...bucket.paths.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, TOP_PATHS));
      const body = JSON.stringify({ type, occurredAt: new Date((options.now ?? Date.now)()).toISOString(), details: { count: bucket.count, window, distinctIps: bucket.ips.size, topPaths } });
      try {
        const res = await send(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body, signal: AbortSignal.timeout(timeoutMs) });
        if (!res.ok) log(`security events: ${type} not stored (status ${res.status})`);
      } catch (err) {
        log(`security events: ${type} not sent (${err instanceof Error ? err.name : 'error'})`);
      }
    }
  };

  return {
    middleware,
    flush,
    start() {
      if (!enabled || timer) return;
      timer = setInterval(() => void flush(), windowMs);
      timer.unref();
    },
    async stop() {
      if (timer) clearInterval(timer);
      timer = undefined;
      await flush();
    },
  };
}
