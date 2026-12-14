// The service worker, filled in by tools/pwa.ts at build time. It keeps every file of the
// build, so the game plays offline, and fetches a new version in the background: it
// shows up the next time the game is opened.

const CACHE = 'the-line-__VERSION__';
const FILES = __FILES__;
/** The title font comes from here. Kept as it is used, since it can't be listed in advance. */
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

/**
 * The pages and the files they load must come from the same build. The browser may hold an
 * older index.html for 10 minutes (GitHub Pages' max-age), so every file is fetched afresh,
 * not from that cache; and in case a server still hands out an older page just after a
 * deploy, a page that loads a file this build doesn't have fails the install. The old
 * version then stays, and the browser tries again later. Without this, two deploys a few
 * minutes apart left the app with a page whose code was gone: stuck on the loading screen.
 */
const PAGES = ['./', './index.html'];

async function fetchFresh(url) {
  const res = await fetch(new Request(url, { cache: 'reload' }));
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
}

/** The build's own files a page loads (./assets/…), as listed in FILES. */
function loads(html) {
  return [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
}

async function install() {
  const responses = await Promise.all(FILES.map(fetchFresh));
  for (const page of PAGES) {
    const res = responses[FILES.indexOf(page)];
    if (!res) continue;
    const missing = loads(await res.clone().text()).filter((f) => !FILES.includes(f));
    if (missing.length) throw new Error(`${page} is from another build: ${missing.join(', ')}`);
  }
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map((f, i) => cache.put(f, responses[i])));
}

self.addEventListener('install', (e) => {
  e.waitUntil(install().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('the-line-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const font = FONTS.includes(url.origin);
  if (url.origin !== location.origin && !font) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: !font }).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((res) => {
        if (font) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      });
    }),
  );
});
