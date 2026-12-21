import { chromium } from 'playwright';
import { spawn } from 'child_process';
const srv=spawn('python3',['-m','http.server','8813','--directory','site'],{stdio:'ignore'});
await new Promise(r=>setTimeout(r,900));
const b=await chromium.launch();
const longName='a'.repeat(26)+' 2'; // 28 chars, near the 32 cap
const results=[];
for(const w of [320,360,390,430]){
  const ctx=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2});
  await ctx.route('**/api/**',async route=>{
    const u=route.request().url(); let body=null; try{body=route.request().postDataJSON();}catch(e){}
    if(u.includes('/api/me')) return route.fulfill({status:401,contentType:'application/json',body:'{"ok":false}'});
    if(u.includes('/api/auth/enter')) return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({ok:false,error:'x',code:'username_taken',suggestion:longName})});
    return route.fulfill({status:200,contentType:'application/json',body:'{}'});
  });
  const pg=await ctx.newPage();
  await pg.goto('http://127.0.0.1:8813/index.html',{waitUntil:'networkidle'});
  await pg.waitForSelector('#wname');
  await pg.fill('#wname','فحص'); await pg.fill('#wtg','aaaa'); 
  await pg.evaluate(()=>{const r=document.querySelector('input[name="wgender"][value="male"]');r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));});
  await pg.fill('#wpass','password123'); await pg.click('#wsave'); await pg.waitForTimeout(900);
  const m=await pg.evaluate(()=>{
    const mo=document.querySelector('.modal'); if(!mo) return {missing:true};
    const box=mo.getBoundingClientRect();
    const btns=[...mo.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {t:b.textContent.trim(),x:Math.round(r.x),w:Math.round(r.width),overflowsText:b.scrollWidth-b.clientWidth>1};});
    const name=mo.querySelector('[dir="ltr"]').getBoundingClientRect();
    const overlap=btns.length>1 ? (btns[0].x+btns[0].w>btns[1].x && btns[1].x+btns[1].w>btns[0].x) : false;
    return {modalW:Math.round(box.width),left:Math.round(box.x),right:Math.round(box.right),vp:window.innerWidth,
      nameInside:name.right<=box.right+1&&name.left>=box.x-1,btns,overlap,docOverflow:document.documentElement.scrollWidth>window.innerWidth};
  });
  results.push({w,...m});
  await pg.screenshot({path:`/downloads/modal-${w}.png`});
  await ctx.close();
}
console.log(JSON.stringify(results,null,1));
await b.close();srv.kill();
