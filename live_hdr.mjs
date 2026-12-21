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
await p.waitForTimeout(1200);
await p.goto(BASE + '/#/wird', { waitUntil:'networkidle' });
await p.waitForTimeout(1200);
// الوضع الافتراضي: مصحف المدينة
const read = () => p.evaluate(() => {
  const s = document.querySelector('#wsub');
  const l1 = document.querySelector('.wsub-l1'), l2 = document.querySelector('.wsub-l2');
  const rects = [l1,l2].map(e => e ? Math.round(e.getBoundingClientRect().top) : null);
  return {
    text: s ? s.innerText.replace(/\n/g,' | ') : null,
    lines: rects,
    stacked: rects[0] !== null && rects[1] !== null ? rects[1] > rects[0] : null,
    swap: (document.querySelector('#swapmus')||{}).textContent,
    overflow: document.documentElement.scrollWidth - window.innerWidth
  };
});
const out = {};
await p.setViewportSize({width:390,height:900}); await p.waitForTimeout(500);
await p.screenshot({ path:'/downloads/hdr-madinah-390.png' });
out.madinah390 = await read();
await p.click('#swapmus'); await p.waitForTimeout(1600);
await p.screenshot({ path:'/downloads/hdr-qiyam-390.png' });
out.qiyam390 = await read();
await p.setViewportSize({width:360,height:900}); await p.waitForTimeout(700);
await p.screenshot({ path:'/downloads/hdr-qiyam-360.png' });
out.qiyam360 = await read();
await p.setViewportSize({width:320,height:900}); await p.waitForTimeout(700);
await p.screenshot({ path:'/downloads/hdr-qiyam-320.png' });
out.qiyam320 = await read();
await p.setViewportSize({width:1024,height:900}); await p.waitForTimeout(700);
await p.screenshot({ path:'/downloads/hdr-qiyam-1024.png' });
out.qiyam1024 = await read();
out.jsErrors = errs;
console.log(JSON.stringify(out, null, 1));
await b.close();
