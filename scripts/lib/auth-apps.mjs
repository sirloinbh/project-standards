// Compares shared-auth's hand-made app list (backend/src/apps.ts) with registry/projects.json (#1651, ADR-0033).
// shared-auth defaults an unknown app to "open", so a missing owner-only app would let any signed-in user reach it.
// It reads text only, like the security baseline.

export const APPS_PATH = 'backend/src/apps.ts';

/** Parses the APPS table of apps.ts: Map(subdomain -> { name, mode }), or null when the file is unreadable or has no table. */
export function parseApps(text) {
  if (!text) return null;
  const apps = new Map();
  for (const m of text.matchAll(/^\s*'([a-z0-9-]+)':\s*\{\s*name:\s*'((?:[^'\\]|\\.)*)'\s*,\s*mode:\s*'(open|owner-only)'/gm)) {
    apps.set(m[1], { name: m[2].replace(/\\(.)/g, '$1'), mode: m[3] });
  }
  return apps.size ? apps : null;
}

/** Everything shared-auth must list: the projects, and the sites in the same shape (develop-skill#103). */
export const authListed = (data) => [...data.projects.projects, ...(data.projects.sites ?? []).map((s) => ({ name: s.name, displayName: s.displayName, auth: s.auth, service: { subdomain: s.subdomain } }))];

/** True when shared-auth takes its list from the generated file, so there is no hand copy that could differ. */
export const readsGenerated = (text) => /^import\s[^;]*['"]\.\/apps\.generated\.js['"]/m.test(text ?? '');

/** Human-readable differences between the copy and the registry's projects (those with a service subdomain). Null when the copy is unreadable. */
export function authAppsProblems(text, projects) {
  if (readsGenerated(text)) return [];
  const apps = parseApps(text);
  if (!apps) return null;
  const problems = [];
  const subdomains = new Set();
  for (const p of projects) {
    const sub = p.service?.subdomain;
    if (!sub) continue;
    subdomains.add(sub);
    const want = { name: p.displayName ?? p.title ?? p.name, mode: p.auth?.mode ?? 'open' };
    const have = apps.get(sub);
    if (!have) problems.push(`${sub} is missing (registry mode ${want.mode})`);
    else {
      if (have.name !== want.name) problems.push(`${sub} name "${have.name}" ≠ registry "${want.name}"`);
      if (have.mode !== want.mode) problems.push(`${sub} mode ${have.mode} ≠ registry ${want.mode}`);
    }
  }
  for (const sub of apps.keys()) if (!subdomains.has(sub)) problems.push(`${sub} is not in the registry`);
  return problems;
}
