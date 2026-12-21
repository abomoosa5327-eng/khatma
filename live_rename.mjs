import { chromium } from 'playwright';
import fs from 'node:fs';

const PASS = fs.readFileSync('/home/sandbox/.vault/item-1ddc1f/password','utf8').trim();
const BASE = 'https://khatma.islamic1.workers.dev';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:900}, deviceScaleFactor:2, locale:'ar', isMobile:true, hasTouch:true });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e)));
await p.goto(BASE + '/login', { waitUntil:'networkidle' });
if (await p.$('#wtg')) {
  await p.fill('#wname', 'حسام فوزي');
  await p.fill('#wtg', 'qa_lataif_ui');
  await p.fill('#wpass', PASS);
  await p.evaluate(() => {
    const g = document.querySelector('input[name="wgender"][value="male"]');
    if (g) { g.checked = true; g.dispatchEvent(new Event('change', { bubbles:true })); }
  });
  await p.click('#wsave');
  await p.waitForFunction(() => location.hash.includes('/app') || location.hash.includes('/wird'), null, {timeout:30000}).catch(()=>{});
}
await p.waitForTimeout(1500);
console.log('after login url:', p.url());

const report = {};
async function shot(name){
  await p.waitForSelector('#mpage', {timeout:20000});
  await p.waitForFunction(() => { const i = document.querySelector('#mpage'); return i && i.complete && i.naturalWidth > 0; }, null, {timeout:25000}).catch(()=>{});
  await p.waitForTimeout(900);
  await p.screenshot({ path:'/downloads/'+name, fullPage:false });
  return p.evaluate(() => {
    const i = document.querySelector('#mpage');
    const sub = document.querySelector('#wsub') || document.querySelector('#bqSub');
    const sw = document.querySelector('#swapmus') || document.querySelector('#bqSwap');
    return {
      sub: sub ? sub.textContent.trim() : null,
      swap: sw ? sw.textContent.trim() : null,
      img: i ? { src: i.getAttribute('src'), nw: i.naturalWidth, nh: i.naturalHeight } : null,
      overflow: document.documentElement.scrollWidth - window.innerWidth
    };
  });
}

await p.goto(BASE + '/#/wird', { waitUntil:'networkidle' });
await p.waitForTimeout(1200);
report.wird_madinah = await shot('rename2-wird-madinah-390.png');

await p.click('#swapmus');
await p.waitForTimeout(1500);
report.wird_mohfiz = await shot('rename2-wird-qiyam-390.png');
await p.setViewportSize({width:360,height:900}); await p.waitForTimeout(600); await p.screenshot({path:'/downloads/rename2-wird-qiyam-360.png'}); await p.setViewportSize({width:390,height:900}); await p.waitForTimeout(400);

await p.goto(BASE + '/#/baqara/read', { waitUntil:'networkidle' });
await p.waitForTimeout(1500);
report.reader_madinah = await shot('rename2-reader-madinah-390.png');

await p.click('#bqSwap');
await p.waitForTimeout(1500);
report.reader_mohfiz = await shot('rename2-reader-qiyam-390.png');

report.jsErrors = errs;
console.log(JSON.stringify(report, null, 1));
await b.close();
