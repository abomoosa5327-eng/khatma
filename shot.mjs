import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = '/workspace/khatma-repo/site';
const types = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.png':'image/png', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(root, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise(r => srv.listen(8765, r));

const me = { user: { id:'u1', name:'حسام فاوزي', username:'hossam', role:'user', gender:'male', created_at:'2026-10-01' }, reminders: [], telegram_configured: true, push_configured: false, bot_username: 'Khatm1tybot' };
const khatma = { khatma: { id:'k1', days_count:30, today_str:'2026-12-20', month_name:'رجب', hijri_year:1448, start_date:'2026-11-21', end_date:'2026-12-20' }, days: [], stats: { doneDays: 22, missedDays: 3, progress: 73, pagesDone: 441 } };
const history = { achievements: [{ id:'a1', kind:'daily', day_number:1, days_count:30, page_from:1, page_to:20, month_name:'رجب', hijri_date:'1448-07-01', greg_date:'2026-11-21' }], khatmas: [{ id:'k1', month_name:'رجب', hijri_year:1448, days_count:30, start_date:'2026-11-21', end_date:'2026-12-20' }] };
const sanawi = { ok:true, started:true, days_done: 128, total_days: 365, read_count: 96 };
const baqara = { ok:true, started:true, total: 34, streak: 6, best_streak: 11, today_done:true, current:{day:34,title:'الحافظ',kind:'gold'}, next:{day:35}, station:{day:40,title:'المتدبر',from:30,pct:80,days_left:6}, stages:[], journey:[], titles:[], miss:{date:'2026-12-10',count:2}, ask:null, reminders:{time_local:'10:00',enabled:true} };
const kahf = { ok:true, today:'2026-12-20', weekday:6, open:true, friday_key:'2026-12-18', total: 9, streak: 3, done_this_week:true, letters:6480, hasanat:64800, pages:12, reads:[], titles:[] };
const salawat = { ok:true, n: 340 };
const routes = { '/api/me': me, '/api/khatma': khatma, '/api/history': history, '/api/sanawi': sanawi, '/api/baqara': baqara, '/api/kahf': kahf, '/api/kahf/salawat': salawat };

const browser = await chromium.launch();
for (const w of [360, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, locale: 'ar', isMobile: true, hasTouch: true });
  await ctx.route('**/sw.js', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    const body = routes[p];
    route.fulfill({ status: body ? 200 : 200, contentType: 'application/json', body: JSON.stringify(body || { ok: true }) });
  });
  const appSrc = fs.readFileSync(path.join(root,'app.js'),'utf8');
  const mm = appSrc.match(/const MOTIVATION = \[([\s\S]*?)\n\];/);
  const arr = eval('[' + mm[1] + ']');
  let longest = 0; arr.forEach((x,i) => { if (x.length > arr[longest].length) longest = i; });
  const forced = (longest + 0.5) / arr.length;
  await ctx.addInitScript(`Math.random = function(){ return ${forced}; }; try{ localStorage.setItem('kh_motiv_last',''); }catch(e){}`);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0,200) + ' @' + JSON.stringify(m.location())); });
  await page.goto('http://localhost:8765/index.html#/history', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2200);
  const info = await page.evaluate(() => {
    const t = document.querySelector('.motiv-t');
    const c = document.querySelector('.motiv-card');
    return {
      cards: document.querySelectorAll('.hx-card').length,
      big: document.querySelectorAll('.hx-big-c').length,
      motiv: document.querySelectorAll('.motiv-card').length,
      motivLen: t ? t.textContent.length : 0,
      motivH: c ? Math.round(c.getBoundingClientRect().height) : 0,
      clipped: t ? (t.scrollHeight > t.clientHeight + 1) : null,
      textW: t ? Math.round(t.getBoundingClientRect().width) : 0,
      h: document.body.scrollHeight
    };
  });
  await page.screenshot({ path: `/downloads/history-${w}.png`, fullPage: true });
  console.log(w, JSON.stringify(info)); errs.slice(0,2).forEach(e => console.log('ERR:', e));
  await ctx.close();
}
await browser.close();
srv.close();
