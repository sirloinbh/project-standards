// Computes what a sync would write into one target repository, without any network access.
import { externalFolders, externalVendored } from './design-system.mjs';
import { renderGeneratedFiles } from './generated.mjs';
import { APP_CI, inlineAppCi, REUSABLE_APP_CI } from './inline-ci.mjs';
import { buildManifest, MANIFEST_PATH } from './manifest.mjs';
import { renderProfile } from './templates.mjs';
import { serviceHost } from './registry.mjs';
import { buildVars } from './vars.mjs';

/** Converts a path pattern with `*` and `**` into a RegExp matching whole repository paths. */
export function globToRegExp(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*' && pattern[i + 1] === '*') {
      // "**/" matches zero or more folders; a trailing "**" matches anything.
      if (pattern[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i += 1;
      }
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export const matchesAny = (file, patterns) => patterns.some((p) => globToRegExp(p).test(file));

export const KNIP_CONFIG = 'knip.json';
/**
 * Sources of the shared UI kit: the feature folder templates/ui, or the same folder of the pinned design-system release. The shared
 * Web Push module (templates/web-push) joins them: its frontend file arrives before the app wires it in (#1437). So does the
 * share-target page file (templates/share-target), whose exports the app's /share route uses (#1318), and the per-user settings
 * helper (templates/user-settings), whose weight and money helpers wait for the app screens that adopt them (#1327).
 */
const KIT_SOURCE = /^(?:templates\/(?:ui|web-push|share-target|user-settings)\/|design-system\/delivery\/ui\/)/;

/**
 * knip `ignore` patterns for the kit code files among the rendered files (#1233): one `frontend/src/components/<name>/**`
 * per kit component folder, and the exact path for other kit code files. Sorted, without duplicates.
 */
export function kitKnipIgnores(files) {
  const patterns = new Set();
  // The README screenshots spec loads the app's own config by a computed path, so knip cannot see that it is used (#1304).
  if (files.some((f) => f.source.startsWith('templates/screenshots/'))) patterns.add('e2e/readme-screenshots.config.ts');
  for (const file of files) {
    if (!KIT_SOURCE.test(file.source) || !/^frontend\/src\/.+\.(?:tsx?|mjs|js)$/.test(file.path)) continue;
    const folder = file.path.match(/^frontend\/src\/components\/[^/]+\//)?.[0];
    patterns.add(folder ? `${folder}**` : file.path);
  }
  return [...patterns].sort();
}

/**
 * Adds patterns to the `ignore` array of a knip.json text, one per line after its last entry, so the template's formatting
 * (and the apps' Prettier check) is kept. Patterns the array already covers are left out.
 */
export function addKnipIgnores(text, patterns) {
  const { ignore = [] } = JSON.parse(text);
  const covered = (p) => ignore.includes(p) || matchesAny(p.endsWith('/**') ? `${p.slice(0, -2)}x.ts` : p, ignore);
  const extra = patterns.filter((p) => !covered(p));
  if (extra.length === 0) return text;
  const match = text.match(/("ignore": \[\n(?:\s*"[^"\n]*",\n)*(\s*)"[^"\n]*")\n/);
  if (!match) throw new Error(`${KNIP_CONFIG}: the "ignore" array is not one string per line`);
  const added = extra.map((p) => `,\n${match[2]}${JSON.stringify(p)}`).join('');
  const out = text.replace(match[1], () => `${match[1]}${added}`);
  JSON.parse(out);
  return out;
}

/** Sets dotted fields in a package.json text, keeping other fields and 2-space formatting. */
export function applyFields(text, fields) {
  const json = JSON.parse(text);
  for (const [dotted, value] of Object.entries(fields)) {
    const keys = dotted.split('.');
    let node = json;
    for (const key of keys.slice(0, -1)) node = node[key] && typeof node[key] === 'object' ? node[key] : (node[key] = {});
    node[keys.at(-1)] = value;
  }
  return `${JSON.stringify(json, null, 2)}\n`;
}

/**
 * Plans one target. readExisting(path) returns the target repository's current text or null.
 * Returns { target, enabled, files: [{ path, mode, source, content }], skipped: [{ path, reason }], fieldsPending: [path], manifest }.
 */
export function planTarget({ root, data, target, centralSha, workflowSha = centralSha, readExisting = () => null }) {
  const profile = data.sync.profiles[target.profile];
  if (!profile) throw new Error(`${target.repo}: unknown profile "${target.profile}"`);
  const vars = buildVars(data, target, { centralSha, workflowSha });
  const project = vars.project;
  // Feature folders (e.g. templates/ui) join only when the project turns the feature on in the registry.
  const featureFolders = Object.entries(profile.featureTemplates ?? {}).filter(([feature]) => project?.features?.[feature]).map(([, folder]) => folder);
  const rendered = renderProfile({ root, profile: target.profile, folders: [...profile.templates, ...featureFolders], vars, readExisting, external: externalFolders(data.designSystemRelease), vendored: externalVendored(data.designSystemRelease) });
  // A public app cannot call the private central reusable workflow, so its ci.yml gets the workflow itself (#209).
  if (project?.public) {
    const ci = rendered.find((f) => f.path === APP_CI);
    if (ci) Object.assign(ci, { source: REUSABLE_APP_CI, content: inlineAppCi(root, ci.content) });
  }
  // The shared UI kit is central code with a public API, so knip skips it like components/ui/** (#1233).
  const knip = rendered.find((f) => f.path === KNIP_CONFIG);
  if (knip) knip.content = addKnipIgnores(knip.content, kitKnipIgnores(rendered));

  // Files generated from registry data, such as the app list shared-ai and Terraform read (#705).
  rendered.push(...renderGeneratedFiles(target, data));

  const allowed = (project?.allowedDifferences ?? []).map((d) => d.path);
  const skipped = [];
  const kept = [];
  for (const file of rendered) {
    if (matchesAny(file.path, profile.neverTouch) && !matchesAny(file.path, profile.neverTouchExcept ?? [])) throw new Error(`${target.repo}: template ${file.source} would write protected path ${file.path}`);
    if (matchesAny(file.path, allowed)) skipped.push({ path: file.path, reason: 'allowedDifferences' });
    else kept.push(file);
  }

  const packages = Object.fromEntries(profile.packages.map((name) => [name, data.versions.packages[name] ?? null]));
  const registry = target.project && project ? { ports: project.ports, db: project.db, host: serviceHost(project, data.platform), ...(project.features?.koreanUi ? { koreanUi: true } : {}) } : null;
  // A shared service has no project: its repo name is its SSM name (ADR-0014), which the standards check needs.
  const service = target.profile === 'service' ? target.repo.split('/')[1] : null;
  const manifest = buildManifest({ centralSha, profile: target.profile, project: target.project, files: kept, packages, registry, service });

  const files = [];
  const fieldsPending = [];
  for (const file of kept) {
    if (file.mode !== 'fields') {
      files.push(file);
      continue;
    }
    const existing = readExisting(file.path);
    if (existing === null) fieldsPending.push(file.path);
    else files.push({ ...file, content: applyFields(existing, file.fields) });
  }
  files.push({ path: MANIFEST_PATH, mode: 'generated', source: 'scripts/sync.mjs', content: `${JSON.stringify(manifest, null, 2)}\n` });

  return { target, enabled: target.enabled !== false, files, skipped, fieldsPending, manifest };
}
