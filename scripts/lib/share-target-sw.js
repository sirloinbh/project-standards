
// Share target (features.shareTarget, #1318). The manifest sends a shared text, link and images as a POST to /share; this part of the
// worker keeps them in IndexedDB (database `share-target`, store `shares`) and redirects to /share?id=<id>, where the app's /share
// route reads them once with readShare() from lib/share-target.ts. Only text and raster images are kept: at most 3 files of 5 MB,
// of the types in SHARE_TYPES (never SVG); the rest is dropped and counted in `skipped`. Entries older than an hour are deleted.
/* global indexedDB, crypto */ // Service worker globals for ESLint.
const SHARE_DB = 'share-target';
const SHARE_STORE = 'shares';
const SHARE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif'];
const SHARE_MAX_FILES = 3;
const SHARE_MAX_BYTES = 5 * 1024 * 1024;
const SHARE_MAX_REQUEST_BYTES = SHARE_MAX_FILES * SHARE_MAX_BYTES + 256 * 1024;
const SHARE_MAX_TEXT = 2000;
const SHARE_TTL_MS = 60 * 60 * 1000;

function shareText(value, limit = SHARE_MAX_TEXT) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '';
}

function openShareDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SHARE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(SHARE_STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveShare(record) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE, 'readwrite');
    const store = tx.objectStore(SHARE_STORE);
    const all = store.getAll();
    all.onsuccess = () => {
      for (const old of all.result) if (old.createdAt < record.createdAt - SHARE_TTL_MS) store.delete(old.id);
      store.put(record);
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function shareRedirect(query) {
  return Response.redirect(new URL(`/share?${query}`, self.location.origin).href, 303);
}

async function handleShare(request) {
  try {
    if (Number(request.headers.get('content-length')) > SHARE_MAX_REQUEST_BYTES) return shareRedirect('failed=1');
    const form = await request.formData();
    const sent = form.getAll('files').filter((file) => file && typeof file === 'object' && typeof file.size === 'number');
    const kept = sent.filter((file) => SHARE_TYPES.includes(file.type) && file.size > 0 && file.size <= SHARE_MAX_BYTES).slice(0, SHARE_MAX_FILES);
    const id = crypto.randomUUID();
    await saveShare({
      id,
      createdAt: Date.now(),
      title: shareText(form.get('title')),
      text: shareText(form.get('text')),
      url: shareText(form.get('url')),
      files: kept.map((file) => ({ name: shareText(file.name, 100), type: file.type, blob: file })),
      skipped: sent.length - kept.length,
    });
    return shareRedirect(`id=${id}`);
  } catch {
    return shareRedirect('failed=1');
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/share') event.respondWith(handleShare(event.request));
});
