import { chromium } from 'playwright';
import fs from 'node:fs';

const PASS = fs.readFileSync('/home/sandbox/.vault/item-1ddc1f/password','utf8').trim();
const BASE = 'https://khatma.islamic1.workers.dev';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:900}, deviceScaleFactor:1, locale:'ar', isMobile:true, hasTouch:true });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0,160)));
const bad = [];
p.on('response', r => { const u = r.url(); if (r.status() >= 400 && !u.includes('/api/')) bad.push(r.status()+' '+u.replace(BASE,'')); });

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

const routes = ['/app','/wird','/history','/sanawi','/baqara','/baqara/read','/kahf','/settings','/table','/ajr','/welcome','/admin','/sanawi/day','/'];
const out = [];
for (const r of routes) {
  errs.length = 0; bad.length = 0;
  await p.goto(BASE + '/#' + r, { waitUntil:'networkidle' }).catch(()=>{});
  await p.waitForTimeout(1600);
  const info = await p.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')].map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 }));
    const btns = [...document.querySelectorAll('button, a.btn, a.btn-wa')].filter(e => e.offsetParent !== null).map(e => (e.textContent || '').trim().slice(0,28)).filter(Boolean);
    return {
      hash: location.hash,
      h1: (document.querySelector('h1') || {}).textContent || null,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      imgs: imgs.length, brokenImgs: imgs.filter(i => !i.ok).map(i => i.src),
      buttons: btns,
      bodyLen: document.body.innerText.trim().length
    };
  });
  out.push({ route: r, ...info, jsErr: [...new Set(errs)], http4xx: [...new Set(bad)] });
  await p.screenshot({ path: '/downloads/audit' + r.replace(/\//g,'_') + '.png', fullPage:false });
}
console.log(JSON.stringify(out, null, 1));
await b.close();
