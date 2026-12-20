import { chromium } from 'playwright';
import fs from 'fs';
import { spawn } from 'child_process';
const html=`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/styles.css">
<style>body{background:#fff;margin:0;padding:14px}
.box{border:1px solid #dbe3ec;border-radius:12px;padding:10px 12px;margin:0 0 12px}
.lbl{font:700 11px/1.4 system-ui;color:#7a8b9c;margin-bottom:6px}
.u{font-family:var(--font-ui);font-size:17px}
.k{font-family:var(--font-kufi);font-size:17px;font-weight:800}
.ctrl{font-family:'Cairo';font-size:17px}
</style></head><body>
<div class="box"><div class="lbl">قبل (Cairo بس)</div><div class="ctrl">من جوامع دعاء النبي ﷺ</div></div>
<div class="box"><div class="lbl">بعد (PD + Cairo)</div><div class="u">من جوامع دعاء النبي ﷺ</div></div>
<div class="box"><div class="lbl">بعد (PD + Cairo Bold / عناوين)</div><div class="k">من جوامع دعاء النبي ﷺ</div></div>
<div class="box"><div class="lbl">داخل جملة</div><div class="u">قال رسول الله ﷺ: «الدعاء مخ العبادة»، ومرافقة محمد ﷺ في أعلى الجنة.</div></div>
</body></html>`;
fs.writeFileSync('site/_pd.html',html);
const srv=spawn('python3',['-m','http.server','8795','--directory','site'],{stdio:'ignore'});
await new Promise(r=>setTimeout(r,900));
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:600},deviceScaleFactor:2});
const pg=await ctx.newPage();
await pg.goto('http://127.0.0.1:8795/_pd.html',{waitUntil:'networkidle'});
await pg.evaluate(()=>document.fonts.ready);
await pg.waitForTimeout(400);
const m=await pg.evaluate(()=>{const el=document.querySelectorAll('.u')[0];const r=el.getBoundingClientRect();
 const w=[...document.querySelectorAll('.ctrl,.u,.k')].map(e=>Math.round(e.getBoundingClientRect().width));
 return {widths:w,fontLoaded:document.fonts.check('400 17px PD'),overflow:document.documentElement.scrollWidth>390};});
console.log(JSON.stringify(m));
await pg.screenshot({path:'/downloads/pd-glyph-390.png',fullPage:true});
await b.close();srv.kill();
