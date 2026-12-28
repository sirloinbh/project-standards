// The security baseline of one app repo for the compliance report (#1613, ADR-0033): sign-in before every /api route,
// the managed CSP, row-level security on every table with a user_id, and the cross-user data test (docs/user-data.md).
// It reads text only (the same `read(path)` and path list the rest of the report uses), so it needs no network.

const SQL_PATH = /^database\/migrations\/[^/]+\.sql$/;
const APP_PATH = 'backend/src/app.ts';
const NGINX_PATH = 'frontend/nginx.conf';
const COMPOSE_PATH = 'compose.yaml';
/** Test files that can hold the cross-user test (see `isCrossUserTest`). */
const CROSS_USER_TEST_PATH = /^(backend|test|tests)\/.*(user[-_.]?(data|isolation|scope)|cross[-_.]?user)[^/]*\.test\.[cm]?[jt]s$/i;

/**
 * A cross-user test: the shared helper `crossUserProblems` (docs/user-data.md), or the apps' own form, two users against
 * a database role that row-level security applies to.
 */
const isCrossUserTest = (text) => /\bcrossUserProblems\b/.test(text) || (/\bNOBYPASSRLS\b/.test(text) && /\buser-?a\b/i.test(text) && /\buser-?b\b/i.test(text));

/** The files the baseline reads, from a list of repo paths. The remote report fetches these before judging. */
export function securityFiles(paths) {
  return [APP_PATH, NGINX_PATH, COMPOSE_PATH, ...paths.filter((p) => SQL_PATH.test(p) || CROSS_USER_TEST_PATH.test(p))];
}

const stripSqlComments = (sql) => sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const ident = String.raw`(?:public\.)?"?([a-z_][a-z0-9_]*)"?`;

/**
 * Writes out the loops the apps use in their migrations, so the table checks see one statement per table:
 * `FOREACH tbl IN ARRAY ARRAY['a', 'b'] LOOP ... EXECUTE format('ALTER TABLE %I ...', tbl) ... END LOOP`
 * becomes `ALTER TABLE a ...; ALTER TABLE b ...;`. A list that is not written as literals is left alone.
 */
function expandTableLoops(sql) {
  return sql.replace(/foreach\s+\w+\s+in\s+array\s+array\s*\[([^\]]*)\]\s*loop\b([\s\S]*?)\bend\s+loop\b/gi, (whole, list, body) => {
    const tables = [...list.matchAll(/'([a-z_][a-z0-9_]*)'/gi)].map((m) => m[1]);
    const statements = [...body.matchAll(/format\(\s*'(\s*alter\s+table\s+%I\s(?:[^']|'')*)'/gi)].map((m) => m[1]);
    return `${whole}\n${tables.flatMap((table) => statements.map((s) => `${s.replace('%I', table)};`)).join('\n')}\n`;
  });
}

/**
 * Tables with a user_id column and the tables with row-level security enabled, from the migration files in order.
 * Returns { userTables: string[], protectedTables: string[], rlsStatements: number }.
 */
export function rlsStatus(migrations) {
  const created = new Map(); // table -> has user_id
  const enabled = new Set();
  let statements = 0;
  for (const raw of migrations) {
    const sql = expandTableLoops(stripSqlComments(raw));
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

/** True when the app mounts the sign-in guard on /api before any other /api route or router (/api/health is public). */
export function signInBeforeRoutes(appText) {
  if (!appText) return null;
  const guard = /app\.use\(\s*['"]\/api['"]\s*,\s*(?:options\.)?auth\b/.exec(appText);
  if (!guard) return false;
  // The health check is public on purpose. `app.use` counts when it mounts a router; middleware (a body parser) does not.
  const route = /app\.(?:(?:get|post|put|patch|delete|all)\(\s*['"]\/api\/(?!health['"/])|use\(\s*['"]\/api\/(?!health['"/])[^'"]*['"]\s*,[^;]*?[Rr]outer\b)/.exec(appText);
  return !route || route.index > guard.index;
}

/**
 * The hardening gaps of the containers in a compose file (threat H1, shared-security#32): every service needs
 * `security_opt: [no-new-privileges:true]` and `cap_drop: [ALL]`, and every service except the Postgres one needs
 * `read_only: true` (a read-only database is a later step). Returns { services, gaps: ['api: read_only', ...] }, or null
 * when there is no text. Plain text matching on the service blocks, so the report needs no YAML parser.
 */
export function composeHardening(text) {
  if (text === null || text === undefined) return null;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => /^services:\s*$/.test(l));
  if (start < 0) return { services: 0, gaps: [] };
  const blocks = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line) && !line.startsWith('#')) break;
    const name = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (name) blocks.push({ name: name[1], text: '' });
    else if (blocks.length) blocks.at(-1).text += `${line}\n`;
  }
  const gaps = [];
  for (const { name, text: body } of blocks) {
    const postgres = /^\s+image:\s*['"]?postgres[:@\s'"]/m.test(body) || /^\s+image:\s*\S*postgres/m.test(body);
    if (!/no-new-privileges(:true)?\b/.test(body) || /no-new-privileges:false/.test(body)) gaps.push(`${name}: no-new-privileges`);
    if (!/^\s+cap_drop:\s*\[?\s*-?\s*['"]?ALL\b/mi.test(body) && !/^\s+cap_drop:\s*\n\s+-\s*['"]?ALL\b/mi.test(body)) gaps.push(`${name}: cap_drop ALL`);
    if (!postgres && !/^\s+read_only:\s*true\b/m.test(body)) gaps.push(`${name}: read_only`);
  }
  return { services: blocks.length, gaps };
}

/**
 * The baseline of an app repo: { signIn, csp, rls, crossUser }. Each value is true, false, or null when the file it
 * needs is not readable (not scanned). `rls` is { userTables, protectedTables, rlsStatements, excepted } or null.
 * `exceptions` is the app's `rlsExceptions` in registry/projects.json: tables that stay without a policy on purpose.
 * `paths` is the list of repo file paths (null when it is not known: then RLS and the cross-user test stay null).
 */
export function securityBaseline({ read, paths, exceptions = [] }) {
  const nginx = read(NGINX_PATH);
  const migrations = paths ? paths.filter((p) => SQL_PATH.test(p)).sort().map((p) => read(p)).filter((t) => t !== null) : null;
  const tests = paths ? paths.filter((p) => CROSS_USER_TEST_PATH.test(p)).map((p) => read(p)).filter((t) => t !== null) : null;
  const status = migrations ? rlsStatus(migrations) : null;
  const named = new Set(exceptions.map((e) => e.table));
  return {
    signIn: signInBeforeRoutes(read(APP_PATH)),
    csp: nginx === null ? null : /add_header\s+Content-Security-Policy\b/i.test(nginx),
    rls: status && { ...status, excepted: status.userTables.filter((t) => named.has(t) && !status.protectedTables.includes(t)) },
    crossUser: tests ? tests.some(isCrossUserTest) : null,
    containers: composeHardening(read(COMPOSE_PATH)),
  };
}

const mark = (ok) => (ok === null ? '—' : ok ? '✓' : '✗');

/** The report cells of a baseline, in table order: sign-in guard, CSP, RLS, cross-user test, container hardening. */
export function securityCells(b) {
  if (!b) return ['—', '—', '—', '—', '—'];
  let rls = '—';
  if (b.rls) {
    const { userTables, protectedTables, rlsStatements, excepted = [] } = b.rls;
    const needed = userTables.length - excepted.length;
    if (rlsStatements === 0) rls = '✗ none';
    else if (protectedTables.length < needed) rls = `✗ ${protectedTables.length}/${needed} user tables`;
    else rls = excepted.length ? `✓ (${excepted.length} excepted)` : '✓';
  }
  const c = b.containers;
  const containers = !c ? '—' : c.services === 0 ? '—' : c.gaps.length ? `✗ ${c.gaps.length} gaps: ${c.gaps.slice(0, 3).join(', ')}${c.gaps.length > 3 ? ', …' : ''}` : '✓';
  return [mark(b.signIn), mark(b.csp), rls, mark(b.crossUser), containers];
}
