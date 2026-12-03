// What each repo shows on GitHub (#1307): description, homepage, topics and a license. The source is registry/repo-metadata.json;
// the homepage of an app or shared service comes from its subdomain and the root domain. Used by scripts/repo-metadata.mjs (apply)
// and by the compliance run (compare).
import fs from 'node:fs';
import path from 'node:path';

/** Desired metadata per repo name: { description, topics, homepage|null }. */
export function desiredMetadata(root, data) {
  const file = JSON.parse(fs.readFileSync(path.join(root, 'registry/repo-metadata.json'), 'utf8'));
  const domain = data.platform?.rootDomain ?? null;
  const subdomains = new Map();
  for (const p of data.projects.projects) if (p.service?.subdomain) subdomains.set(p.repos?.umbrella ?? p.name, p.service.subdomain);
  for (const s of data.projects.sharedServices ?? []) subdomains.set(s.repo ?? s.name, s.subdomain);
  const out = {};
  for (const [name, entry] of Object.entries(file.repos)) {
    const sub = subdomains.get(name);
    out[name] = { description: entry.description, topics: [...entry.topics].sort(), homepage: entry.homepage ?? (sub && domain ? `https://${sub}.${domain}` : null) };
  }
  return out;
}

const sameSet = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const norm = (url) => (url ?? '').replace(/\/+$/, '');

/** The live repo object from GET /repos/{repo} reduced to what is compared. */
export const liveMetadata = (repo) => ({ description: repo.description ?? '', homepage: repo.homepage ?? '', topics: [...(repo.topics ?? [])].sort(), license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : null });

/** Differences between the desired and the live metadata, as short messages; empty means in step. */
export function metadataProblems(want, live) {
  const problems = [];
  if (live.description !== want.description) problems.push('description differs');
  if (want.homepage && norm(live.homepage) !== norm(want.homepage)) problems.push(`homepage is not ${want.homepage}`);
  if (!sameSet(live.topics, want.topics)) problems.push('topics differ');
  if (!live.license) problems.push('no license detected');
  return problems;
}

/** The API calls that bring a live repo in step: PATCH the repo, PUT the topics. A call is left out when nothing differs. */
export function metadataCalls(repo, want, live) {
  const calls = [];
  const patch = {};
  if (live.description !== want.description) patch.description = want.description;
  if (want.homepage && norm(live.homepage) !== norm(want.homepage)) patch.homepage = want.homepage;
  if (Object.keys(patch).length) calls.push({ method: 'PATCH', path: `/repos/${repo}`, body: patch });
  if (!sameSet(live.topics, want.topics)) calls.push({ method: 'PUT', path: `/repos/${repo}/topics`, body: { names: want.topics } });
  return calls;
}
