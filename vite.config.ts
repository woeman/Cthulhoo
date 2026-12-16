import { defineConfig, type Plugin } from 'vitest/config';
import { classPacks } from './build/class-packs.mjs';
import { dailyBank } from './build/daily-bank.mjs';
import { publicContents, reefFiles } from './build/public-files.mjs';

// Public files that are not part of the bundle but belong in the offline cache.
const PUBLIC_FILES = [
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/app-icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
  'icons/icon-monochrome-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
];

function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Writes sw.js at build time with the exact list of hashed files, so an
 * installed copy of the game plays offline and updates itself on the next visit.
 */
function serviceWorker(): Plugin {
  return {
    name: 'cthulhoo-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Class packs and the daily bank's questions are fetched when asked for, never kept with the game's own files.
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.startsWith('packs/') && !f.startsWith('bank/'));
      const files = ['./', ...[...built, ...PUBLIC_FILES].map((f) => `./${f}`)];
      // Public files keep their names when they change (a new app icon), so their contents go into the version too.
      // Use the reef's contents for invalidation, but only cache the files a diver visits.
      const reef = reefFiles();
      const version = fnv(files.join('|') + '|' + fnv(publicContents([...PUBLIC_FILES, ...reef])));
      const source = `// Generated at build time. Network first for the page and the class packs, cache first for hashed files and the bank's questions.
const CACHE = 'cthulhoo-${version}';
const PACKS = 'cthulhoo-packs';
const BANK = 'cthulhoo-bank';
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cthulhoo-') && k !== CACHE && k !== PACKS && k !== BANK).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Static hosts add Vary headers (Origin, Accept-Encoding) that would make cached files miss.
const MATCH = { ignoreVary: true, ignoreSearch: false };
const slow = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('slow network')), ms));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.race([fetch(req), slow(4000)])
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./', copy));
          }
          return res;
        })
        .catch(() => caches.match('./', MATCH)),
    );
    return;
  }
  // Music streams straight from the host: the files are large, and a player asks for them in ranges.
  if (url.pathname.includes('/music/')) return;
  // A class pack: the newest when the network has it, the last one fetched when it does not.
  if (url.pathname.includes('/packs/')) {
    event.respondWith(
      Promise.race([fetch(req), slow(8000)])
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PACKS).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(() => caches.open(PACKS).then((c) => c.match(url.pathname)).then((hit) => hit || Response.error())),
    );
    return;
  }
  // A question of the daily bank. Its address carries a stamp of its list, so a copy kept is good
  // until the list changes, and a changed list is fetched once. One copy of each question is kept.
  // With no line to the surface, an older list is better than none.
  if (url.pathname.includes('/bank/')) {
    const any = { ignoreVary: true, ignoreSearch: true };
    event.respondWith(
      caches.open(BANK).then((c) =>
        c.match(req, MATCH).then(
          (hit) =>
            hit ||
            fetch(req)
              .then((res) => {
                if (res.ok) {
                  const copy = res.clone();
                  c.keys(req, any)
                    .then((old) => Promise.all(old.map((k) => c.delete(k))))
                    .then(() => c.put(req, copy))
                    .catch(() => {});
                }
                return res;
              })
              .catch(() => c.match(req, any).then((old) => old || Response.error())),
        ),
      ),
    );
    return;
  }
  event.respondWith(
    caches.match(req, MATCH).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && (url.pathname.includes('/assets/') || url.pathname.includes('/undertow/'))) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Relative base so the same build works on GitHub Pages (/Cthulhoo/),
// inside a native wrapper (Capacitor) and from any static host.
// The claude.ai preview (`--mode artifact`) is served as one file, so there
// everything loaded on demand (the specimen plates) goes into the one script.
export default defineConfig(({ mode }) => ({
  base: './',
  // The one-file preview and the tests can fetch nothing, so there the daily bank goes into the script whole.
  plugins: [dailyBank({ bundled: mode === 'artifact' || mode === 'test' }), ...(mode === 'artifact' ? [] : [classPacks()]), serviceWorker()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    sourcemap: false,
    rolldownOptions: mode === 'artifact' ? { output: { codeSplitting: false } } : {},
  },
  server: { host: true },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
}));
