/* ختمتي الشهرية — Service Worker */
const VER = 'kh-218';
const CORE = [
  '/manifest.webmanifest',
  '/icon-192.png',
  '/logo-sm.png'
];

/* صفحة عدم الاتصال مدمجة في العامل نفسه، فتظهر بدون أي شبكة */
const OFFLINE_HTML = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>لا يوجد اتصال — ختمتي الشهرية</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f4f7fb;font-family:Cairo,system-ui,sans-serif}
.box{max-width:420px;text-align:center;background:#fff;border:1px solid rgba(18,80,138,.14);border-radius:22px;padding:26px 20px;box-shadow:0 20px 44px -28px rgba(8,42,74,.5)}
h1{margin:10px 0 8px;font-size:1.25rem;color:#0b3a63}
p{margin:0 0 16px;line-height:1.8;color:#41556b;font-size:.98rem}
a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border-radius:12px;background:linear-gradient(180deg,#efd79a,#c9a25c);color:#3a2a05;font-weight:800;text-decoration:none}
.ic{font-size:2rem}
</style></head><body><div class="box"><div class="ic">&#128225;</div>
<h1>لا يوجد اتصال بالإنترنت</h1>
<p>تعذّر الوصول إلى الشبكة الآن. أعمالك المحفوظة على جهازك في أمان، وستُزامن تلقائيًا عند عودة الاتصال.</p>
<a href="/app">إعادة المحاولة</a></div></body></html>`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VER);
    for (const url of CORE) {
      try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) { /* عنصر غير متاح */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VER).map((k) => caches.delete(k)));
    await self.clients.claim();
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    list.forEach((c) => c.postMessage({ type: 'app-updated', ver: VER }));
  })());
});

function isStatic(url) {
  return /\.(?:js|css|woff2|png|jpg|jpeg|svg|webp|json|webmanifest)$/.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // API: الشبكة أولًا، ومن غير كاش
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(req).catch(() => new Response(JSON.stringify({ ok: false, error: 'offline' }), { status: 503, headers: { 'content-type': 'application/json; charset=utf-8' } })));
    return;
  }

  // التنقل بين الصفحات: الشبكة أولًا ثم صفحة عدم الاتصال
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(VER);
        cache.put('/app', fresh.clone()).catch(() => {});
        return fresh;
      } catch (e) {
        const cache = await caches.open(VER);
        const cached = await cache.match('/app');
        if (cached) return cached;
        return new Response(OFFLINE_HTML, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // الملفات الثابتة: الكاش أولًا مع تحديث في الخلفية
  if (isStatic(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(VER);
      const cached = (await cache.match(req)) || (url.search ? await cache.match(url.pathname) : undefined);
      const network = fetch(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      }).catch(() => null);
      return cached || (await network) || new Response('', { status: 504 });
    })());
    return;
  }

  event.respondWith(fetch(req).catch(() => caches.match(req).then((r) => r || new Response('', { status: 504 }))));
});

/* ---------- الإشعارات ---------- */
self.addEventListener('push', (event) => {
  let data = { title: 'ختمتي الشهرية', body: 'لا تنس قراءة وردك اليومي من القرآن', url: '/app' };
  try { if (event.data) data = Object.assign(data, event.data.json()); } catch (e) { /* keep defaults */ }
  const opts = {
    body: data.body,
    icon: '/logo-512.png',
    badge: '/logo-512.png',
    dir: 'rtl',
    lang: 'ar',
    data: { url: data.url || '/app', ask: data.ask || '', date: data.date || '', kind: data.kind || '' }
  };
  if (Array.isArray(data.actions) && data.actions.length) opts.actions = data.actions;
  event.waitUntil(self.registration.showNotification(data.title, opts)
    .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .then((list) => list.forEach((c) => c.postMessage({ type: 'push', at: Date.now(), kind: data.kind || '' }))));
});

self.addEventListener('notificationclick', (event) => {
  const note = event.notification;
  const info = note.data || {};
  const action = event.action || '';
  note.close();
  if (info.ask === 'yesterday' && (action === 'yes' || action === 'no')) {
    event.waitUntil((async () => {
      let ok = false;
      try {
        const res = await fetch('/api/baqara/answer', {
          method: 'POST', credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ answer: action, date: info.date || '' })
        });
        const j = await res.json().catch(() => null);
        ok = !!(j && j.ok);
      } catch (e) { ok = false; }
      try {
        await self.registration.showNotification('رحلتك مع سورة البقرة', {
          body: ok ? (action === 'yes' ? 'سجّلنا ورد الأمس، بارك الله فيك.' : 'سجّلنا اليوم فائتًا، ونبدأ من جديد بهمة.')
                   : 'لم نتمكن من تسجيل الإجابة، افتح التطبيق.',
          icon: '/logo-512.png', badge: '/logo-512.png', dir: 'rtl', lang: 'ar', data: { url: '/app#/baqara' }
        });
      } catch (e) { /* ignore */ }
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      list.forEach((c) => c.postMessage({ type: 'baqara-answer', answer: action }));
    })());
    return;
  }
  const url = info.url || '/app';
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => {
    for (const c of list) { if (c.url.includes(location.origin)) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});

/* ---------- تحضير التطبيق للعمل بدون إنترنت ---------- */
async function notifyClients(msg) {
  try {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    list.forEach((c) => c.postMessage(msg));
  } catch (e) { /* ignore */ }
}

async function precacheAll(force, src, tag) {
  let list = [];
  try {
    const res = await fetch(src || '/precache.json', { cache: 'no-store' });
    if (!res.ok) return;
    list = await res.json();
  } catch (e) { return; }
  if (!Array.isArray(list) || !list.length) return;
  const cache = await caches.open(VER);
  const queue = list.slice();
  const total = queue.length;
  let done = 0, failed = 0;
  const worker = async () => {
    while (queue.length) {
      const url = queue.shift();
      try {
        if (!force) {
          const has = await cache.match(url);
          if (has) { done++; continue; }
        }
        const res = await fetch(url, { cache: 'reload' });
        if (res && res.ok) await cache.put(url, res.clone()); else failed++;
      } catch (e) { failed++; }
      done++;
      if (done % 12 === 0 || done === total) notifyClients({ type: 'precache-progress', tag: tag || 'shell', done: done, total: total });
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  notifyClients({ type: 'precache-done', tag: tag || 'shell', total: total, failed: failed });
}

self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type === 'precache') event.waitUntil(precacheAll(!!d.force, '/precache.json', 'shell'));
  /* التنزيل الكامل (كل صفحات المصحف + بيانات السنوي) — يبدأ بس بعد تثبيت التطبيق */
  if (d.type === 'precache-full') event.waitUntil(precacheAll(false, '/precache-full.json', 'full'));
});
