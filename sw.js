// Guarda no aparelho a pagina CRIPTOGRAFADA, os icones e as fontes, para abrir sem internet.
// Ao mudar este arquivo ou os icones, aumente a versao.
const CACHE = 'anjos-v1';
const HOME = new URL('./', self.location).href;
const ASSETS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-apple.png'].map(f => new URL(f, HOME).href);
const FONTS = 'https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;500;700&family=Grenze+Gotisch:wght@500;600&display=swap';

const fonts = async c => { // melhor esforco: sem as fontes, o site usa as do sistema
  const r = await fetch(FONTS); if (!r.ok) return;
  await c.put(FONTS, r.clone());
  const urls = [...(await r.text()).matchAll(/\/\* latin \*\/[^}]*url\(([^)]+)\)/g)].map(m => m[1]);
  await Promise.all(urls.map(async u => { const f = await fetch(u); if (f.ok) await c.put(u, f); }));
};

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll([HOME, ...ASSETS].map(u => new Request(u, {cache: 'reload'})));
  await fonts(c).catch(() => {});
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('anjos-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// Pagina: rede primeiro, para receber logo uma troca de senha; copia local se a rede falhar ou demorar.
const page = async e => {
  const c = await caches.open(CACHE);
  const net = fetch(HOME, {cache: 'no-cache'}).then(async r => { if (r.ok) await c.put(HOME, r.clone()); return r; });
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise(r => setTimeout(r, 4000));
  const first = await Promise.race([net.catch(() => null), slow]);
  if (first && first.ok) return first;
  return (await c.match(HOME, {ignoreVary: true})) || net;
};
const cached = async req => {
  const c = await caches.open(CACHE), hit = await c.match(req, {ignoreVary: true});
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') await c.put(req, r.clone());
  return r;
};

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET') return;
  if (q.mode === 'navigate' && (u.origin + u.pathname === HOME || u.origin + u.pathname === HOME + 'index.html')) return e.respondWith(page(e));
  if (ASSETS.includes(q.url) || u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') e.respondWith(cached(q));
});
