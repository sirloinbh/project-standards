// Builds the template variables for one sync target.
// Templates may use: project.* and service.host (app targets only; the app's subdomain, ADR-0012) and service.bodyLimit (the /api/ request body limit, #589), versions.*, platform.*, target.repo, target.profile,
// apps.list (the switcher's app entries, #561),
// central.sha (the central commit being synced) and central.workflowSha (the last central commit that
// changed the reusable workflows; CI callers pin to it so unrelated central commits do not touch ci.yml).
// lint.boundaries is the text true or false (the app's features.boundaries, #1346) for the managed eslint.config.mjs.
// theme.color is the PWA background and bar colour: the dark background for apps with
// features.darkOnly (ADR-0011), otherwise the light one (ADR-0008). theme.offlineMeta and theme.offlineStyle
// are the offline page's colour lines: the renderer has no conditionals, so the variants live here.
import fs from 'node:fs';
import { largeBodyLocations } from './large-bodies.mjs';
import { SECRET_ACCESS_LOG, secretLogMaps } from './secret-paths.mjs';
import path from 'node:path';
import { serviceHost } from './registry.mjs';

const OFFLINE_THEME = {
  dark: {
    offlineMeta: '    <meta name="theme-color" content="#0a0a0a" />',
    offlineStyle: '      :root { color-scheme: dark; --bg: #0a0a0a; --fg: #fafafa; --muted: #a3a3a3; }',
  },
  system: {
    offlineMeta: '    <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />\n    <meta name="theme-color" content="#0a0a0a" media="(prefers-color-scheme: dark)" />',
    offlineStyle: '      :root { color-scheme: light dark; --bg: #ffffff; --fg: #0a0a0a; --muted: #737373; }\n      @media (prefers-color-scheme: dark) { :root { --bg: #0a0a0a; --fg: #fafafa; --muted: #a3a3a3; } }',
  },
};

/** The app entries for the switcher (#561) as TypeScript array lines; empty while there is no root domain. */
export function appsList(data) {
  // Display names are registry data; escape what a single-quoted string cannot hold.
  const quote = (v) => `'${String(v).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
  const entry = (name, label, href) => `  { name: ${quote(name)}, label: ${quote(label)}, href: ${quote(href)} },`;
  const apps = data.projects.projects
    .filter((p) => p.status === 'active' && serviceHost(p, data.platform))
    .map((p) => entry(p.name, p.displayName, `https://${serviceHost(p, data.platform)}/`));
  if (!apps.length) return '';
  // Tools with a web page but no app (#1214) follow the apps.
  const links = (data.projects.switcherLinks ?? []).map((l) => entry(l.name, l.label, l.href));
  return [...apps, ...links].join('\n');
}

// What the shared deploy files read as project.deploy (#696). Apps and services differ only in these values:
// unit is the systemd unit prefix (an app's DB name, a service's own name, as already installed on the server),
// units are the timers install-backup.sh installs, images are pruned after a deploy, and migrate says whether
// remote-deploy.sh runs the migrations as a step (apps) or the image starts them itself (services). pull is `on` when the
// server pulls the images CI pushed instead of building them (ADR-0023, #755); off for everyone until the quota is confirmed (#756).
/** The registry `ghcr` switches (ADR-0023); a missing field is off. */
function ghcrFlag(project, name) {
  return project.ghcr?.[name] === true;
}

// The backend Dockerfile's CMD (exec form, so SIGTERM reaches node). A service creates or updates its tables before the server starts (#758).
const APP_CMD = '["node", "dist/server.js"]';
const SERVICE_CMD = '["sh", "-c", "node dist/migrate.js && exec node dist/server.js"]';

function deployVars(project, kind) {
  if (kind === 'service') {
    return { unit: project.name, pull: ghcrFlag(project, 'pull') ? 'on' : 'off', push: String(ghcrFlag(project, 'push')), registry: 'ghcr.io/sirloinbh', registryUser: 'sirloinbh', units: 'backup restore-check report', images: `${project.name}-backend`, migrate: 'image', cmd: SERVICE_CMD };
  }
  return { unit: project.db.name, pull: ghcrFlag(project, 'pull') ? 'on' : 'off', push: String(ghcrFlag(project, 'push')), registry: 'ghcr.io/sirloinbh', registryUser: 'sirloinbh', units: 'backup restore-check health report', images: `${project.db.name}-backend ${project.db.name}-frontend`, migrate: 'step', cmd: APP_CMD };
}

/** The project a target renders as: an app from the registry, or a shared service (shared-auth, shared-ai) with the same fields the deploy files read. */
function targetProject(data, target) {
  if (target.project) {
    const app = data.projects.projects.find((p) => p.name === target.project);
    if (!app) throw new Error(`${target.repo}: project "${target.project}" is not in the registry`);
    return { ...app, features: { ...app.features, userData: app.features?.userData === true, coverageFloor: app.features?.coverageFloor ?? 0, bundleBudget: { entryKb: app.features?.bundleBudget?.entryKb ?? 0, totalKb: app.features?.bundleBudget?.totalKb ?? 0 } }, deploy: deployVars(app, 'app') };
  }
  const service = (data.projects.sharedServices ?? []).find((s) => s.repo === target.repo.split('/').pop());
  if (!service) return undefined;
  // The database of the service's CI, off by default (#1826).
  const ci = { postgresImage: service.ci?.postgres ? data.versions.images.postgres : '', migration: String(service.ci?.migration === true) };
  return { ...service, repos: { umbrella: service.repo }, features: { claude: false }, ci, deploy: deployVars(service, 'service') };
}

const MOBILE_PROJECT = "{ name: 'mobile', use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }, ignoreSnapshots: true },";

// The manifest's share_target member, or an empty string when features.shareTarget is off (#1318). A POST with files: sw.js receives it.
const SHARE_TARGET =
  ',\n  "share_target": { "action": "/share", "method": "POST", "enctype": "multipart/form-data", "params": { "title": "title", "text": "text", "url": "url", "files": [{ "name": "files", "accept": ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"] }] } }';
// The service worker part that receives the shared POST, or an empty string when the flag is off: sw.js is then unchanged.
const SHARE_TARGET_SW = fs.readFileSync(path.join(import.meta.dirname, 'share-target-sw.js'), 'utf8').replace(/\r\n/g, '\n');

/** The JSON value of `extends` in a managed tsconfig.json: a string, or an array with the strictest preset last (TypeScript 5.0+). */
export function tsconfigExtends(entry, project) {
  const base = `@sirloinbh/tsconfig/${entry}.json`;
  const flag = project?.features?.strictestTsconfig;
  // `true` is both sides; `"backend"` is the backend only, for an app whose frontend waits for the design-system kit (#1513).
  const on = flag === true || (flag === 'backend' && entry === 'node-api');
  return on ? JSON.stringify([base, '@sirloinbh/tsconfig/strictest.json']) : JSON.stringify(base);
}

/**
 * The Dependabot `ignore` entries for packages whose version the central sync owns (ADR-0037, #37): every package in
 * versions.json (the shared dependencies, the optional ones and the own @sirloinbh/* packages), and, for GitHub Actions,
 * the pinned actions plus our own reusable workflows. Each entry is a ready-made YAML line (6 spaces) for the template.
 */
export function dependabotIgnores(versions) {
  const names = new Set();
  // dependencies.<root|frontend|backend>.<dependencies|devDependencies>.<name>, and the same shape under optionalDependencies.
  for (const tree of [versions.dependencies, versions.optionalDependencies]) {
    for (const group of Object.values(tree ?? {})) for (const section of Object.values(group)) for (const dep of Object.keys(section)) names.add(dep);
  }
  for (const name of Object.keys(versions.packages ?? {})) names.add(name);
  const line = (name) => `      - dependency-name: '${name}'`;
  const actions = new Set(['sirloinbh/*']);
  for (const action of Object.values(versions.actions ?? {})) if (action.repo) actions.add(action.repo);
  return {
    npm: [...names].sort().map(line).join('\n'),
    actions: [...actions].sort().map(line).join('\n'),
  };
}

// Both are empty without service.secretPaths, so other apps' nginx.conf does not change (#1823).
function secretLogVars(patterns) {
  const maps = secretLogMaps(patterns);
  return { secretLogMaps: maps && `${maps}\n`, secretLogUse: maps && `\n  ${SECRET_ACCESS_LOG}` };
}

// The sources that service.csp adds to the app's Content Security Policy, each empty when unset (#1822).
function cspVars(csp = {}) {
  const list = (hosts) => (hosts ?? []).map((host) => ` ${host}`).join('');
  return { cspScript: csp.wasm ? " 'wasm-unsafe-eval'" : '', cspStyle: list(csp.styleHosts), cspFont: list(csp.fontHosts) };
}

// The lines of `location /api/` in templates/app/frontend/nginx.conf.tmpl without the body limit, for the paths of
// service.largeBodies. scripts/test/large-bodies.test.mjs fails when the two differ.
const apiProxyDirectives = (project) => `    limit_req zone=api burst=40 nodelay;
    limit_req_status 429;
    proxy_pass http://api:${project.ports.api};
    proxy_set_header Connection "";
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;
    proxy_set_header Host $host;
    proxy_set_header X-Request-Id $api_request_id;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`;

export function buildVars(data, target, { centralSha, workflowSha = centralSha } = {}) {
  const project = targetProject(data, target);
  return {
    project,
    versions: data.versions,
    platform: data.platform,
    service: target.project ? { host: serviceHost(project, data.platform), bodyLimit: `${project.service.apiBodyMb ?? 1}m`, largeBodies: largeBodyLocations(project.service.largeBodies, apiProxyDirectives(project)), ...secretLogVars(project.service.secretPaths), ...cspVars(project.service.csp) } : undefined,
    apps: { list: appsList(data) },
    // `true` or `false` as text for templates/app/eslint.config.mjs.tmpl (#1346): the app's features.boundaries, off when unset.
    // The phone-width Playwright project as text, or an empty string when features.mobileE2e is off (#1424).
    e2e: { mobileProject: project?.features?.mobileE2e === true ? MOBILE_PROJECT : '' },
    sw: { shareTarget: project?.features?.shareTarget === true ? SHARE_TARGET_SW : '' },
    // The language of the screen text, as in the app's index.html (#1804).
    manifest: { lang: project?.features?.koreanUi === true ? 'ko' : 'en', shareTarget: project?.features?.shareTarget === true ? SHARE_TARGET : '' },
    lint: { boundaries: project?.features?.boundaries === true ? 'true' : 'false' },
    // The `extends` value of the managed tsconfig.json files (#1506): the entry preset alone, or the entry preset and the strictest
    // preset when features.strictestTsconfig is on.
    tsconfig: { backendExtends: tsconfigExtends('node-api', project), frontendExtends: tsconfigExtends('react-app', project) },
    target: { repo: target.repo, profile: target.profile },
    dependabot: { ignoreNpm: dependabotIgnores(data.versions).npm, ignoreActions: dependabotIgnores(data.versions).actions },
    central: centralSha ? { sha: centralSha, workflowSha } : undefined,
    theme: { color: project?.features?.darkOnly ? '#0a0a0a' : '#ffffff', ...OFFLINE_THEME[project?.features?.darkOnly ? 'dark' : 'system'] },
  };
}
