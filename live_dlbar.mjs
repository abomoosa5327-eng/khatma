import { chromium } from 'playwright';
import fs from 'node:fs';

const PASS = fs.readFileSync('/home/sandbox/.vault/item-1ddc1f/password','utf8').trim();
const BASE = 'https://khatma.islamic1.workers.dev';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:900}, deviceScaleFactor:2, locale:'ar', isMobile:true, hasTouch:true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0,120)));
await p.goto(BASE + '/login', { waitUntil:'networkidle' });
if (await p.$('#wtg')) {
  await p.fill('#wname', 'حسام فوزي');
  await p.fill('#wtg', 'qa_lataif_ui');
  await p.fill('#wpass', PASS);
  await p.evaluate(() => { const g = document.querySelector('input[name="wgender"][value="male"]'); if (g) { g.checked = true; g.dispatchEvent(new Event('change',{bubbles:true})); } });
  await p.click('#wsave');
  await p.waitForFunction(() => location.hash.includes('/app') || location.hash.includes('/wird'), null, {timeout:30000}).catch(()=>{});
}
await p.waitForTimeout(1500);

const fire = (data) => p.evaluate((d) => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: d }));
}, data);

const measure = () => p.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
  const bar = r('.dl-bar');
  const barTxt = (document.querySelector('.dl-bar') || {}).innerText || null;
  const targets = { zoom: r('.wird-zoom'), nav: r('.wird-bar'), next: r('#next'), prev: r('#prev') };
  const hit = (a, c) => a && c && !(a.bottom <= c.top || a.top >= c.bottom || a.right <= c.left || a.left >= c.right);
  const overlaps = Object.entries(targets).filter(([k, v]) => hit(bar, v)).map(([k]) => k);
  return { bar, barTxt, targets, overlaps, overflow: document.documentElement.scrollWidth - window.innerWidth };
});

const out = {};
for (const w of [390, 360, 320]) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.goto(BASE + '/#/wird', { waitUntil:'networkidle' });
  await p.waitForTimeout(1200);
  await fire({ type:'precache-progress', tag:'full', done: 180, total: 665 });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `/downloads/dlbar-${w}.png` });
  out['w' + w] = await measure();
  await fire({ type:'precache-done', tag:'full' });
  await p.waitForTimeout(700);
  out['w' + w + '_done'] = await measure();
  await p.waitForTimeout(2600);
  out['w' + w + '_gone'] = await measure();
}
out.jsErrors = errs;
console.log(JSON.stringify(out, null, 1));
await b.close();
