// Reads files of a repository's default branch through the GitHub API (no clone).
import { readTarGz } from './tar.mjs';

export async function openRemote(api, repo) {
  const path = `/repos/${repo}`;
  const info = await api('GET', path);
  if (!info) throw new Error(`${repo} not found or not accessible to the App`);
  const ref = await api('GET', `${path}/git/ref/heads/${info.default_branch}`);
  const commit = await api('GET', `${path}/git/commits/${ref.object.sha}`);
  const tree = await api('GET', `${path}/git/trees/${commit.tree.sha}?recursive=1`);
  const blobs = new Map(tree.tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
  const cache = new Map();
  const fetchText = async (file) => {
    if (!cache.has(file)) {
      const sha = blobs.get(file);
      cache.set(file, sha ? Buffer.from((await api('GET', `${path}/git/blobs/${sha}`)).content, 'base64').toString('utf8') : null);
    }
    return cache.get(file);
  };
  /** Downloads every file with one request (#1799), so later `fetchText` calls send nothing. */
  const fetchArchive = async () => {
    const archive = await api.archive(`${path}/tarball/${ref.object.sha}`);
    if (!archive) throw new Error(`${repo}: the archive of ${ref.object.sha.slice(0, 7)} was not found`);
    for (const [file, body] of readTarGz(archive)) if (blobs.has(file)) cache.set(file, body.toString('utf8'));
  };
  return {
    defaultBranch: info.default_branch,
    baseSha: ref.object.sha,
    treeSha: commit.tree.sha,
    has: (file) => blobs.has(file),
    /** Every file path of the default branch. */
    paths: () => [...blobs.keys()],
    fetchArchive,
    fetchText,
    /** Synchronous read of files fetched before. */
    read: (file) => cache.get(file) ?? null,
  };
}
