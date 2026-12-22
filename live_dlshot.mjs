import { chromium } from 'playwright';
import fs from 'node:fs';
const PASS = fs.readFileSync('/home/sandbox/.vault/item-1ddc1f/password','utf8').trim();
const BASE = 'https://khatma.islamic1.workers.dev';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:900}, deviceScaleFactor:2, locale:'ar', isMobile:true, hasTouch:true });
const p = await ctx.newPage();
await p.goto(BASE + '/login', { waitUntil:'networkidle' });
if (await p.$('#wtg')) {
  await p.fill('#wname', 'حسام فوزي');
  await p.fill('#wtg', 'qa_lataif_ui');
  await p.fill('#wpass', PASS);
  await p.evaluate(() => { const g = document.querySelector('input[name="wgender"][value="male"]'); if (g) { g.checked = true; g.dispatchEvent(new Event('change',{bubbles:true})); } });
  await p.click('#wsave');
  await p.waitForFunction(() => location.hash.includes('/app') || location.hash.includes('/wird'), null, {timeout:30000}).catch(()=>{});
}
await p.goto(BASE + '/#/wird', { waitUntil:'networkidle' });
await p.waitForTimeout(2500);
const fire = (d) => p.evaluate((x) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: x })), d);
await fire({ type:'precache-progress', tag:'full', done: 226, total: 665 });
await p.waitForTimeout(700);
await p.screenshot({ path:'/downloads/dlbar-reader-390.png' });
const m = await p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom) }; };
  const bar = r('.dl-bar');
  const hit = (a, c) => a && c && !(a.b <= c.t || a.t >= c.b);
  return { bar, zoom: r('.wird-zoom'), nav: r('.wird-bar'),
    overlaps: ['wird-zoom','wird-bar','#mpage','#next','#prev'].filter(s => hit(bar, r(s))),
    text: (document.querySelector('.dl-bar')||{}).innerText };
});
console.log(JSON.stringify(m));
await b.close();
