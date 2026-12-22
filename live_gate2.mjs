import { chromium } from 'playwright';
const BASE = 'https://khatma.islamic1.workers.dev';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:900}, locale:'ar', isMobile:true, hasTouch:true });
const p = await ctx.newPage();
await p.goto(BASE + '/', { waitUntil:'load' });
await p.waitForTimeout(20000);
const r = await p.evaluate(async () => {
  const keys = await caches.keys();
  const out = {};
  let bytes = 0;
  for (const k of keys) {
    const c = await caches.open(k);
    const reqs = await c.keys();
    const groups = {};
    for (const q of reqs) {
      const u = new URL(q.url); const pre = '/' + (u.pathname.split('/')[1] || '');
      groups[pre] = (groups[pre] || 0) + 1;
      const res = await c.match(q);
      if (res) { const buf = await res.clone().arrayBuffer(); bytes += buf.byteLength; }
    }
    out[k] = { total: reqs.length, groups };
  }
  return { caches: out, bytes, mb: +(bytes/1048576).toFixed(2), full: localStorage.getItem('khatma_precache_full_v1'), shell: localStorage.getItem('khatma_precache_v2') };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
