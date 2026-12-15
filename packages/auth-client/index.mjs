// Shared sign-in client for sirloinbh apps (ADR-0015). It imports nothing: the backend passes
// fetch (Node's global by default) and the frontend passes React's hooks, like @sirloinbh/eslint-config.

/** Cookies the auth service sets on the parent domain (Better Auth, cookie prefix "sirloinbh"). */
export const SESSION_COOKIES = ['sirloinbh.session_token', 'sirloinbh.session_data'];

/** Keeps only the shared session cookies from a Cookie header ("__Secure-" names included). */
export function sessionCookies(header) {
  return (header ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => SESSION_COOKIES.includes(part.slice(0, part.indexOf('=')).replace(/^__Secure-/, '')))
    .join('; ');
}

// A loop instead of /\/+$/, which CodeQL flags as slow on long runs of "/".
function trimSlashes(url) {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end);
}

// Same pattern as requestLog in the managed standard/http.ts: a request ID that does not match is never forwarded.
const REQUEST_ID_PATTERN = /^[\w.-]{1,128}$/;

const tokenOf = (cookies) => /(?:^|; )(?:__Secure-)?sirloinbh\.session_token=([^;]+)/.exec(cookies)?.[1] ?? null;

/**
 * Counts requests per user in fixed windows. `hit(id)` returns null while the user is within the limit, or the seconds to wait
 * once over it; `onLimit` is told once per window when a user first crosses it (for an alert). The map is pruned so it cannot grow without bound.
 */
function createUserLimiter({ max, windowMs }, now, onLimit) {
  const windows = new Map();
  return {
    hit(id) {
      const at = now();
      let w = windows.get(id);
      if (!w || at - w.start >= windowMs) {
        if (windows.size >= 10_000) for (const [key, v] of windows) if (at - v.start >= windowMs) windows.delete(key);
        w = { start: at, count: 0, told: false };
        windows.set(id, w);
      }
      w.count += 1;
      if (w.count <= max) return null;
      if (!w.told) {
        w.told = true;
        try {
          onLimit?.({ userId: id, count: w.count, windowMs });
        } catch {
          // A failing alert hook never breaks the request.
        }
      }
      return Math.max(1, Math.ceil((w.start + windowMs - at) / 1000));
    },
  };
}

/** Why shared-auth answered 403: the app is owner-only, or the consent gate is closed (#1592, #1593). */
const REFUSALS = ['owner_only', 'consent_required', 'sensitive_consent_required'];
async function refusalOf(response) {
  try {
    const { error } = await response.json();
    return REFUSALS.includes(error) ? error : 'owner_only';
  } catch {
    return 'owner_only';
  }
}

/**
 * Express middleware: checks the shared session with the auth service and sets req.user.
 * No session → 401. Auth service unreachable or failing → 503 (never lets the request through).
 * With `app` (the app's registry name) the auth service can refuse the user: 403 {"error":"owner_only"} for a non-owner of an
 * owner-only app (#1592), 403 "consent_required" until the user accepted the current terms and 403 "sensitive_consent_required" for an
 * app with health data without the separate consent (#1593).
 * With `userLimit` ({ max, windowMs }) one user may make `max` requests per window; more get 429 {"error":"rate_limited"} with Retry-After,
 * and `onLimit({ userId, count, windowMs })` is called once per window (#1326).
 * Only successful checks are cached, for cacheMs. The request's ID (res.locals.requestId from requestLog) goes to the
 * auth service as X-Request-Id, so a failed check can be matched to its log (#1082).
 */
export function createAuthMiddleware({ authUrl, fetch = globalThis.fetch, cacheMs = 30_000, timeoutMs = 3_000, publicPaths = ['/api/health'], maxCached = 100, now = Date.now, app, userLimit, onLimit } = {}) {
  if (!authUrl) throw new Error('createAuthMiddleware: authUrl is required (the auth service on the shared-auth network)');
  const sessionUrl = `${trimSlashes(authUrl)}/api/auth/get-session`;
  const cache = new Map();
  const limiter = userLimit ? createUserLimiter(userLimit, now, onLimit) : null;

  // The request passes the session check: count it against the user (#1326). Over the limit: 429 with Retry-After.
  const admit = (req, res, next, user) => {
    req.user = user;
    const wait = limiter?.hit(user.id);
    if (wait === undefined || wait === null) return next();
    res.set?.('Retry-After', String(wait));
    res.setHeader?.('Retry-After', String(wait));
    return res.status(429).json({ error: 'rate_limited' });
  };

  return async function auth(req, res, next) {
    const path = (req.originalUrl ?? req.url ?? '').split('?')[0];
    if (publicPaths.some((p) => path === p || path.startsWith(`${p}/`))) return next();

    const cookies = sessionCookies(req.headers?.cookie);
    const token = tokenOf(cookies);
    if (!token) return res.status(401).json({ error: 'unauthorized' });

    const hit = cache.get(token);
    if (hit && hit.until > now()) return admit(req, res, next, hit.user);
    cache.delete(token);

    let body;
    try {
      const requestId = res.locals?.requestId;
      const headers = { cookie: cookies, ...(typeof requestId === 'string' && REQUEST_ID_PATTERN.test(requestId) ? { 'x-request-id': requestId } : {}), ...(app ? { 'x-sirloinbh-app': app } : {}) };
      const response = await fetch(sessionUrl, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (response.status === 403) return res.status(403).json({ error: await refusalOf(response) });
      if (!response.ok) return res.status(503).json({ error: 'auth_unavailable' });
      body = await response.json();
    } catch {
      return res.status(503).json({ error: 'auth_unavailable' });
    }
    if (!body?.user?.id) return res.status(401).json({ error: 'unauthorized' });

    // role, plan and consentVersion come from shared-auth (ADR-0033). A missing value is the least privilege: a user, on the free plan, with no consent on record.
    const user = {
      id: body.user.id,
      email: body.user.email ?? null,
      name: body.user.name ?? null,
      image: body.user.image ?? null,
      role: body.user.role === 'owner' ? 'owner' : 'user',
      plan: typeof body.user.plan === 'string' && body.user.plan ? body.user.plan : 'free',
      // Profile (#1599): the defaults are the ones shared-auth uses, so an older auth service keeps the Seoul and Korean assumption.
      timeZone: typeof body.user.timeZone === 'string' && body.user.timeZone ? body.user.timeZone : 'Asia/Seoul',
      locale: typeof body.user.locale === 'string' && body.user.locale ? body.user.locale : 'ko',
      consentVersion: typeof body.user.consentVersion === 'string' && body.user.consentVersion ? body.user.consentVersion : null,
    };
    if (cache.size >= maxCached) cache.delete(cache.keys().next().value);
    cache.set(token, { user, until: now() + cacheMs });
    return admit(req, res, next, user);
  };
}

/**
 * Express middleware that lets only the given roles through, mounted after createAuthMiddleware:
 * `app.use('/api/admin', requireRole('owner'))`. No req.user → 401; another role → 403 {"error":"forbidden"}.
 */
export function requireRole(...roles) {
  if (!roles.length) throw new Error('requireRole: give at least one role');
  return function role(req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'unauthorized' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'forbidden' });
    return next();
  };
}

/** Express handler for GET /api/me, mounted after the middleware. The frontend hook reads it. */
export function meHandler(req, res) {
  res.json({ user: req.user });
}

/** Asks the app's own API who is signed in: signed-in, signed-out (401), or error. */
export async function fetchUser({ meUrl = '/api/me', fetch = globalThis.fetch } = {}) {
  try {
    const response = await fetch(meUrl, { credentials: 'same-origin', headers: { accept: 'application/json' } });
    if (response.status === 401) return { status: 'signed-out', user: null };
    if (response.status === 403) {
      const { error } = await response.json().catch(() => ({}));
      if (error === 'consent_required' || error === 'sensitive_consent_required') return { status: 'consent-required', user: null };
      if (error === 'owner_only') return { status: 'owner-only', user: null };
    }
    if (!response.ok) return { status: 'error', user: null };
    const { user } = await response.json();
    return user ? { status: 'signed-in', user } : { status: 'signed-out', user: null };
  } catch {
    return { status: 'error', user: null };
  }
}

/** Sign-in page of the auth service; it sends the browser back to returnTo afterwards. */
export function signInUrl(authOrigin, returnTo) {
  return `${trimSlashes(authOrigin)}/sign-in?returnTo=${encodeURIComponent(returnTo)}`;
}

/** Consent page of the auth service (#1593); it sends the browser back to returnTo once the user has accepted. */
export function consentUrl(authOrigin, returnTo) {
  return `${trimSlashes(authOrigin)}/consent?returnTo=${encodeURIComponent(returnTo)}`;
}

/** Sign-out page of the auth service; it ends the session for every app, then returns to returnTo. */
export function signOutUrl(authOrigin, returnTo) {
  return `${trimSlashes(authOrigin)}/sign-out?returnTo=${encodeURIComponent(returnTo)}`;
}

/**
 * Builds the React hook from React's own hooks: const useUser = createUseUser({ useState, useEffect }).
 * useUser() returns { status: 'loading' | 'signed-in' | 'signed-out' | 'consent-required' | 'owner-only' | 'error', user }.
 */
export function createUseUser({ useState, useEffect }) {
  return function useUser(options = {}) {
    const [state, setState] = useState({ status: 'loading', user: null });
    const { meUrl, fetch } = options;
    useEffect(() => {
      let live = true;
      fetchUser({ meUrl, fetch }).then((next) => {
        if (live) setState(next);
      });
      return () => {
        live = false;
      };
    }, [meUrl, fetch]);
    return state;
  };
}
