// Reads the files of a GitHub repository archive (.tar.gz) with node:zlib only (#1799).
import zlib from 'node:zlib';

const BLOCK = 512;
const text = (buf) => {
  const end = buf.indexOf(0);
  return buf.toString('utf8', 0, end < 0 ? buf.length : end);
};

/** The `path` record of a pax extended header, or null. Each record is "<length> <key>=<value>\n". */
function paxPath(body) {
  for (let at = 0; at < body.length; ) {
    const space = body.indexOf(0x20, at);
    const length = Number(body.toString('utf8', at, space));
    if (space < 0 || !(length > 0)) return null;
    const record = body.toString('utf8', space + 1, at + length - 1);
    if (record.startsWith('path=')) return record.slice(5);
    at += length;
  }
  return null;
}

/**
 * Regular files of a gzipped tar as Map(path -> Buffer). GitHub puts everything under one `<owner>-<repo>-<sha>/` folder,
 * which is removed. Links and folders are left out. Throws when the archive is cut short.
 */
export function readTarGz(archive) {
  const tar = zlib.gunzipSync(archive);
  const files = new Map();
  let longPath = null;
  for (let at = 0; at + BLOCK <= tar.length; ) {
    const header = tar.subarray(at, at + BLOCK);
    if (header[0] === 0) return files; // the end marker is a block of zeros
    const size = parseInt(text(header.subarray(124, 136)).trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 0x30);
    const start = at + BLOCK;
    if (!Number.isInteger(size) || start + size > tar.length) break;
    const body = tar.subarray(start, start + size);
    at = start + Math.ceil(size / BLOCK) * BLOCK;
    if (type === 'x') longPath = paxPath(body) ?? longPath;
    else if (type === 'L') longPath = text(body);
    else if (type !== 'g') {
      const prefix = text(header.subarray(345, 500));
      const name = longPath ?? `${prefix ? `${prefix}/` : ''}${text(header.subarray(0, 100))}`;
      longPath = null;
      if (type === '0') files.set(name.slice(name.indexOf('/') + 1), body);
    }
  }
  throw new Error('the repository archive is incomplete');
}
