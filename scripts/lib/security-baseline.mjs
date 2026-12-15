// The security baseline of one app repo for the compliance report (#1613, ADR-0033): sign-in before every /api route,
// the managed CSP, row-level security on every table with a user_id, and the cross-user data test (docs/user-data.md).
// It reads text only (the same `read(path)` and path list the rest of the report uses), so it needs no network.

const SQL_PATH = /^database\/migrations\/[^/]+\.sql$/;
const APP_PATH = 'backend/src/app.ts';
const NGINX_PATH = 'frontend/nginx.conf';
/** Test files that can hold the cross-user test (docs/user-data.md names the helper `crossUserProblems`). */
const CROSS_USER_TEST_PATH = /^(backend|test|tests)\/.*(user[-_.]?(data|isolation|scope)|cross[-_.]?user)[^/]*\.test\.[cm]?[jt]s$/i;

/** The files the baseline reads, from a list of repo paths. The remote report fetches these before judging. */
export function securityFiles(paths) {
  return [APP_PATH, NGINX_PATH, ...paths.filter((p) => SQL_PATH.test(p) || CROSS_USER_TEST_PATH.test(p))];
}

const stripSqlComments = (sql) => sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const ident = String.raw`(?:public\.)?"?([a-z_][a-z0-9_]*)"?`;

/**
 * Tables with a user_id column and the tables with row-level security enabled, from the migration files in order.
 * Returns { userTables: string[], protectedTables: string[], rlsStatements: number }.
 */
export function rlsStatus(migrations) {
  const created = new Map(); // table -> has user_id
  const enabled = new Set();
  let statements = 0;
  for (const raw of migrations) {
    const sql = stripSqlComments(raw);
    for (const m of sql.matchAll(new RegExp(String.raw`create\s+table\s+(?:if\s+not\s+exists\s+)?${ident}\s*\(([\s\S]*?)\)\s*;`, 'gi'))) {
      created.set(m[1].toLowerCase(), created.get(m[1].toLowerCase()) || /\buser_id\b/i.test(m[2]));
    }
    for (const m of sql.matchAll(new RegExp(String.raw`alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${ident}\s+add\s+column\s+(?:if\s+not\s+exists\s+)?"?user_id"?\b`, 'gi'))) {
      created.set(m[1].toLowerCase(), true);
    }
    for (const m of sql.matchAll(new RegExp(String.raw`alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${ident}\s+enable\s+row\s+level\s+security`, 'gi'))) {
      enabled.add(m[1].toLowerCase());
      statements += 1;
    }
    for (const m of sql.matchAll(new RegExp(String.raw`drop\s+table\s+(?:if\s+exists\s+)?${ident}`, 'gi'))) {
      created.delete(m[1].toLowerCase());
      enabled.delete(m[1].toLowerCase());
    }
  }
  const userTables = [...created].filter(([, has]) => has).map(([t]) => t);
  return { userTables, protectedTables: userTables.filter((t) => enabled.has(t)), rlsStatements: statements };
}

/** True when the app mounts the sign-in guard on /api before any other /api route (health is exempt inside the guard). */
export function signInBeforeRoutes(appText) {
  if (!appText) return null;
  const guard = /app\.use\(\s*['"]\/api['"]\s*,\s*(?:options\.)?auth\b/.exec(appText);
  if (!guard) return false;
  const route = /app\.(?:get|post|put|patch|delete|all)\(\s*['"]\/api\//.exec(appText);
  return !route || route.index > guard.index;
}

/**
 * The baseline of an app repo: { signIn, csp, rls, crossUser }. Each value is true, false, or null when the file it
 * needs is not readable (not scanned). `rls` is { userTables, protectedTables, rlsStatements } or null.
 * `paths` is the list of repo file paths (null when it is not known: then RLS and the cross-user test stay null).
 */
export function securityBaseline({ read, paths }) {
  const nginx = read(NGINX_PATH);
  const migrations = paths ? paths.filter((p) => SQL_PATH.test(p)).sort().map((p) => read(p)).filter((t) => t !== null) : null;
  const tests = paths ? paths.filter((p) => CROSS_USER_TEST_PATH.test(p)).map((p) => read(p)).filter((t) => t !== null) : null;
  return {
    signIn: signInBeforeRoutes(read(APP_PATH)),
    csp: nginx === null ? null : /add_header\s+Content-Security-Policy\b/i.test(nginx),
    rls: migrations ? rlsStatus(migrations) : null,
    crossUser: tests ? tests.some((t) => t.includes('crossUserProblems')) : null,
  };
}

const mark = (ok) => (ok === null ? '—' : ok ? '✓' : '✗');

/** The report cells of a baseline, in table order: sign-in guard, CSP, RLS, cross-user test. */
export function securityCells(b) {
  if (!b) return ['—', '—', '—', '—'];
  let rls = '—';
  if (b.rls) {
    const { userTables, protectedTables, rlsStatements } = b.rls;
    if (rlsStatements === 0) rls = '✗ none';
    else if (protectedTables.length < userTables.length) rls = `✗ ${protectedTables.length}/${userTables.length} user tables`;
    else rls = '✓';
  }
  return [mark(b.signIn), mark(b.csp), rls, mark(b.crossUser)];
}
