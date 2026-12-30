// Loads the source-of-truth JSON files and checks them against their schemas and
// against each other (duplicates, port formula, reserved ports, sync targets).
import fs from 'node:fs';
import path from 'node:path';
import { resolveDesignSystem } from './design-system.mjs';
import { validate } from './schema.mjs';
import { requiredChecksOf } from './sync-waves.mjs';

export const FILES = {
  projects: ['registry/projects.json', 'registry/projects.schema.json'],
  platform: ['registry/platform.json', 'registry/platform.schema.json'],
  versions: ['versions.json', 'versions.schema.json'],
  sync: ['sync.config.json', 'sync.config.schema.json'],
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Reads every data file and its schema: { data: { projects, ... }, schemas: { projects, ... } }. */
export function loadAll(root) {
  const data = {};
  const schemas = {};
  for (const [key, [dataFile, schemaFile]] of Object.entries(FILES)) {
    data[key] = readJson(path.join(root, dataFile));
    schemas[key] = readJson(path.join(root, schemaFile));
  }
  // The pinned design-system release that carries the UI kit (#1170). It is fetched on first use only, so commands that
  // never render the kit (registry-check, gen-docs) need no network. Enumerable, so a copy of the data (spread, structuredClone) keeps the release.
  let release;
  Object.defineProperty(data, 'designSystemRelease', {
    configurable: true,
    enumerable: true,
    get: () => (release === undefined ? (release = resolveDesignSystem({ pin: data.versions['design-system'], cacheDir: path.join(root, '.local/design-system') })) : release),
    set: (value) => { release = value; },
  });
  return { data, schemas };
}

export const PORT_KINDS = ['web', 'api', 'e2eApi', 'vite', 'e2eWeb', 'db'];

// Subdomains kept for the shared domain itself, mail, DNS, and later shared services.
export const RESERVED_SUBDOMAINS = ['www', 'api', 'app', 'admin', 'mail', 'smtp', 'imap', 'pop', 'ftp', 'ns', 'ns1', 'ns2', 'status', 'static', 'cdn', 'auth', 'login'];

/** The app's address (`<subdomain>.<service.domain or rootDomain>`), or null while no domain exists (ADR-0012). */
export function serviceHost(project, platform) {
  const parent = project.service.domain ?? platform.rootDomain;
  return parent ? `${project.service.subdomain}.${parent}` : null;
}

// Reports every value that appears more than once, naming who uses it.
function duplicates(entries, label, errors) {
  const owners = new Map();
  for (const [value, owner] of entries) {
    if (value === null || value === undefined) continue;
    owners.set(value, [...(owners.get(value) ?? []), owner]);
  }
  for (const [value, list] of owners) {
    if (list.length > 1) errors.push(`${label} "${value}" is used by ${list.join(', ')}`);
  }
}

/**
 * Returns { errors, warnings } as human-readable strings.
 * `today` (YYYY-MM-DD) decides whether an allowedDifferences entry has expired.
 */
export function checkAll({ data, schemas }, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const errors = [];
  const warnings = [];

  for (const [key, [dataFile]] of Object.entries(FILES)) {
    for (const e of validate(schemas[key], data[key])) errors.push(`${dataFile} ${e.path}: ${e.message}`);
  }
  // Cross-file checks assume the shapes are valid.
  if (errors.length) return { errors, warnings };

  const { projects } = data.projects;
  const localTools = data.projects.localTools ?? [];
  const services = data.projects.sharedServices ?? [];
  const sites = data.projects.sites ?? [];
  const { portScheme, reservedPorts } = data.platform;

  // Local tools share the slot sequence and port formula with apps (#435), but nothing else.
  const holders = [...projects, ...localTools, ...services, ...sites];
  duplicates(holders.map((p) => [p.slot, p.name]), 'slot', errors);
  duplicates(holders.map((p) => [p.name, `slot ${p.slot}`]), 'project name', errors);
  // Apps share one look (ADR-0008), so the display name is the only thing that tells them apart.
  duplicates([...projects, ...sites].map((p) => [p.displayName, p.name]), 'display name', errors);
  duplicates(
    projects.flatMap((p) => Object.entries(p.repos).map(([kind, repo]) => [repo, `${p.name}.${kind}`])),
    'repository',
    errors,
  );
  duplicates(
    projects.flatMap((p) => [[p.db.name, `${p.name}.db.name`], [p.db.testName, `${p.name}.db.testName`]]),
    'database name',
    errors,
  );
  // Shared services (ADR-0015) take one subdomain under rootDomain, and may use a reserved name such as auth.
  duplicates([...projects.map((p) => [p.service.subdomain, p.name]), ...[...services, ...sites].map((s) => [s.subdomain, s.name])], 'subdomain', errors);
  duplicates(projects.map((p) => [serviceHost(p, data.platform), p.name]), 'service host', errors);
  for (const p of projects) {
    // Each app gets its own A record and nginx server block named after the app (ADR-0012).
    if (p.service.subdomain !== p.name) errors.push(`${p.name}: service.subdomain "${p.service.subdomain}" must equal name (ADR-0012)`);
    if (RESERVED_SUBDOMAINS.includes(p.service.subdomain)) errors.push(`${p.name}: service.subdomain "${p.service.subdomain}" is reserved`);
  }
  for (const s of services) if (s.ci?.migration && !s.ci.postgres) errors.push(`${s.name}: ci.migration needs ci.postgres`);
  for (const s of sites) if (RESERVED_SUBDOMAINS.includes(s.subdomain)) errors.push(`${s.name}: subdomain "${s.subdomain}" is reserved`);
  duplicates(projects.map((p) => [p.aws.prefix, p.name]), 'AWS prefix', errors);
  duplicates(
    holders.flatMap((p) => PORT_KINDS.map((kind) => [p.ports[kind], `${p.name}.${kind}`])),
    'port',
    errors,
  );

  for (const t of [...localTools, ...services]) {
    if (!PORT_KINDS.some((kind) => kind in t.ports)) errors.push(`${t.name}: a local tool or shared service must list at least one port`);
  }

  for (const p of holders) {
    if (p.slot > portScheme.maxSlot) errors.push(`${p.name}: slot ${p.slot} exceeds maxSlot ${portScheme.maxSlot}`);
    for (const kind of PORT_KINDS) {
      // A local tool lists only the ports it uses.
      if (!(kind in p.ports)) continue;
      const expected = portScheme[kind] + p.slot;
      if (p.ports[kind] !== expected) errors.push(`${p.name}.ports.${kind} is ${p.ports[kind]}, expected ${expected} (${portScheme[kind]} + slot ${p.slot})`);
      if (reservedPorts.includes(p.ports[kind])) errors.push(`${p.name}.ports.${kind} uses reserved port ${p.ports[kind]}`);
    }
  }

  for (const p of projects) {
    if (p.db.name === p.db.testName) errors.push(`${p.name}: db.testName must differ from db.name`);
    for (const d of p.allowedDifferences) {
      if (d.until && d.until < today) warnings.push(`${p.name}: allowedDifferences "${d.path}" expired on ${d.until}`);
    }
  }

  // Ports of all slots up to maxSlot must stay clear of reserved ports, so new projects never collide.
  for (let slot = 1; slot <= portScheme.maxSlot; slot++) {
    for (const kind of PORT_KINDS) {
      if (reservedPorts.includes(portScheme[kind] + slot)) errors.push(`portScheme.${kind} + slot ${slot} hits reserved port ${portScheme[kind] + slot}`);
    }
  }

  const { profiles, targets } = data.sync;
  const active = new Set(projects.filter((p) => p.status === 'active').map((p) => p.name));
  duplicates(targets.map((t) => [t.repo, t.profile]), 'sync target', errors);
  duplicates(targets.filter((t) => t.project).map((t) => [t.project, t.repo]), 'sync project', errors);
  for (const t of targets) {
    if (!profiles[t.profile]) errors.push(`sync target ${t.repo}: unknown profile "${t.profile}"`);
    else {
      try {
        requiredChecksOf(data.sync, t);
      } catch (error) {
        errors.push(error.message);
      }
    }
    if (t.profile === 'app' && !active.has(t.project)) errors.push(`sync target ${t.repo}: project "${t.project}" is not an active registry project`);
    if (t.profile !== 'app' && t.project !== null) errors.push(`sync target ${t.repo}: only app targets may name a project`);
    const project = projects.find((p) => p.name === t.project);
    if (project && t.repo !== `sirloinbh/${project.repos.umbrella}`) errors.push(`sync target ${t.repo}: expected sirloinbh/${project.repos.umbrella}`);
  }
  for (const name of active) {
    if (!targets.some((t) => t.project === name)) warnings.push(`active project ${name} has no sync target`);
  }
  for (const [name, profile] of Object.entries(profiles)) {
    for (const pkg of profile.packages) {
      if (!(pkg in data.versions.packages)) errors.push(`profile ${name}: package ${pkg} is missing from versions.json`);
    }
  }

  // The visual-comparison image and the test library must be the same Playwright release (#704).
  const playwrightTag = /playwright:v(\d+\.\d+\.\d+)/.exec(data.versions.images?.playwright ?? '')?.[1];
  const playwrightLib = data.versions.dependencies?.root?.devDependencies?.['@playwright/test'];
  if (playwrightLib && playwrightLib !== playwrightTag) errors.push(`versions.json: @playwright/test is ${playwrightLib} but images.playwright is ${playwrightTag ?? 'not a vX.Y.Z tag'}; they must match`);

  return { errors, warnings };
}
