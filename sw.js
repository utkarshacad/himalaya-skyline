// Hands the site back when there is no signal. It is only installed once somebody saves a hike (src/offline.js), so nobody else has it.
// With a connection nothing changes: the page and its files come from the network. Only when the page itself cannot be had within
// PATIENCE does the kept copy open, and then all of its files come from that same copy, never a mix of old and new. A page from the
// network keeps asking the network; the copy steps in for a file only when the request fails (the signal went while it was open).
// One gap: with one page open from the copy and another from the network, the drawing worker of the first takes the network's files.
// This file only reads the copy; src/offline.js makes it, whole or not at all (the READY mark is put in last).
const KEPT = 'hs-shell-', READY = '__ready', OPENED = 'hs-opened', PATIENCE = 4000;
const opened = new Map();                                  // page -> the copy it was opened from, '' for the network
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function newest() {
  for (const name of (await caches.keys()).filter((n) => n.startsWith(KEPT)).sort().reverse()) if (await (await caches.open(name)).match(READY)) return name;
  return '';
}
async function from(name, path) { return name && await caches.has(name) ? (await caches.open(name)).match(path, { ignoreSearch: true }) : undefined; }

// The browser stops this worker when it is idle, so what a page was opened from is also written down
async function remember(id, name) {
  opened.set(id, name); if (!name) return;
  const box = await caches.open(OPENED);
  for (const k of await box.keys()) { const old = new URL(k.url).pathname.split('/').pop(); if (old !== id && !await self.clients.get(old)) await box.delete(k); }
  await box.put(id, new Response(name));
}
async function copyOf(id) {
  if (opened.has(id)) return opened.get(id);
  const r = await caches.has(OPENED) ? await (await caches.open(OPENED)).match(id) : null, name = r ? await r.text() : ''; opened.set(id, name); return name;
}
// a page knows itself; the drawing worker of a page is a client of its own, and goes with the pages when they all agree
async function copyFor(id) {
  const own = await copyOf(id); if (own) return own;
  const who = await self.clients.get(id); if (who && who.type === 'window') return '';
  const pages = await Promise.all((await self.clients.matchAll({ type: 'window' })).map((c) => copyOf(c.id)));
  return pages.length && pages.every((n) => n === pages[0]) ? pages[0] : '';
}
async function page(e, path) {
  let clock = 0; const late = new Promise((_, no) => { clock = setTimeout(() => no(new Error('no answer')), PATIENCE); }), live = fetch(e.request);
  try { const r = await Promise.race([live, late]); await remember(e.resultingClientId, ''); return r; } catch (x) {
    const name = await newest(), r = await from(name, path); if (!r) return live;
    live.catch(() => {}); await remember(e.resultingClientId, name); return r;
  } finally { clearTimeout(clock); late.catch(() => {}); }
}
async function file(e, path) {
  const r = await from(await copyFor(e.clientId), path); if (r) return r;
  try { return await fetch(e.request); } catch (x) { const k = await from(await newest(), path); if (k) return k; throw x; }
}
self.addEventListener('fetch', (e) => {
  const q = e.request, url = new URL(q.url), scope = new URL(self.registration.scope);
  if (q.method !== 'GET' || q.headers.has('x-keep') || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length) || 'index.html';
  if (q.mode !== 'navigate') e.respondWith(file(e, path)); else if (path === 'index.html') e.respondWith(page(e, path));
});
