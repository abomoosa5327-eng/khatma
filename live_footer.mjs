import { chromium } from 'playwright';
const BASE = 'https://khatma.islamic1.workers.dev';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:900}, deviceScaleFactor:2, locale:'ar', isMobile:true, hasTouch:true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0,140)));
const bad = []; p.on('response', r => { if (r.status() >= 400) bad.push(r.status()+' '+r.url().replace(BASE,'')); });
await p.goto(BASE + '/', { waitUntil:'networkidle' });
await p.waitForTimeout(2000);
const out = {};
out.url = p.url();
const info = () => p.evaluate(() => {
  const row = document.querySelector('.sister-row');
  const as = [...document.querySelectorAll('.sister')];
  const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top + scrollY), left: Math.round(r.left) }; };
  return {
    count: as.length,
    cards: as.map(a => ({ href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'), name: a.querySelector('.sister-n').textContent, ic: box(a.querySelector('.sister-ic')), img: box(a.querySelector('img')), nat: (() => { const i = a.querySelector('img'); return { w: i.naturalWidth, h: i.naturalHeight, ok: i.complete && i.naturalWidth > 0 }; })() })),
    rowBox: box(row),
    sameSize: as.length === 2 && Math.abs(box(as[0].querySelector('.sister-ic')).w - box(as[1].querySelector('.sister-ic')).w) <= 1 && Math.abs(box(as[0].querySelector('.sister-ic')).h - box(as[1].querySelector('.sister-ic')).h) <= 1,
    oneRow: as.length === 2 && Math.abs(box(as[0]).top - box(as[1]).top) <= 1,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    scrollH: document.documentElement.scrollHeight
  };
});
out.w390 = await info();
await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await p.waitForTimeout(600);
await p.screenshot({ path:'/downloads/footer-390.png' });
// تكبير على الشعارين فقط
const el = await p.$('.sister-row');
if (el) await el.screenshot({ path:'/downloads/footer-logos-390.png' });
for (const w of [360, 320]) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.waitForTimeout(700);
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await p.waitForTimeout(400);
  out['w' + w] = await info();
  await p.screenshot({ path: `/downloads/footer-${w}.png` });
}
out.jsErrors = errs; out.http4xx = bad;
console.log(JSON.stringify(out, null, 1));
await b.close();
