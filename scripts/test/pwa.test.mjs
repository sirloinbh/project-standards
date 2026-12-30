import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { ICONS, renderIcon } from '../lib/pwa-icons.mjs';
import { loadAll } from '../lib/registry.mjs';
import { renderProfile } from '../lib/templates.mjs';
import { buildVars } from '../lib/vars.mjs';

const root = path.join(import.meta.dirname, '..', '..');
const { data } = loadAll(root);
const render = (project) => {
  const vars = buildVars(data, data.sync.targets.find((t) => t.project === project), { centralSha: 'a'.repeat(40) });
  return Object.fromEntries(renderProfile({ root, profile: 'app', folders: ['common', 'deploy', 'app'], vars }).map((f) => [f.path, f.content]));
};
const study = render('study-log');

/** Reads width, height and the RGBA pixels of a PNG written by encodePng. */
function decodePng(png) {
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const idatLength = png.readUInt32BE(33);
  const rows = zlib.inflateSync(png.subarray(41, 41 + idatLength));
  const pixel = (x, y) => [...rows.subarray(y * (width * 4 + 1) + 1 + x * 4, y * (width * 4 + 1) + 5 + x * 4)];
  return { width, height, pixel };
}

test('the manifest makes every app installable with its registry name', () => {
  for (const project of data.projects.projects) {
    const manifest = JSON.parse(render(project.name)['frontend/public/manifest.webmanifest']);
    assert.equal(manifest.name, project.displayName);
    assert.equal(manifest.short_name, project.title);
    // A short user-facing sentence, not the internal summary (#594).
    assert.equal(manifest.description, project.tagline);
    assert.doesNotMatch(manifest.description, /(me|login|exposure)/i);
    assert.ok(manifest.description.length <= 120, project.name);
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.lang, project.name === 'job-hunt' ? 'ko' : 'en', project.name); // features.koreanUi (#1804)
    assert.equal(manifest.start_url, '/');
    const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
    assert.ok(sizes.includes('192x192:any') && sizes.includes('512x512:any') && sizes.includes('512x512:maskable'));
    for (const icon of manifest.icons) assert.ok(ICONS.some((i) => `/${i.path}` === icon.src && `${i.size}x${i.size}` === icon.sizes), icon.src);
  }
});

test('manifest and theme colours are the light background token (ADR-0008)', () => {
  const tokens = fs.readFileSync(path.join(data.designSystemRelease.dir, 'packages/design-tokens/tokens.css'), 'utf8');
  assert.match(tokens, /:root \{[^}]*--background: oklch\(1 0 0\);/);
  assert.match(tokens, /\.dark \{[^}]*--background: oklch\(0\.145 0 0\);/);
  const manifest = JSON.parse(study['frontend/public/manifest.webmanifest']);
  assert.equal(manifest.theme_color, '#ffffff');
  assert.equal(manifest.background_color, '#ffffff');
  assert.match(study['frontend/public/offline.html'], /content="#0a0a0a" media="\(prefers-color-scheme: dark\)"/);
});

test('the service worker parses and never caches the API or pages', () => {
  const sw = study['frontend/public/sw.js'];
  assert.doesNotThrow(() => new vm.Script(sw));
  assert.match(sw, /url\.pathname\.startsWith\('\/api\/'\)\) return;/);
  assert.match(sw, /request\.mode === 'navigate'\) event\.respondWith\(networkOrOffline\(request\)\)/);
  assert.match(sw, /cache\.add\(OFFLINE\)/);
});

test('two deploys leave no old build file in the cache, and the offline page still works (#1802)', async () => {
  const origin = 'https://app.example';
  const stores = new Map([['static-v1', new Map([[`${origin}/assets/index-old1.js`, 'old'], [`${origin}/offline.html`, 'old page']])]]);
  const urlOf = (request) => new URL(request.url ?? request, origin).href;
  const caches = {
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return { add: async (request) => void store.set(urlOf(request), await (await fetchFile(request)).text()), put: async (request, response) => void store.set(urlOf(request), await response.text()) };
    },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (request) => {
      for (const store of stores.values()) if (store.has(urlOf(request))) return new Response(store.get(urlOf(request)));
      return undefined;
    },
  };
  let online = true;
  const fetchFile = async (request) => {
    if (!online) throw new TypeError('offline');
    return new Response(`body of ${new URL(urlOf(request)).pathname}`);
  };
  // One visit after a deploy: the worker installs, activates, and the page loads its build files.
  const visit = async (files) => {
    const listeners = {};
    const self = { location: { origin }, skipWaiting: async () => {}, clients: { claim: async () => {} }, addEventListener: (type, fn) => { listeners[type] = fn; } };
    vm.runInNewContext(study['frontend/public/sw.js'], { self, caches, URL, Response, fetch: fetchFile });
    for (const type of ['install', 'activate']) {
      let work;
      listeners[type]({ waitUntil: (p) => { work = p; } });
      await work;
    }
    const get = async (pathname, mode) => {
      let answer;
      listeners.fetch({ request: { url: origin + pathname, method: 'GET', mode }, respondWith: (p) => { answer = p; } });
      return answer === undefined ? undefined : (await answer).text();
    };
    for (const file of files) await get(file, 'no-cors');
    return get;
  };
  await visit(['/assets/index-aaa1.js']);
  const get = await visit(['/assets/index-bbb2.js']);
  assert.deepEqual([...stores.values()].flatMap((s) => [...s.keys()]), [`${origin}/offline.html`]);
  assert.equal(await get('/entries', 'navigate'), 'body of /entries');
  online = false;
  assert.equal(await get('/entries', 'navigate'), 'body of /offline.html');
});

test('the service worker shows a push notification and opens or focuses the app on click, same origin only', async () => {
  const origin = 'https://app.example';
  const listeners = {};
  const shown = [];
  const opened = [];
  const focused = [];
  let windows = [];
  const self = {
    location: { origin },
    registration: { showNotification: async (title, options) => shown.push({ title, options }) },
    clients: {
      matchAll: async () => windows,
      openWindow: async (url) => opened.push(url),
      claim: async () => {},
    },
    skipWaiting: async () => {},
    addEventListener: (type, fn) => (listeners[type] = fn),
  };
  vm.runInNewContext(study['frontend/public/sw.js'], { self, caches: {}, URL, Response, fetch: async () => {} });
  const push = async (data) => {
    let wait;
    const event = { data: data === undefined ? null : { json: () => (typeof data === 'function' ? data() : data) }, waitUntil: (p) => (wait = p) };
    listeners.push(event);
    await wait;
  };
  const click = async (data) => {
    let wait;
    let closed = false;
    listeners.notificationclick({ notification: { data, close: () => (closed = true) }, waitUntil: (p) => (wait = p) });
    await wait;
    assert.ok(closed);
  };

  await push({ title: 'Evening check', body: 'Two routines left', url: '/today', tag: 'evening' });
  assert.deepEqual(shown[0].title, 'Evening check');
  assert.equal(shown[0].options.body, 'Two routines left');
  assert.equal(shown[0].options.data.url, `${origin}/today`);
  assert.equal(shown[0].options.tag, 'evening', 'the browser replaces an earlier notification with the same tag (#1831)');

  await push(undefined); // no payload
  await push(() => { throw new Error('not json'); }); // broken payload
  assert.equal(shown[1].title, 'Notification');
  assert.equal(shown[2].title, 'Notification');
  assert.equal(shown[1].options.body, undefined);
  assert.ok(!('tag' in shown[1].options));

  await push({ title: 'x', url: 'https://evil.example/phish' }); // another origin goes to the start page
  assert.equal(shown[3].options.data.url, `${origin}/`);

  await click({ url: `${origin}/today` }); // no window: open it
  assert.deepEqual(opened, [`${origin}/today`]);
  windows = [{ url: `${origin}/today`, focus: async () => focused.push('today') }, { url: `${origin}/other`, focus: async () => focused.push('other') }];
  await click({ url: `${origin}/today` }); // a window is already there: focus only that one
  assert.deepEqual(focused, ['today']);
  assert.equal(opened.length, 1);
  await click(undefined); // no data: the start page
  assert.equal(opened.at(-1), `${origin}/`);
  await click({ url: 'https://evil.example/' });
  assert.equal(opened.at(-1), `${origin}/`);
});

test('nginx revalidates the service worker, manifest and pages, keeps hashed assets, and keeps security headers everywhere', () => {
  const conf = study['frontend/nginx.conf'];
  assert.match(conf, /location \/assets\/ \{\s*add_header Cache-Control "public, max-age=31536000, immutable" always;/);
  assert.match(conf, /location ~ \^\/\(sw\\\.js\|manifest\\\.webmanifest\)\$ \{\s*add_header Cache-Control "no-cache" always;/);
  // Each location with its own add_header must repeat the security headers; /api/ inherits the server-level ones.
  const blocks = conf.match(/location [^{]+\{[^}]*add_header[^}]*\}/g);
  assert.equal(blocks.length, 3);
  for (const block of blocks) {
    assert.match(block, /X-Content-Type-Options nosniff always/);
    assert.match(block, /Referrer-Policy same-origin always/);
    assert.match(block, /Content-Security-Policy \$csp always/);
    assert.match(block, /X-Frame-Options DENY always/);
  }
  assert.match(conf, /\n  add_header X-Content-Type-Options nosniff always;\n  add_header Referrer-Policy same-origin always;\n  add_header Content-Security-Policy \$csp always;\n  add_header X-Frame-Options DENY always;\n\}\n$/);
  assert.match(conf, /map \$host \$csp \{\s*default "[^"]*frame-ancestors 'none'[^"]*";/);
  // ZAP 10055 (#1706): no directive allows a bare scheme or wildcard; services are named by host, built from the Host name.
  const csp = conf.match(/map \$host \$csp \{\s*default "([^"]*)";/)[1];
  assert.doesNotMatch(csp, /(^|[\s;])(https?:|\*)(?=[\s;]|$)/);
  assert.match(csp, /connect-src 'self'\$csp_services;/);
  assert.match(csp, /form-action 'self'\$csp_auth;/);
  assert.match(conf, /map \$host \$csp_root \{/);
});

test('placeholder icons are valid PNGs, full-bleed, with the mark inside the maskable safe zone', () => {
  for (const { size } of ICONS) {
    const { width, height, pixel } = decodePng(renderIcon(size));
    assert.deepEqual([width, height], [size, size]);
    assert.deepEqual(pixel(0, 0), [10, 10, 10, 255]); // corner: background
    assert.deepEqual(pixel(Math.floor(size / 2), Math.floor(size / 2)), [10, 10, 10, 255]); // ring centre is empty
    assert.deepEqual(pixel(Math.floor(size * 0.25), Math.floor(size / 2)), [255, 255, 255, 255]); // on the ring
    // Nothing but background outside the central 80% circle (maskable safe zone).
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - size / 2;
      if (Math.abs(dx) > size * 0.4) assert.deepEqual(pixel(x, Math.floor(size / 2)), [10, 10, 10, 255]);
    }
  }
});
