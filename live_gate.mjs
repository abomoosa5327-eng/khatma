import { chromium } from 'playwright';

const BASE = 'https://khatma.islamic1.workers.dev';
const b = await chromium.launch();

async function run(label, standalone) {
  const ctx = await b.newContext({ viewport:{width:390,height:900}, locale:'ar', isMobile:true, hasTouch:true });
  const p = await ctx.newPage();
  const reqs = [];
  p.on('request', r => reqs.push(r.url()));
  if (standalone) await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) { window.navigator.standalone = true; } });
  await p.goto(BASE + '/', { waitUntil:'load' });
  await p.waitForTimeout(standalone ? 4500 : 9000);
  const caches = await p.evaluate(async () => {
    const out = [];
    const keys = await caches.keys();
    for (const k of keys) { const c = await caches.open(k); const r = await c.keys(); out.push({ name: k, entries: r.length, sample: r.slice(0,3).map(x => x.url.replace(location.origin,'')) }); }
    return { keys, out, flags: { shell: localStorage.getItem('khatma_precache_v2'), full: localStorage.getItem('khatma_precache_full_v1') }, standalone: (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true };
  }).catch(e => ({ error: String(e) }));
  const mushafMad = reqs.filter(u => u.includes('/mushaf-mad/')).length;
  const mushaf = reqs.filter(u => /\/mushaf\//.test(u)).length;
  const total = reqs.length;
  await ctx.close();
  return { label, standaloneRequested: !!standalone, mushafMadRequests: mushafMad, mushafRequests: mushaf, totalRequests: total, cache: caches };
}

const a = await run('first visit, normal browser (no install)', false);
const bres = await run('standalone (installed) context', true);
console.log(JSON.stringify({ firstVisit: a, installed: bres }, null, 1));
await b.close();
