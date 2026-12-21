/* ختمتي الشهرية — واجهة التطبيق */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
let LATIN = false;               /* بطاقة الجروب/البوت: أرقام لاتينية */
/* أرقام الموقع كلها لاتينية (طلب حسام): مفيش أرقام عربية-هندية في أي نص مولّد */
const ar = (n) => (n === null || n === undefined || n === '') ? '' : (/^-?\d+(\.\d+)?$/.test(String(n)) ? String(Number(n)) : String(n));
const arf = (n) => Number(n).toLocaleString('en-US');
const LRM = '\u200e', RLM = '\u200f';
// يمنع انقلاب الأرقام في الرسم على الكانفس (bidi)
const bidi = (str) => RLM + String(str).replace(/([0-9\u0660-\u0669]+)/g, LRM + '$1' + LRM) + RLM;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = { me: null, data: null, config: { google: false, telegram: false, push: false, bot: null }, admin: null };

/* --------------- إعداد الاتصال بالخادم ---------------
   لو الموقع مرفوع على استضافة ستاتيك مستقلة، اضبط apiBase في config.js
   على عنوان الخادم (الـworker) بدون شرطة أخيرة. لو الموقع والخادم على نفس
   النطاق اتركه فاضي. */
const KHATMA_CONFIG = window.KHATMA_CONFIG || {};
const API_BASE = String(KHATMA_CONFIG.apiBase || '').trim().replace(/\/+$/, '');
const apiUrl = (path) => API_BASE + '/api' + path;
const apiCreds = API_BASE ? 'include' : 'same-origin';

/* --------------- صوت التنبيه ----------------
   صوت واحد قصير يُشغَّل والتطبيق مفتوح في المتصفح فقط.
   لا يُشغَّل تلقائيًا عند فتح الصفحة أبدًا. */
const SOUND_URL = '/sounds/notify.mp3';
const SOUND_MUTE_KEY = 'khatma_sound_muted';
const soundMuted = () => { try { return localStorage.getItem(SOUND_MUTE_KEY) === '1'; } catch (e) { return false; } };
let __soundEl = null;
function soundEl() {
  if (!__soundEl) { try { __soundEl = new Audio(SOUND_URL); __soundEl.preload = 'auto'; } catch (e) { __soundEl = null; } }
  return __soundEl;
}
let __soundUnlocked = false;
function playNotifySound() {
  if (soundMuted()) return false;
  const el = soundEl();
  if (!el) return false;
  __soundUnlocked = true; // لا داعي لفتح القفل بعد تشغيل حقيقي
  try {
    el.currentTime = 0;
    const pr = el.play();
    if (pr && pr.catch) pr.catch(() => { /* المتصفح منع التشغيل قبل تفاعل المستخدم */ });
    return true;
  } catch (e) { return false; }
}
// فتح قفل الصوت مع أول تفاعل من المستخدم (شرط المتصفحات لتشغيل الصوت لاحقًا)
(function unlockSound() {
  const unlock = () => {
    if (__soundUnlocked) return; // اشتغل الصوت فعلًا، فلا نلمس العنصر
    const el = soundEl();
    if (!el) return;
    try {
      el.muted = true;
      const pr = el.play();
      const done = () => { try { el.pause(); el.currentTime = 0; } catch (e) {} el.muted = false; };
      if (pr && pr.then) pr.then(done).catch(() => { el.muted = false; });
      else done();
      __soundUnlocked = true;
    } catch (e) { el.muted = false; }
  };
  ['click', 'touchstart', 'keydown'].forEach((ev) => document.addEventListener(ev, unlock, { once: true, passive: true }));
})();

/* --------------- تخزين محلي (IndexedDB) عشان الموقع يشتغل بدون نت --------------- */
const LDB = (() => {
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; clearTimeout(tm); if (!v) dbp = null; res(v); };
      // لا يجوز أن تتوقف الصفحة على قاعدة بيانات محلية معطّلة: بعد مهلة نعمل بدون تخزين محلي
      const tm = setTimeout(() => finish(null), 2500);
      let rq;
      try { rq = indexedDB.open('khatma_local', 1); } catch (e) { return finish(null); }
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { autoIncrement: true });
      };
      rq.onsuccess = () => finish(rq.result);
      rq.onerror = () => finish(null);
      rq.onblocked = () => finish(null);
    });
    return dbp;
  }
  async function run(store, mode, fn) {
    const db = await open();
    if (!db) return null;
    return new Promise((res) => {
      let out = null;
      try {
        const t = db.transaction(store, mode);
        const s2 = t.objectStore(store);
        const rq = fn(s2);
        if (rq) rq.onsuccess = () => { out = rq.result; };
        t.oncomplete = () => res(out);
        t.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  return {
    get: (k) => run('kv', 'readonly', (st) => st.get(k)),
    set: (k, v) => run('kv', 'readwrite', (st) => st.put(v, k)),
    del: (k) => run('kv', 'readwrite', (st) => st.delete(k)),
    push: (op) => run('queue', 'readwrite', (st) => st.add(op)),
    all: () => run('queue', 'readonly', (st) => st.getAll()),
    clear: () => run('queue', 'readwrite', (st) => st.clear()),
    clearAll: async () => {
      await run('kv', 'readwrite', (st) => st.clear());
      await run('queue', 'readwrite', (st) => st.clear());
    }
  };
})();

async function drainQueue() {
  const ops = await LDB.all();
  if (!ops || !ops.length) return 0;
  await LDB.clear();
  let done = 0;
  for (const op of ops) {
    try { await api(op.path, { method: op.method, body: op.body }); done++; }
    catch (e) { if (e && e.offline) { await LDB.push(op); } }
  }
  return done;
}

async function api(path, { method = 'GET', body, blob } = {}) {
  const opts = { method, credentials: apiCreds, headers: {} };
  if (blob) { opts.body = blob; opts.headers['content-type'] = 'image/png'; }
  else if (body !== undefined) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  let res;
  try {
    res = await fetch(apiUrl(path), { ...opts, signal: ctl.signal });
  } catch (e) {
    // مفيش نت: نرجع آخر نسخة محفوظة على الجهاز، ونطابور أي عملية كتابة
    const cached = await LDB.get('api:' + path);
    if (cached) { S.offline = true; return cached; }
    if (method && method !== 'GET') {
      await LDB.push({ path, method, body, at: Date.now() });
      const off = new Error('لا يوجد اتصال بالإنترنت الآن. حُفظ وردك على جهازك، وسيُزامن عند عودة الاتصال.');
      off.offline = true;
      throw off;
    }
    throw new Error('تعذّر الوصول إلى الخادم. تحقّق من الاتصال ثم أعد المحاولة.');
  } finally { clearTimeout(timer); }
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  if (!res.ok) {
    // عامل الخدمة بيرد 503 "offline" لما مفيش نت: نرجع آخر نسخة محفوظة على الجهاز
    if (res.status === 503) {
      const cached = await LDB.get('api:' + path);
      if (cached) { S.offline = true; return cached; }
      if (method && method !== 'GET') {
        await LDB.push({ path, method, body, at: Date.now() });
        const off = new Error('لا يوجد اتصال بالإنترنت الآن. حُفظ وردك على جهازك، وسيُزامن عند عودة الاتصال.');
        off.offline = true;
        throw off;
      }
    }
    const e = new Error((data && data.error) || 'حدث خطأ'); e.status = res.status; e.data = data; throw e;
  }
  if (method === 'GET' && data) { S.offline = false; LDB.set('api:' + path, data); }
  return data;
}

function mushafFallback(el, pageLabel) {
  if (!el) return;
  const box = el.parentElement;
  if (!box || box.querySelector('.mpage-missing')) return;
  el.style.display = 'none';
  const d = document.createElement('div');
  d.className = 'mpage-missing';
  d.innerHTML = '<div class="mpage-missing-ic" aria-hidden="true">!</div>'
    + '<p><b>صفحة ' + esc(pageLabel) + ' مش متاحة في النسخة الحالية من المصحف</b></p>'
    + '<p class="muted">النسخة اللي على الموقع فيها جزء من صفحات المصحف بس، وبنستكمل الباقي. جرّب صفحة تانية من الأزرار تحت.</p>';
  box.appendChild(d);
}
function clearMushafFallback(el) {
  const box = el && el.parentElement;
  const old = box && box.querySelector('.mpage-missing');
  if (old) old.remove();
  if (el) el.style.display = '';
}
function toast(msg, kind = '') {
  const t = el(`<div class="toast ${kind}">${esc(msg)}</div>`);
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; setTimeout(() => t.remove(), 400); }, 3200);
}

let __installPrompt = null;
try {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); __installPrompt = e; });
} catch (e) { /* ignore */ }

function modal(html, opts = {}) {
  const root = $('#modal-root');
  const cls = opts.sheet ? 'modal modal-sheet' : 'modal';
  const bg = el(`<div class="modal-bg"><div class="${cls}">${html}</div></div>`);
  root.appendChild(bg);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    bg.remove();
    if (opts.onClose) { try { opts.onClose(); } catch (e) { /* ignore */ } }
  };
  bg.addEventListener('click', (e) => { if (e.target === bg && !opts.locked) close(); });
  return { close, el: bg };
}

function confirmDialog(title, text, okLabel = 'تأكيد') {
  return new Promise((resolve) => {
    const m = modal(`<h3>${esc(title)}</h3><p>${esc(text)}</p>
      <div class="row" style="justify-content:flex-end;margin-top:16px">
        <button class="btn btn-ghost" data-x>إلغاء</button>
        <button class="btn btn-danger" data-ok>${esc(okLabel)}</button>
      </div>`);
    m.el.querySelector('[data-x]').onclick = () => { m.close(); resolve(false); };
    m.el.querySelector('[data-ok]').onclick = () => { m.close(); resolve(true); };
  });
}

function confetti() {
  const colors = ['#c9a227', '#12a3a3', '#0e5fa8', '#1f7a3d', '#e6c766'];
  for (let i = 0; i < 40; i++) {
    const c = el(`<div class="confetti" style="left:${Math.random() * 100}vw;top:${Math.random() * 20}vh;background:${colors[i % colors.length]};animation-delay:${Math.random() * .3}s"></div>`);
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 2200);
  }
}

/* ---------------------------------- router --------------------------------- */
const VIEWS = {};

function go(path) { location.hash = '#' + path; }

function renderNav() {
  const nav = $('#nav');
  const h = location.hash.replace(/^#/, '') || '/';
  const link = (to, label, key) => `<a href="#${to}" class="${h === to ? 'active' : ''}">${label}</a>`;
  if (!S.me) { nav.innerHTML = ''; return; }
  nav.innerHTML = link('/wird', 'الورد اليومي') + link('/sanawi', 'الختمة السنوية') + link('/ajr', 'الأجور') + link('/history', 'السجلات') + link('/settings', 'الإعدادات')
    + (S.me && S.me.role === 'admin' ? link('/admin', 'لوحة الإدارة') : '');
}

function bindMenu() {
  const btn = $('#menuBtn'), nav = $('#nav');
  if (!btn || !nav) return;
  btn.onclick = () => {
    const open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');
  }));
}

async function route() {
  const raw = location.hash.replace(/^#/, '') || '/';
  let [path, qs] = raw.split('?');
  const query = new URLSearchParams(qs || '');
  // أي نافذة مفتوحة تُغلق عند الانتقال، فلا تبقى عالقة فوق صفحة أخرى
  const mr = document.getElementById('modal-root');
  if (mr && mr.firstChild) mr.innerHTML = '';
  document.body.classList.toggle('sn-mode', path.indexOf('/sanawi') === 0);
  renderNav();
  bindMenu();
  window.scrollTo({ top: 0, left: 0 });
  document.documentElement.scrollLeft = 0;
  document.body.scrollLeft = 0;
  const view = $('#view');
  // صفحات مسموحة للزائر غير المسجل: الترحيب، الصفحة التعريفية، الدخول، التسجيل
  const PUBLIC_PATHS = ['/welcome', '/login', '/register', '/forgot', '/reset'];
  if (!S.me && !PUBLIC_PATHS.includes(path)) {
    path = '/welcome';
    try { history.replaceState(null, '', '#/welcome'); } catch (e) { /* ignore */ }
  }
  if (S.me && (path === '/' || path === '/login' || path === '/register')) {
    path = '/app';
    try { history.replaceState(null, '', '#/app'); } catch (e) { /* ignore */ }
  }
  if (!VIEWS[path] && S.me) {
    path = '/app';
    try { history.replaceState(null, '', '#/app'); } catch (e) { /* ignore */ }
  }
  const fn = VIEWS[path] || VIEWS['/'];
  const box = document.createElement('div');
  box.className = 'wrap section';
  box.innerHTML = `<div role="status" aria-busy="true" aria-live="polite"><span class="sr-only">جارٍ التحميل…</span>
    <div class="skeleton" style="width:40%;height:26px;margin-bottom:14px"></div>
    <div class="skeleton" style="width:100%;height:120px"></div></div>`;
  view.innerHTML = '';
  view.appendChild(box);
  try { await fn(box, query); } catch (e) {
    box.innerHTML = `<div class="card"><div class="err">${esc(e.message)}</div>
      <div class="row" style="gap:10px"><button class="btn btn-primary" id="retry">حاول مرة أخرى</button><a class="btn btn-ghost" href="#/">رجوع</a></div></div>`;
    const rb = box.querySelector('#retry');
    if (rb) rb.onclick = () => { rb.disabled = true; route(); };
  }
}

window.addEventListener('hashchange', route);

/* --------------------------------- landing -------------------------------- */

/* ---------------------- الختمة السنوية التدبرية ---------------------- */
const SN = { days: null, cache: {}, state: null, day: null, pauses: [], i: 0, read: new Set() };
const enNum = (n) => Number(n || 0).toLocaleString('en-US');

async function snDays() {
  if (SN.days) return SN.days;
  const r = await fetch('/data/sanawi/days.json?v=3');
  SN.days = await r.json();
  return SN.days;
}
async function snChunk(file) {
  if (SN.cache[file]) return SN.cache[file];
  const r = await fetch('/data/sanawi/' + file + '?v=3');
  const j = await r.json();
  SN.cache[file] = j;
  return j;
}
async function snDayPauses(dayIndex, totalDays) {
  const d = await snDays();
  const table = totalDays === 366 ? d.y366 : d.y365;
  const bounds = table[Math.min(Math.max(dayIndex, 1), table.length) - 1];
  const start = bounds[0], end = bounds[1];
  const months = d.months || [];
  const out = [];
  for (const m of months) {
    if (m[1] <= start || m[0] >= end) continue;
    const chunk = await snChunk(m[2]);
    out.push(...chunk.slice(Math.max(start, m[0]) - m[0], Math.min(end, m[1]) - m[0]));
  }
  return out;
}
function snSource() {
  return `<div class="sn-src">المصدر: <b>القرآن تدبر وعمل</b> · <a href="https://altadabbur.com" target="_blank" rel="noopener noreferrer">altadabbur.com</a></div>`;
}

VIEWS['/sanawi'] = async (view) => {
  view.innerHTML = `<div class="center" style="padding:40px 0;color:var(--muted)">جارٍ التحميل…</div>`;
  let st;
  try { st = await api('/sanawi?tz=' + encodeURIComponent(tzGuess())); }
  catch (e) { view.innerHTML = `<div class="card center" style="padding:26px">${esc(e.message || 'تعذّر التحميل')}</div>`; return; }
  SN.state = st;
  if (!st.started) {
    view.innerHTML = `<div class="sn-wrap">
      <div class="sn-hero">
        <span class="sn-chip">القرآن تدبر وعمل</span>
        <h1 class="sn-h1">الختمة السنوية التدبرية</h1>
        <p class="sn-lead">${enNum(st.total || 4223)} وقفة تدبرية موزّعة على أيام ختمتك، بترتيب المصحف: الآية، ثم الوقفة، ثم السؤال والمرجع.</p>
        <button class="sn-cta" id="snStart">ابدأ الختمة الآن</button>
        <p class="sn-fine">تبدأ من اليوم الأول، وتتقدّم يومًا بعد يوم كلما أتممت وقفات اليوم. وتقدّمك محفوظ في حسابك.</p>
      </div>
      ${snSource()}
    </div>`;
    $('#snStart').onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'جارٍ البدء…';
      try { await api('/sanawi/start?tz=' + encodeURIComponent(tzGuess()), { method: 'POST', body: {} }); toast('بدأت ختمتك السنوية'); route(); }
      catch (err) { b.disabled = false; b.textContent = 'ابدأ الختمة الآن'; toast(err.message || 'تعذّر البدء'); }
    };
    return;
  }
  const pauses = await snDayPauses(st.day_index, st.total_days);
  SN.day = st; SN.pauses = pauses;
  const doneToday = (st.today_read || []).filter((id) => pauses.some((p) => p.id === id)).length;
  const pct = Math.min(100, (st.read_count / (st.total || 4223)) * 100);
  const pctTxt = pct < 10 ? pct.toFixed(1) : String(Math.round(pct));
  view.innerHTML = `<div class="sn-wrap">
    <div class="sn-hero">
      <span class="sn-chip">القرآن تدبر وعمل</span>
      <h1 class="sn-h1">الختمة السنوية التدبرية</h1>
      <div class="sn-ringrow">
        <div class="sn-ring"><div><b>${enNum(st.day_index)}</b><span>من ${enNum(st.total_days)}</span></div></div>
        <div class="sn-today">
          <span>تدبرات اليوم</span>
          <b>${enNum(pauses.length)} وقفة</b>
          <small>${doneToday ? 'أتممت ' + enNum(doneToday) + ' منها' : 'نحو 5 دقائق'}</small>
        </div>
      </div>
      <button class="sn-cta" id="snGo">${doneToday >= pauses.length ? 'راجع تدبرات اليوم' : (doneToday ? 'أكمل تدبرات اليوم' : 'ابدأ تدبرات اليوم')}</button>
      ${doneToday >= pauses.length ? '<button class="sn-ghost" id="snRestart">ابدأ المراجعة من الأول</button>' : ''}
    </div>
    <div class="sn-card">
      <div class="sn-row"><b>تقدّمك في المشروع</b><span class="sn-pct">${enNum(pctTxt)}%</span></div>
      <div class="sn-bar"><i style="width:${pct.toFixed(2)}%"></i></div>
      <div class="sn-row sn-small"><span>${enNum(st.read_count)} وقفة مقروءة</span><span>من ${enNum(st.total || 4223)}</span></div>
    </div>
    <div class="sn-card">
      <div class="sn-row"><b>أيام أتممتها</b><span class="sn-pct">${enNum(st.days_done || 0)}</span></div>
      <div class="sn-row sn-small"><span>يُحسب اليوم بعد إتمام كل وقفاته.</span></div>
    </div>
    ${snSource()}
  </div>`;
  $('#snGo').onclick = () => go(doneToday >= pauses.length ? '/sanawi/day?review=1' : '/sanawi/day');
  if ($('#snRestart')) $('#snRestart').onclick = () => go('/sanawi/day?review=1');
};

VIEWS['/sanawi/day'] = async (view) => {
  view.innerHTML = `<div class="center" style="padding:40px 0;color:var(--muted)">جارٍ التحميل…</div>`;
  let st;
  try { st = await api('/sanawi?tz=' + encodeURIComponent(tzGuess())); }
  catch (e) { view.innerHTML = `<div class="card center" style="padding:26px">${esc(e.message || 'تعذّر التحميل')}</div>`; return; }
  if (!st.started) { go('/sanawi'); return; }
  const pauses = await snDayPauses(st.day_index, st.total_days);
  SN.state = st; SN.day = st; SN.pauses = pauses; SN.dayNo = st.day_index;
  SN.read = new Set((st.today_read || []).filter((id) => pauses.some((p) => p.id === id)));
  const review = /[?&]review=1/.test(location.hash);
  SN.review = review;
  const firstUnread = pauses.findIndex((p) => !SN.read.has(p.id));
  if (!review && firstUnread < 0) { snFinish(view); return; }
  SN.i = review ? 0 : (firstUnread < 0 ? 0 : firstUnread);
  snItem(view);
};

function snItem(view) {
  const st = SN.state, pauses = SN.pauses, p = pauses[SN.i];
  const done = SN.read.size;
  const segs = pauses.map((x, k) => `<i class="${SN.read.has(x.id) ? 'on' : ''}${k === SN.i ? ' cur' : ''}"></i>`).join('');
  view.innerHTML = `<div class="sn-wrap">
    <div class="sn-top">
      <button class="sn-back" id="snBack" aria-label="رجوع">‹</button>
      <div><b>اليوم ${enNum(st.day_index)} من ${enNum(st.total_days)}</b><span>${esc(p.s)} · الجزء ${enNum(p.j)}</span></div>
      <span class="sn-count" dir="ltr">${SN.i + 1} / ${pauses.length}</span>
    </div>
    <div class="sn-segs">${segs}</div>
    <div class="sn-ayah">
      <p>${esc(p.a1 || p.ay || '')}</p>
      <div class="sn-tags"><span>${esc(p.s)} · ${enNum(p.af)}${p.at && p.at !== p.af ? '–' + enNum(p.at) : ''}</span><span>الصفحة ${enNum(p.p)} · الجزء ${enNum(p.j)}</span></div>
    </div>
    <div class="sn-pause">
      <div class="sn-plabel"><i></i>وقفة تدبرية</div>
      <p>${esc(p.t)}</p>
      ${p.r ? `<div class="sn-ref">المرجع: ${esc(p.r)}</div>` : ''}
    </div>
    ${p.q ? `<div class="sn-q"><b>سؤال تدبري</b><p>${esc(p.q)}</p></div>` : ''}
    ${snSource()}
    <div class="sn-actions">
      ${SN.i > 0 ? '<button class="sn-prev" id="snPrev" aria-label="السابق">‹</button>' : ''}
      <button class="sn-done${SN.read.has(p.id) ? ' is-done' : ''}" id="snDone">${SN.read.has(p.id) ? 'مسجّلة ✓' : 'تم القراءة ✓'}</button>
      <button class="sn-next" id="snNext">${SN.i + 1 >= pauses.length ? 'إنهاء ›' : 'التالي ›'}</button>
    </div>
  </div>`;
  $('#snBack').onclick = () => go('/sanawi');
  if ($('#snPrev')) $('#snPrev').onclick = () => { SN.i = Math.max(0, SN.i - 1); snItem(view); };
  const flash = (btn) => {
    btn.classList.add('is-done', 'pop');
    const c = document.createElement('span');
    c.className = 'sn-checkpop';
    c.textContent = '✓';
    btn.appendChild(c);
    setTimeout(() => c.remove(), 750);
    setTimeout(() => btn.classList.remove('pop'), 400);
  };
  const advance = () => {
    if (SN.i + 1 >= SN.pauses.length) { snFinish(view); return; }
    SN.i += 1; snItem(view);
  };
  const save = (pid) => {
    if (SN.read.has(pid)) return;
    SN.read.add(pid);
    api('/sanawi/read?tz=' + encodeURIComponent(tzGuess()), { method: 'POST', body: { pause_id: pid, day_total: SN.pauses.length } })
      .then((r) => { SN.state = r; })
      .catch(() => { SN.read.delete(pid); });
  };
  $('#snDone').onclick = (e) => {
    const b = e.currentTarget;
    if (b.dataset.busy) return;
    b.dataset.busy = '1';
    flash(b);
    save(p.id);
    setTimeout(() => { b.dataset.busy = ''; advance(); }, 420);
  };
  $('#snNext').onclick = () => { save(p.id); advance(); };
}

function snFinish(view) {
  const st = SN.state;
  const pct = Math.min(100, (st.read_count / (st.total || 4223)) * 100);
  const pctTxt = pct < 10 ? pct.toFixed(1) : String(Math.round(pct));
  const total = SN.pauses.length;
  const doneDay = SN.dayNo || st.day_index;
  view.innerHTML = `<div class="sn-wrap sn-finish">
    <div class="sn-check">✓</div>
    <h1 class="sn-h1">أتممت تدبرات اليوم</h1>
    <p class="sn-lead">${enNum(SN.read.size)} من ${enNum(total)} وقفة · اليوم ${enNum(doneDay)} من ${enNum(st.total_days)}</p>
    <div class="sn-card">
      <div class="sn-row"><b>تقدّمك في المشروع</b><span class="sn-pct">${enNum(pctTxt)}%</span></div>
      <div class="sn-bar"><i style="width:${pct.toFixed(2)}%"></i></div>
      <div class="sn-row sn-small"><span>${enNum(st.read_count)} وقفة مقروءة</span><span>من ${enNum(st.total || 4223)}</span></div>
    </div>
    <div class="sn-next-day"><b>غدًا · اليوم ${enNum(Math.min(doneDay + 1, st.total_days))}</b><p>وقفات جديدة بترتيب المصحف، وتقدّمك محفوظ.</p></div>
    <button class="sn-cta" id="snReview">راجع تدبرات اليوم</button>
    <button class="sn-ghost" id="snHome">رجوع إلى الرئيسية</button>
    ${snSource()}
  </div>`;
  $('#snHome').onclick = () => go('/app');
  $('#snReview').onclick = () => go('/sanawi/day?review=1');
}

/* ==================== رحلتك مع سورة البقرة ==================== */
const BQ_LS = 'khatma_baqara_v1';
const BQ_SOUND = '/sounds/notify-baqara.mp3';
const BQ = { s: null, view: null };
let __bqAudio = null, __bqFallback = false;
function bqAudioEl() {
  if (!__bqAudio) {
    try {
      __bqAudio = new Audio(BQ_SOUND);
      __bqAudio.preload = 'auto';
      __bqAudio.addEventListener('error', () => {
        if (__bqFallback) return;
        __bqFallback = true;
        try { __bqAudio.src = SOUND_URL; } catch (e) { /* ignore */ }
      });
    } catch (e) { __bqAudio = null; }
  }
  return __bqAudio;
}
function playBaqaraSound() {
  if (soundMuted()) return false;
  const a = bqAudioEl();
  if (!a) return false;
  try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => { /* منع المتصفح */ }); return true; } catch (e) { return false; }
}
const BQ_ICON = {
  daily: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/></svg>',
  weekly: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.4l2.5 5.1 5.6.8-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6L3.9 9.3l5.6-.8z"/></svg>',
  station: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2l2.6 1.9 3.2-.2.8 3.1 2.3 2.2-1.7 2.8.3 3.2-3.1.9-2 2.5-2.9-1.2-3 1.2-2-2.5-3.1-.9.3-3.2L2.1 9.2 4.4 7l.8-3.1 3.2.2z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5l2.1 5.6 5.9.4-4.6 3.8 1.5 5.7L12 14.9l-4.9 3.1 1.5-5.7L4 8.5l5.9-.4z"/></svg>'
};
/* أيقونات المراحل العشر: هندسية إسلامية فقط — لا صور ذوات أرواح */
const BQ_STAGE_IC = [
  /* ١ البداية: نقطة في حلقة */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="7.9" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  /* ٢ الانطلاق: محراب بسهم صاعد */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 20.4V11a5.4 5.4 0 0 1 10.8 0v9.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12 16.6V9.8M9.7 12.1 12 9.8l2.3 2.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  /* ٣ التقدم: درجات صاعدة */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.6h4.5v-4.9h4.6v-4.9h4.5V6h3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  /* ٤ العزيمة: معين بداخله معين ممتلئ */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.1 20.9 12 12 20.9 3.1 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 8.3 15.7 12 12 15.7 8.3 12z" fill="currentColor" stroke="none"/></svg>',
  /* ٥ الاستقامة: عمود بتاج وقاعدة */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 4h7.6M9.6 6.8h4.8M12 6.8v10.6M7.6 19.8h8.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M10.2 4v2.8M13.8 4v2.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  /* ٦ الإتقان: معين ومربع متشابكان (نجمة ثمانية) */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 20.8 12 12 20.8 3.2 12z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M6.1 6.1h11.8v11.8H6.1z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  /* ٧ التمكين: مربع داخل مربع */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 4.2h15.6v15.6H4.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.7 8.7h6.6v6.6H8.7z" fill="currentColor" stroke="none"/></svg>',
  /* ٨ الرسوخ: عقدان راسخان تحت عتبة */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 6.2h16.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5.6 20.4v-7.1a2.9 2.9 0 0 1 5.8 0v7.1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M12.6 20.4v-7.1a2.9 2.9 0 0 1 5.8 0v7.1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  /* ٩ الصدارة: قبة بقمة مضيئة */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 19.9h15.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6.5 19.9v-4.6a5.5 5.5 0 0 1 11 0v4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9.7V7.1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="4.6" r="1.7" fill="currentColor" stroke="none"/></svg>',
  /* ١٠ الثبات: مثمّن بعمود في وسطه */
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 3h7l5.5 5.5v7L15.5 21h-7L3 15.5v-7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 7.2v9.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
];
const BQ_MINI_LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 10V8.2a4 4 0 0 1 8 0V10h.9a1.5 1.5 0 0 1 1.5 1.5v6.3a1.5 1.5 0 0 1-1.5 1.5H7.1a1.5 1.5 0 0 1-1.5-1.5v-6.3A1.5 1.5 0 0 1 7.1 10H8Zm2 0h4V8.2a2 2 0 0 0-4 0V10Z"/></svg>';
const BQ_LOCK_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h1Zm2 0h6V8a3 3 0 0 0-6 0v2Z"/></svg>';
const BQ_X_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M7 7l10 10M17 7L7 17"/></svg>';
const BQ_MSGS = [
  'خطوة اليوم امتداد لما بدأته، والله يبارك في القليل الدائم.',
  'سورة البقرة نور، وكل يوم تقرؤها يزيدك نورًا على نور.',
  'أحسنت، وداوم، فأحب العمل إلى الله أدومه وإن قل.',
  'ثبّتك الله، وأنت اليوم أقرب إلى هدفك من الأمس.',
  'ورد اليوم أمانة أدّيتها، فاستبشر بفضل الله.',
  'القرآن يشهد لأهله، وكل صفحة تقرؤها تشهد لك.'
];

async function bqLetters() {
  if (BQ.letters) return BQ.letters;
  try {
    const r = await fetch('/data/baqara.json?v=1', { cache: 'force-cache' });
    BQ.letters = await r.json();
  } catch (e) { BQ.letters = null; }
  return BQ.letters;
}
async function bqLoad() {
  let s = null, err = null;
  try { s = await api('/baqara?tz=' + encodeURIComponent(tzGuess())); }
  catch (e) { err = e; }
  if (!s) {
    try { s = JSON.parse(localStorage.getItem(BQ_LS) || 'null'); } catch (e) { s = null; }
    if (s) s._offline = true;
    else if (err) throw err;
  }
  if (s && !s._offline) { try { localStorage.setItem(BQ_LS, JSON.stringify(s)); } catch (e) { /* ignore */ } }
  return s;
}

/* ===== مسار سورة البقرة — النسخة ٤ (يوم بيوم · ٢٠ مرحلة) =====
   الدمج: استبدل bqMapHTML() القديمة بهذه، وأضف الـCSS في آخر styles.css،
   واحتفظ بدالة esc() الموجودة في app.js.
   البيانات المطلوبة: s.current.day = رقم اليوم المطلق في الرحلة (1-based).
   الحسنات: perDay = BQ.letters.letters · mult = BQ.letters.multiplier.
*/
var BQ_BOUND=[1,3,7,10,14,21,30,45,60,90,120,150,180,270,300,365,500,730,1000,1095];
var BQ_STAGE_NAMES=['البداية','الانطلاق','التقدم','العزيمة','الاستقامة','الإتقان','التمكين','الرسوخ','الصدارة','الثبات','الدوام','الترقّي','الإحسان','الملازمة','الأثر','الريادة','القيادة','المثابرة','السبق','التمام'];
var BQ_STAGE_TITLES=['أول خطوة','المنطلق','المتقدّم','صاحب العزيمة','المستقيم','المتقن','الممكَّن','الراسخ','الصادق','الثابت','المواصل','الصاعد','المحسن','الملازم','صاحب الأثر','الرائد','القائد','المثابر','السابق','صاحب التمام'];
var BQ_HUES=[40,158,192,212,232,262,288,322,350,14,60,132,172,198,218,242,272,302,332,96];
var BQ_SHAPES=[{c:'none',r:'50%'},{c:'polygon(50% 0,93% 25%,93% 75%,50% 100%,7% 75%,7% 25%)',r:'14%'},{c:'polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)',r:'16%'},{c:'polygon(50% 0,100% 50%,50% 100%,0 50%)',r:'16%'},{c:'none',r:'30%'},{c:'polygon(50% 0,100% 18%,100% 64%,50% 100%,0 64%,0 18%)',r:'18%'},{c:'polygon(50% 0,64% 9%,79% 6%,89% 18%,97% 31%,94% 46%,100% 58%,91% 70%,92% 85%,78% 90%,66% 98%,52% 93%,38% 100%,26% 91%,12% 90%,8% 76%,0 64%,6% 50%,1% 36%,11% 24%,18% 10%,34% 9%)',r:'20%'},{c:'polygon(25% 0,75% 0,100% 25%,100% 75%,75% 100%,25% 100%,0 75%,0 25%)',r:'22%'},{c:'none',r:'22% 50% 22% 50%'},{c:'polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)',r:'12%'}];
function bqStages(){var out=[],st=1;for(var i=0;i<BQ_BOUND.length;i++){out.push({no:i+1,name:BQ_STAGE_NAMES[i],title:BQ_STAGE_TITLES[i],from:st,to:BQ_BOUND[i],days:BQ_BOUND[i]-st+1,h:BQ_HUES[i],shape:BQ_SHAPES[i%BQ_SHAPES.length]});st=BQ_BOUND[i]+1;}return out;}
function bqDayPhrase(n){var t=Math.abs(Number(n)||0);if(t===1)return 'يوم واحد';if(t===2)return 'يومان';return t+' '+bqDayWord(t);}
function bqDayWord(n){var t=Math.abs(Number(n)||0),r=t%100;if(t===2)return 'يومان';if(r===0||r===1)return 'يوم';if(r===2)return 'يومان';if(r>=3&&r<=10)return 'أيام';return 'يومًا';}
function bqStageFor(day){var list=bqStages();for(var i=0;i<list.length;i++){if(day<=list[i].to)return{i:i,st:list[i],list:list};}return{i:list.length-1,st:list[list.length-1],list:list};}
function bqSealTone(h){
  var rgb=function(l){var s=0.58,cv=(1-Math.abs(2*l-1))*s,x=cv*(1-Math.abs((h/60)%2-1)),m=l-cv/2,r=0,g=0,b=0;
    if(h<60){r=cv;g=x} else if(h<120){r=x;g=cv} else if(h<180){g=cv;b=x} else if(h<240){g=x;b=cv} else if(h<300){r=x;b=cv} else {r=cv;b=x}
    return [(r+m)*255,(g+m)*255,(b+m)*255];};
  var L=function(c){var f=function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]);};
  var ratio=function(a,b){var x=L(a),y=L(b);if(x<y){var t=x;x=y;y=t}return (x+0.05)/(y+0.05);};
  var INK_DARK=[7,34,61], INK_LIGHT=[255,255,255], INK_BLACK=[0,0,0];
  var l=0.52, ink=INK_DARK, best=ratio(rgb(l),INK_DARK);
  for(var i=0;i<14;i++){
    var a=ratio(rgb(l),INK_DARK), b=ratio(rgb(l),INK_LIGHT), z=ratio(rgb(l),INK_BLACK);
    ink=INK_DARK; best=a;
    if(b>best){ink=INK_LIGHT;best=b}
    if(z>best){ink=INK_BLACK;best=z}
    if(best>=4.6) break;
    l += (ink===INK_DARK? 0.04 : -0.04);
    if(l>0.86||l<0.24) break;
  }
  return {c:'hsl('+h+',58%,'+Math.round(l*100)+'%)', ink:(ink===INK_DARK?'#07223d':(ink===INK_BLACK?'#000000':'#ffffff'))};
}
function bqMapHTML(s){
  var done=Math.max(0,Number(s&&s.total)||0);
  var todayDone=!!(s&&s.today_done);
  var day=Math.max(1, done + (todayDone?0:1));
  var perDay=Number(BQ.letters&&BQ.letters.letters)||0, mult=Number(BQ.letters&&BQ.letters.multiplier)||10;
  var hasanat=done*perDay*mult;
  var f=bqStageFor(day), st=f.st, list=f.list, prev=list.slice(0, f.i).slice(-2);
  var dayIn=day-st.from+1;
  var shown=[], a=Math.max(st.from, day-6), b=Math.min(st.to, day+4);
  for(var d=a;d<=b;d++) shown.push(d);
  var STEP=132,PAD_TOP=180,PAD_BOT=110+prev.length*92,H=PAD_TOP+(shown.length-1)*STEP+PAD_BOT;
  var xOf=function(i){return i%2===0?62:38;}, yOf=function(i){return H-PAD_BOT-i*STEP;};
  var seedY=yOf(0)+100+prev.length*92, mileY=PAD_TOP-96, nowIdx=Math.max(0,shown.indexOf(day));
  function curve(p,q){var my=(p[1]+q[1])/2;return 'M '+p[0]+' '+p[1]+' C '+p[0]+' '+my+', '+q[0]+' '+my+', '+q[0]+' '+q[1];}
  var full=curve([xOf(0),seedY],[xOf(0),yOf(0)]),filled=full;
  for(var i=1;i<shown.length;i++){var seg=curve([xOf(i-1),yOf(i-1)],[xOf(i),yOf(i)]);full+=' '+seg;if(i<=nowIdx)filled+=' '+seg;}
  var nx=list[f.i+1]||null;
  var h='<div class="bq4-card" style="--c:hsl('+st.h+',58%,48%);--c2:hsl('+st.h+',66%,64%);--c3:hsl('+st.h+',72%,82%);--cg:hsla('+st.h+',70%,60%,.45)">';
  h+='<div class="bq4-hd"><b>مسار الرحلة</b><span>المرحلة '+st.no+' من '+list.length+'</span></div>';
  h+='<div class="bq4-counter"><span class="bq4-k">حسنات سورة البقرة حتى الآن</span><div class="bq4-v">'+hasanat.toLocaleString('en-US')+'<small>حسنة</small></div>'
   +'<div class="bq4-row"><span class="bq4-day">اليوم '+day+'</span><span class="bq4-of">اليوم '+dayIn+' من '+st.days+' في مرحلة '+st.name+'</span></div>'
   +'<div class="bq4-bar"><i style="width:'+Math.round(dayIn/st.days*100)+'%"></i></div>'
   +'<div class="bq4-tchip">لقب المرحلة: '+st.title+'</div></div>';
  h+='<div class="bq4-lad"><div class="bq4-ladhd"><b>مراحل الرحلة</b></div><div class="bq4-ladwrap"><div class="bq4-ladscroll" id="bqLad">';
  list.forEach(function(x,k){var cls=k<f.i?'bq4-done':(k===f.i?'bq4-now':(k===f.i+1?'bq4-nextst':''));
    var tone=bqSealTone(x.h);h+='<div class="bq4-st '+cls+'" style="--c:'+tone.c+'"><span class="bq4-sd" style="'+(cls==='bq4-nextst'?'':'clip-path:'+x.shape.c+';')+'border-radius:'+x.shape.r+';color:'+(cls==='bq4-nextst'?'#e6eef8':tone.ink)+'">'+x.to+'</span><span class="bq4-sn">'+x.name+'</span></div>';});
  h+='</div></div></div>';
  h+='<div class="bq4-vp" id="bqVp"><div class="bq4-canvas" style="height:'+H+'px">';
  h+='<svg class="bq4-svg" viewBox="0 0 100 '+H+'" preserveAspectRatio="none"><path class="bq4-pbase" d="'+full+'"/><path class="bq4-pfill" d="'+filled+'"/></svg>';
  prev.slice().reverse().forEach(function(ps,k){var y=seedY-100-k*92,x=xOf(0)===62?38:62;
    h+='<div class="bq4-nd bq4-seal" style="left:'+x+'%;top:'+y+'px;clip-path:'+ps.shape.c+';border-radius:'+ps.shape.r+';--c:hsl('+ps.h+',58%,48%);--c2:hsl('+ps.h+',66%,64%);--cg:hsla('+ps.h+',70%,60%,.35)">✓</div>';
    h+='<div class="bq4-lb" style="top:'+y+'px;'+(x>50?'left:6px;width:calc('+x+'% - 64px);text-align:right':'right:6px;width:calc('+(100-x)+'% - 64px);text-align:left')+'"><i>مرحلة '+ps.name+' — مكتملة</i><b>'+bqDayPhrase(ps.days)+'</b></div>';});
  h+='<div class="bq4-nd bq4-seed" style="left:'+xOf(0)+'%;top:'+seedY+'px"></div><div class="bq4-seedcap" style="left:'+xOf(0)+'%;top:'+(seedY+26)+'px">البداية</div>';
  var sh=st.shape;
  shown.forEach(function(dd,i){var x=xOf(i),y=yOf(i),side=(x>50?'l':'r'),state=dd<day?'bq4-past':(dd===day?'bq4-now':'bq4-next');
    h+='<div class="bq4-nd '+state+'" style="left:'+x+'%;top:'+y+'px;'+(state==='bq4-now'?('clip-path:'+sh.c+';border-radius:'+sh.r+';'):'')+'">'+(state==='bq4-past'?'✓':dd)+'</div>';
    var w=side==='l'?'calc('+x+'% - 64px)':'calc('+(100-x)+'% - 64px)',pos=side==='l'?'left:6px;text-align:right':'right:6px;text-align:left';
    if(state==='bq4-now'){h+='<div class="bq4-lb" style="top:'+y+'px;width:'+w+';'+pos+'"><i>اليوم '+dd+'</i><b>'+(todayDone?'أتممت اليوم بفضل الله':'عليك الدور اليوم')+'</b><small>'+(todayDone?'نراك غدًا في يوم جديد':'إنه ليقربك من الهدف')+'</small>'+(!todayDone?'<span class="bq4-badge">ابدأ الآن</span>':'')+'</div>';}
    else if(state==='bq4-next'){h+='<div class="bq4-lb bq4-w-next" style="top:'+y+'px;width:'+w+';'+pos+'"><i>اليوم '+dd+'</i><b>بانتظارك</b></div>';}});
  if(nx){var mx=xOf(shown.length-1)===62?38:62;
    h+='<div class="bq4-nd bq4-mile" style="left:'+mx+'%;top:'+mileY+'px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4h12l-2.5 4L18 12H6"/></svg></div>'
     +'<div class="bq4-mchip" style="left:50%;top:'+mileY+'px">بعدها: مرحلة '+nx.name+'\u00A0·\u00A0'+bqDayPhrase(nx.days)+'</div>';}
  h+='</div></div>';
  h+='<div class="bq4-foot"><b>'+done+'</b> '+bqDayPhrase(done)+' أُتمّت · المسار لا ينتهي</div></div>';
  return h;
}
/* بعد الحقن: تمرير تلقائي */
function bqMapAfterRender(){
  var vp=document.getElementById('bqVp'); if(!vp)return;
  var lad=document.getElementById('bqLad'); if(lad){var c=lad.querySelector('.bq4-st.bq4-now'); if(c) lad.scrollLeft=c.offsetLeft-lad.clientWidth/2+c.offsetWidth/2;}
}

function bqTitleCount(n) {
  const d = Math.abs(Math.round(Number(n) || 0));
  if (d === 1) return 'لقب واحد';
  if (d === 2) return 'لقبان';
  if (d >= 3 && d <= 10) return ar(d) + ' ألقاب';
  return ar(d) + ' لقبًا';
}
function bqHistory(s) {
  const perDay = (BQ.letters && BQ.letters.letters) || 0;
  const mult = (BQ.letters && BQ.letters.multiplier) || 10;
  const days = (s.titles || []).slice().sort((a, b) => (String(a.done_date) < String(b.done_date) ? -1 : String(a.done_date) > String(b.done_date) ? 1 : 0));
  let streak = 0, prev = null;
  const rows = days.map((d) => {
    const iso = String(d.done_date);
    let diff = null;
    if (prev) diff = Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse(prev + 'T00:00:00Z')) / 86400000);
    streak = diff === 1 ? streak + 1 : 1;
    prev = iso;
    return { iso: iso, day: d.day_no, kind: d.kind, streak: streak, letters: perDay, hasanat: perDay * mult };
  });
  return { rows: rows.reverse(), totalDays: rows.length, perDay: perDay, mult: mult };
}
function bqStreakText(st) {
  const n = Math.max(0, Number(st) || 0);
  if (n === 0) return 'لا تتابع حاليًا، والبداية اليوم';
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومان';
  if (n <= 10) return ar(n) + ' أيام متتالية';
  return ar(n) + ' يومًا متتاليًا';
}
function bqRewardsHTML(s) {
  const h = bqHistory(s);
  const totalLetters = h.totalDays * h.perDay;
  const totalHasanat = totalLetters * h.mult;
  const pages = BQ_RANGES ? (BQ_RANGES.short[1] - BQ_RANGES.short[0] + 1) : 11;
  const logRows = h.rows.map((r) => '<div class="bq-log-row">'
    + '<div class="bq-log-top"><span class="bq-log-date">' + esc(gregLabelClient(r.iso)) + '</span>'
    + '<span class="bq-log-streak">تتابع ' + ar(r.streak) + '</span></div>'
    + '<div class="bq-log-bot"><span class="bq-log-what">سورة البقرة كاملة · ' + ar(pages) + ' صفحة فقط</span>'
    + '<span class="bq-log-num"><i>' + arf(r.letters) + ' حرفًا</i><b>' + arf(r.hasanat) + ' حسنة</b></span></div>'
    + '</div>').join('');
  return '<section class="bq-rewards" aria-label="الحسنات حتى الآن">'
    + '<div class="bq-rw-head"><b>الحسنات حتى الآن</b><span>من أول يوم بدأت</span></div>'
    + '<div class="bq-rw-cells">'
    + '<div class="bq-rw-cell"><span>أيام القراءة</span><b>' + ar(h.totalDays) + '</b></div>'
    + '<div class="bq-rw-cell"><span>الحروف المقروءة</span><b>' + arf(totalLetters) + '</b></div>'
    + '<div class="bq-rw-cell is-gold"><span>الحسنات بإذن الله</span><b>' + arf(totalHasanat) + '</b></div>'
    + '</div>'
    + '<p class="bq-rw-streak">تتابعك الحالي: <b>' + bqStreakText(s.streak) + '</b></p>'
    + '</section>'
    + '<section class="bq-log" aria-label="السجل">'
    + '<div class="bq-log-head"><b>السجل</b><span>' + (h.totalDays ? ar(h.totalDays) + ' يومًا' : 'لم يبدأ') + '</span></div>'
    + (h.totalDays ? '<div class="bq-log-list">' + logRows + '</div>'
      : '<p class="bq-log-empty">لم يُسجَّل يوم بعد. أول يوم تُتمّه سيظهر هنا بتاريخه وحروفه وحسناته.</p>')
    + '</section>';
}
function bqTitlesHTML(s) {
  const list = s.titles || [];
  if (!list.length) {
    return '<div class="bq-empty">لم يُفتح لك لقب بعد. أتمّ وردك اليوم ليبدأ مسارك ويُكتب أول لقب لك.</div>';
  }
  return '<div class="bq-tlist">' + list.map((t) => {
    const kind = t.kind || 'daily';
    return '<div class="bq-trow k-' + kind + '">'
      + '<span class="bq-tic">' + (BQ_ICON[kind] || BQ_ICON.daily) + '</span>'
      + '<span class="bq-tmain"><b>' + esc(t.title) + '</b><small>اليوم ' + ar(t.day_no) + '</small></span>'
      + (kind === 'station' ? '<span class="bq-tpill">محطة</span>' : kind === 'weekly' ? '<span class="bq-tpill is-w">لقب كبير</span>' : '')
      + '</div>';
  }).join('') + '</div>';
}

function bqRender() {
  const s = BQ.s, view = BQ.view;
  if (!s || !view) return;
  const total = Number(s.total) || 0;
  const cur = s.current ? esc(s.current.title) : 'لم تبدأ بعد';
  const curDay = s.current ? ('اليوم ' + ar(s.current.day)) : 'أتمّ أول يوم ليبدأ مسارك';
  const pct = Math.max(0, Math.min(100, Number(s.station && s.station.pct) || 0));
  const station = esc((s.station && s.station.title) || '');
  const left = Number(s.station && s.station.days_left) || 0;
  const off = s._offline ? '<div class="bq-off">أنت غير متصل الآن، وهذا آخر ما حُفظ على جهازك.</div>' : '';
  const back = s.welcome_back ? '<div class="bq-back">أهلًا بعودتك. لا شيء يضيع من ألقابك، ونكمل اليوم من حيث توقفت.</div>' : '';
  const missNote = s.miss ? '<div class="bq-missnote">يوم فائت مسجَّل في مسارك. لا تحمل همّه، وابدأ اليوم بهمة جديدة.</div>' : '';
  const L = BQ.letters || null;
  const strip = L ? ('<div class="bq-letters" aria-label="حروف سورة البقرة والحسنات">'
    + '<div class="bq-lcell"><span class="bq-lk">حروف سورة البقرة</span><b class="bq-lv">' + arf(L.letters) + '</b></div>'
    + '<div class="bq-lmid"><span>× ' + ar(L.multiplier || 10) + '</span></div>'
    + '<div class="bq-lcell"><span class="bq-lk">الحسنات بإذن الله</span><b class="bq-lv is-gold">' + arf(L.hasanat) + '</b></div>'
    + '<p class="bq-lphrase">الحسنة بعشر أمثالها والله يضاعف لمن يشاء</p></div>') : '';
  view.innerHTML = '<div class="bq-wrap">'
    + off
    + strip
    + '<button type="button" class="bq-readnow" id="bqReadNow">'
    + '<span class="bq-rn-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 6.5C10.6 5.2 8.6 4.6 6 4.6c-.9 0-1.7.1-2.5.3v13.4c.8-.2 1.6-.3 2.5-.3 2.6 0 4.6.6 6 1.9 1.4-1.3 3.4-1.9 6-1.9.9 0 1.7.1 2.5.3V4.9c-.8-.2-1.6-.3-2.5-.3-2.6 0-4.6.6-6 1.9Zm0 0v13.6"/></svg></span>'
    + '<span class="bq-rn-t">اقرأ الآن سورة البقرة</span></button>'
    + '<div class="bq-hero">'
    + '<h1 class="bq-h1">رحلتك مع سورة البقرة</h1>'
    + '<blockquote class="bq-hadith">'
    + '<span class="bq-had-orn" aria-hidden="true"><svg viewBox="0 0 54 10"><path d="M2 5h16M36 5h16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/><path d="M27 1.7 30.3 5 27 8.3 23.7 5z" fill="currentColor"/></svg></span>'
    + '<div class="bq-had-item"><p class="bq-hadith-t">قال ﷺ: «اقرَؤوا سورةَ البَقرةِ؛ فإنَّ أخذَها بَركةٌ، وتَركَها حَسرةٌ، ولا تَستطيعُها البَطَلةُ»</p></div>'
    + '<div class="bq-had-item"><p class="bq-hadith-t">وقال ﷺ: «إنَّ الشَّيطانَ يَنفِرُ مِنَ البَيتِ الذي تُقرَأُ فيه سورةُ البَقَرةِ».</p></div>'
    + '<cite class="bq-hadith-s">رواه مسلم</cite>'
    + '</blockquote>'
    + '<div class="bq-now"><span class="bq-now-k">لقبك الحالي</span><strong class="bq-now-t">' + cur + '</strong><span class="bq-now-d">' + curDay + '</span></div>'
    + '<div class="bq-prog"><div class="bq-prog-top"><span>الطريق إلى «' + station + '»</span><b>' + ar(pct) + '%</b></div>'
    + '<div class="bq-bar"><i style="width:' + pct + '%"></i></div>'
    + '<div class="bq-prog-bot"><span>متبقي ' + countWord(left, 'day', ar) + '</span><span>إجمالي ' + countWord(total, 'day', ar) + '</span></div></div>'
    + '</div>'
    + back + missNote
    + bqRewardsHTML(s)
    + '<section class="bq4-sec" aria-label="مسار الرحلة">' + bqMapHTML(s) + '</section>'
    + '<button class="bq-cta' + (s.today_done ? ' is-done' : '') + '" id="bqDone"' + (s.today_done ? ' disabled' : '') + '>'
    + (s.today_done ? 'أتممت ورد اليوم بفضل الله' : 'أتممت وردي اليوم') + '</button>'
    + '<section class="bq-set" aria-label="إعدادات التذكير">'
    + '<div class="bq-set-head"><b>الإعدادات</b><span>تذكير سورة البقرة</span></div>'
    + '<div class="bq-set-row"><div class="bq-set-txt"><b>تذكير يومي</b><small>إشعار على هذا الجهاز في الوقت الذي تختاره</small></div>'
    + '<label class="bq-switch"><input type="checkbox" id="bqNotif"' + (s.reminders && s.reminders.enabled ? ' checked' : '') + '><span></span></label></div>'
    + '<div class="bq-set-row"><div class="bq-set-txt"><b>وقت الإشعار</b><small>بتوقيت جهازك</small></div>'
    + '<input class="bq-time" type="time" id="bqTime" value="' + esc((s.reminders && s.reminders.time_local) || '10:00') + '"></div>'
    + '<button class="bq-test" id="bqTest" type="button">اختبار الإشعار</button>'
    + '<p class="bq-fine">إشعار سورة البقرة منفصل تمامًا عن إشعار الورد اليومي للختمة، ولكل واحد وقته.</p>'
    + '</section>'
    + '<section class="bq-titles" aria-label="ألقابي">'
    + '<div class="bq-titles-head"><b>ألقابي</b><span>' + (s.titles && s.titles.length ? bqTitleCount(s.titles.length) : 'لم تبدأ') + '</span></div>'
    + bqTitlesHTML(s)
    + '</section>'
    + '<p class="bq-foot">تقدّمك محفوظ في حسابك وعلى هذا الجهاز، ويعود كما هو إن غيّرت هاتفك أو خرجت ثم عُدت.</p>'
    + '</div>';
  try { bqMapAfterRender(); } catch (e) {}
  const sc = $('#bqScroll');
  if (sc) {
    const c = sc.querySelector('.bq-node.is-current');
    if (c) sc.scrollTop = Math.max(0, c.offsetTop - Math.round(sc.clientHeight * 0.45));
    else sc.scrollTop = sc.scrollHeight;
  }
  const rn = $('#bqReadNow');
  if (rn) rn.onclick = () => { BQ.savedScroll = window.scrollY; go('/baqara/read'); };
  const btn = $('#bqDone');
  if (btn && !s.today_done) btn.onclick = () => bqConfirmAndComplete();
  const nt = $('#bqNotif');
  if (nt) nt.onchange = () => bqSaveReminder({ enabled: nt.checked });
  const tm = $('#bqTime');
  if (tm) tm.onchange = () => bqSaveReminder({ time_local: tm.value });
  const tb = $('#bqTest');
  if (tb) tb.onclick = async () => {
    playBaqaraSound();
    tb.disabled = true; const old = tb.textContent; tb.textContent = 'جارٍ الإرسال…';
    let pushed = false;
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') await enablePushNow();
      await api('/baqara/test-push', { method: 'POST', body: {} });
      pushed = true;
    } catch (e) { pushed = false; }
    tb.disabled = false; tb.textContent = old;
    toast(pushed ? 'اشتغل صوت الإشعار، وأُرسل إشعار تجريبي إلى هذا الجهاز' : 'اشتغل صوت الإشعار. اسمح بالإشعارات من المتصفح ليصلك التنبيه يوميًا');
  };
}

async function bqSaveReminder(patch) {
  const s = BQ.s || {};
  const base = { enabled: !!(s.reminders && s.reminders.enabled), time_local: (s.reminders && s.reminders.time_local) || '10:00' };
  const body = Object.assign(base, patch, { tz: tzGuess() });
  try {
    const r = await api('/baqara/reminders', { method: 'PUT', body });
    if (BQ.s) BQ.s.reminders = { time_local: r.reminders.time_local, enabled: Number(r.reminders.enabled) === 1, last_sent_date: r.reminders.last_sent_date };
    if (patch.enabled === true) {
      try { if (!('Notification' in window) || Notification.permission !== 'granted') await enablePushNow(); } catch (e) { toast(e.message || 'لم يُسمح بالإشعارات'); }
    }
    toast(patch.enabled === undefined ? 'تم حفظ وقت الإشعار' : (patch.enabled ? 'تم تفعيل التذكير اليومي' : 'تم إيقاف التذكير اليومي'));
  } catch (e) { toast(e.message || 'تعذّر الحفظ'); }
}

function bqConfirmAndComplete() {
  const m = modal('<div class="bq-confirm">'
    + '<div class="bq-confirm-ic">' + BQ_ICON.weekly + '</div>'
    + '<h3>تأكيد ورد اليوم</h3>'
    + '<p>هل أنهيت قراءة سورة البقرة كاملة اليوم؟</p>'
    + '<button class="btn btn-primary" id="bqYes" style="width:100%">أنا متأكد أني قرأت سورة البقرة اليوم</button>'
    + '<button class="btn btn-ghost" id="bqNo" style="width:100%;margin-top:8px">ليس بعد</button>'
    + '</div>');
  m.el.querySelector('#bqNo').onclick = m.close;
  m.el.querySelector('#bqYes').onclick = async () => {
    const b = m.el.querySelector('#bqYes');
    b.disabled = true; b.textContent = 'جارٍ التسجيل…';
    try {
      const r = await api('/baqara/complete?tz=' + encodeURIComponent(tzGuess()), { method: 'POST', body: {} });
      m.close();
      BQ.s = r; bqRender();
      if (r.gained) bqCelebrate(r.gained, r);
      else toast('سجّلنا ورد اليوم بالفعل، بارك الله فيك');
    } catch (e) {
      if (e && e.offline) {
        m.close();
        const st = BQ.s || {};
        const t = Number(st.total) || 0;
        const next = Object.assign({}, st, {
          total: t + 1, streak: (Number(st.streak) || 0) + 1, today_done: true,
          _pendingSync: true
        });
        BQ.s = next;
        try { localStorage.setItem(BQ_LS, JSON.stringify(next)); } catch (_) { /* ignore */ }
        try { localStorage.setItem('bq_pending_celebrate', '1'); } catch (_) { /* ignore */ }
        bqRender();
        toast('حُفظ على جهازك، وسيُزامن مع حسابك عند عودة الاتصال', 'gold');
        return;
      }
      b.disabled = false; b.textContent = 'أنا متأكد أني قرأت سورة البقرة اليوم';
      toast(e.message || 'تعذّر التسجيل');
    }
  };
}

function bqCelebrate(g, s) {
  const big = g.kind === 'station';
  const mid = g.kind === 'weekly';
  if (big || mid) confetti();
  const pct = Math.max(0, Math.min(100, Number(s.station && s.station.pct) || 0));
  const msg = big
    ? 'محطة كبيرة على الطريق، ولقب جديد يليق بثباتك. واصل، فمن ثبت وصل.'
    : mid ? 'أسبوع كامل من المداومة، وهذا هو الطريق: قليل دائم خير من كثير منقطع.'
      : BQ_MSGS[(Number(g.day) - 1) % BQ_MSGS.length];
  const m = modal('<div class="bq-cel' + (big ? ' is-big' : mid ? ' is-mid' : '') + '">'
    + '<div class="bq-cel-chip">' + (big ? 'محطة كبيرة' : mid ? 'لقب كبير' : 'لقب جديد') + '</div>'
    + '<div class="bq-cel-ic">' + (g.kind === 'daily' ? BQ_ICON.spark : (BQ_ICON[g.kind] || BQ_ICON.spark)) + '</div>'
    + '<h2 class="bq-cel-t">' + esc(g.title) + '</h2>'
    + '<p class="bq-cel-d">اليوم ' + ar(g.day) + ' من رحلتك مع سورة البقرة</p>'
    + '<p class="bq-cel-m">' + esc(msg) + '</p>'
    + '<div class="bq-cel-prog"><div class="bq-bar"><i style="width:' + pct + '%"></i></div>'
    + '<span>' + ar(pct) + '% حتى لقب «' + esc((s.station && s.station.title) || '') + '»</span></div>'
    + '<button class="btn btn-primary" id="bqGo" style="width:100%;margin-top:14px">متابعة الرحلة</button>'
    + '</div>');
  m.el.querySelector('#bqGo').onclick = m.close;
}

function bqAskModal() {
  const s = BQ.s;
  if (!s || !s.ask) return;
  const m = modal('<div class="bq-ask">'
    + '<div class="bq-ask-ic">' + BQ_X_IC + '</div>'
    + '<h3>هل قرأت ورد الأمس؟</h3>'
    + '<p>لم يُسجَّل ورد سورة البقرة أمس. اختر إجابتك، وهي نهائية لا رجوع عنها.</p>'
    + '<div class="bq-ask-btns"><button class="btn btn-primary" id="bqAy">نعم، قرأته</button>'
    + '<button class="btn btn-ghost" id="bqAn">لا، لم أقرأه</button></div>'
    + '<p class="bq-fine">إن قلت «نعم» يُحسب لك اليوم وتستمر ألقابك، وإن قلت «لا» تُسجَّل علامة فائتة في المسار.</p>'
    + '</div>');
  const send = async (answer) => {
    const y = m.el.querySelector('#bqAy'), n = m.el.querySelector('#bqAn');
    y.disabled = true; n.disabled = true;
    try {
      const r = await api('/baqara/answer?tz=' + encodeURIComponent(tzGuess()), { method: 'POST', body: { answer: answer, date: s.ask.date } });
      m.close();
      BQ.s = r; bqRender();
      toast(answer === 'yes' ? 'سجّلنا ورد الأمس، بارك الله فيك' : 'سجّلنا اليوم فائتًا، ونبدأ من جديد بهمة');
    } catch (e) {
      y.disabled = false; n.disabled = false;
      toast(e.message || 'تعذّر حفظ الإجابة');
    }
  };
  m.el.querySelector('#bqAy').onclick = () => send('yes');
  m.el.querySelector('#bqAn').onclick = () => send('no');
}

/* ---------- قراءة سورة البقرة: نفس شاشة الورد اليومي لكن على السورة فقط ---------- */
const BQ_RANGES = { short: [2, 12], madinah: [2, 49] };
VIEWS['/baqara/read'] = async (view, query) => {
  /* يمكن تحديد المصحف من الرابط: #/baqara/read?m=madinah */
  let mus = ((query && query.get('m')) === 'short') ? 'short' : 'madinah', zoom = 1;
  const pagesOf = (m) => { const r = BQ_RANGES[m]; const out = []; for (let p = r[0]; p <= r[1]; p++) out.push(p); return out; };
  const posKey = (m) => 'bq_read_' + m;
  const srcOf = (m, n) => (m === 'madinah' ? '/mushaf-mad/' : '/mushaf/') + String(n).padStart(3, '0') + (m === 'madinah' ? '.png' : '.webp');
  let pages = pagesOf(mus);
  let i = (() => { const k = pages.indexOf(Number(localStorage.getItem(posKey(mus)))); return k >= 0 ? k : 0; })();

  view.innerHTML = '<div class="wird">'
    + '<div class="wird-head bq-read-head">'
    + '<button type="button" class="bq-back" id="bqBack" aria-label="رجوع إلى صفحة الرحلة">→</button>'
    + '<div class="bq-read-title"><h1>سورة البقرة</h1><p class="muted" id="bqSub"></p></div>'
    + '</div>'
    + '<div class="wird-tools"><button type="button" class="btn btn-ghost btn-sm" id="bqSwap"></button></div>'
    + '<div class="mushaf-stage" id="stage" tabindex="0" aria-label="صفحات سورة البقرة">'
    + '<img id="mpage" alt="" decoding="async"></div>'
    + '<div class="wird-zoom" role="group" aria-label="تكبير وتصغير">'
    + '<button type="button" data-z="-" aria-label="تصغير">−</button>'
    + '<span id="zlbl">100٪</span>'
    + '<button type="button" data-z="+" aria-label="تكبير">+</button>'
    + '<button type="button" data-z="0" class="wz-reset">الحجم الأصلي</button></div>'
    + '<div class="wird-bar">'
    + '<button type="button" class="btn btn-ghost" id="prev">السابق</button>'
    + '<span class="wird-count" id="pinfo"></span>'
    + '<button type="button" class="btn btn-primary" id="next">التالي</button></div>'
    + '<p class="hint center" style="margin-top:10px">تغيير الصفحة من زرّي السابق والتالي فقط، والتكبير من الأزرار فوق. موضعك محفوظ على هذا الجهاز.</p>'
    + '</div>';

  const img = $('#mpage'), pinfo = $('#pinfo'), zlbl = $('#zlbl'), sub = $('#bqSub'), swap = $('#bqSwap');
  const savePos = () => { try { localStorage.setItem(posKey(mus), String(pages[i])); } catch (e) { /* ignore */ } };
  const paint = () => {
    const p = pages[i];
    clearMushafFallback(img);
    img.onerror = () => mushafFallback(img, ar(p));
    img.src = srcOf(mus, p);
    img.alt = 'صفحة ' + ar(p) + ' من المصحف';
    pinfo.textContent = 'صفحة ' + ar(p) + ' · ' + ar(i + 1) + ' من ' + ar(pages.length);
    sub.textContent = (mus === 'madinah' ? 'مصحف المدينة' : 'مصحف القيام') + ' · ' + ar(pages.length) + '\u00a0صفحة\u00a0فقط';
    if (swap) swap.textContent = mus === 'madinah' ? 'مصحف القيام (المحفز)' : 'مصحف المدينة';
    $('#prev').disabled = i === 0;
    $('#next').disabled = i === pages.length - 1;
    const nx = pages[i + 1]; if (nx) { const im = new Image(); im.src = srcOf(mus, nx); }
    savePos();
  };
  const setZoom = (z) => { zoom = Math.max(1, Math.min(3, z)); img.style.width = (zoom * 100) + '%'; zlbl.textContent = arf(Math.round(zoom * 100)) + '٪'; };
  $('#prev').onclick = () => { if (i > 0) { i--; paint(); } };
  $('#next').onclick = () => { if (i < pages.length - 1) { i++; paint(); } };
  view.querySelectorAll('.wird-zoom button').forEach((b) => {
    b.onclick = () => { const z = b.dataset.z; setZoom(z === '+' ? zoom + 0.25 : z === '-' ? zoom - 0.25 : 1); };
  });
  swap.onclick = () => {
    mus = mus === 'madinah' ? 'short' : 'madinah';
    pages = pagesOf(mus);
    const k = pages.indexOf(Number(localStorage.getItem(posKey(mus))));
    i = k >= 0 ? k : 0;
    setZoom(1);
    paint();
  };
  $('#bqBack').onclick = () => { BQ.restoreScroll = BQ.savedScroll; go('/baqara'); };
  paint();
};

VIEWS['/baqara'] = async (view) => {
  view.innerHTML = '<div class="center" style="padding:40px 0;color:var(--muted)">جارٍ التحميل…</div>';
  let s;
  try { s = await bqLoad(); }
  catch (e) { view.innerHTML = '<div class="card center" style="padding:26px">' + esc(e.message || 'تعذّر التحميل') + '</div>'; return; }
  BQ.s = s; BQ.view = view;
  await bqLetters();
  bqRender();
  try {
    if (localStorage.getItem('bq_pending_celebrate') === '1' && s && !s._offline && s.today_done && s.current) {
      localStorage.removeItem('bq_pending_celebrate');
      setTimeout(() => bqCelebrate(s.current, s), 600);
    }
  } catch (e) { /* ignore */ }
  if (BQ.restoreScroll != null) {
    const y = BQ.restoreScroll; BQ.restoreScroll = null;
    setTimeout(() => window.scrollTo(0, y), 30);
  }
  if (s.ask) setTimeout(bqAskModal, 500);
};

VIEWS['/welcome'] = async (view) => {
  const saved = (await LDB.get('identity')) || {};
  view.innerHTML = `
  <section class="section" style="max-width:520px;margin-inline:auto">
    <div class="card">
      <h1 style="margin:0 0 6px">أهلًا بك في الختمة الشهرية والسنوية</h1>
      <p class="muted" style="margin:0 0 18px">اكتب اسمك الثلاثي أو كنيتك، وابدأ ختمتك الشهرية والسنوية.</p>
      <div class="field"><label>الاسم الثلاثي أو الكنية (بالعربي أو الإنجليزية)</label>
        <input class="input" id="wname" value="${esc(saved.name || '')}" placeholder="مثال: أحمد محمد علي أو أبو محمد" autocomplete="name">
        <p class="hint" style="margin-top:6px">الكنية مقبولة لمن لا يرغب في إظهار اسمه الحقيقي على البطاقات.</p></div>
      <div class="field"><label>${TG_ICON} اختر اسم مستخدم بالانجليزي لنفسك</label>
        <input class="input" id="wtg" dir="ltr" value="${esc(saved.tgUser || '')}" placeholder="username" autocomplete="off">
        <p class="hint" style="margin-top:6px">حروف إنجليزية وأرقام ومسافات، من 4 إلى 32 حرفًا. الاسم ده هو اللي تدخل بيه في أي وقت، ومش لازم يكون نفس اسمك على تليجرام.</p></div>
      <div class="field"><label>ذكر أم أنثى؟</label>
        <div class="seg" role="radiogroup" aria-label="الجنس">
          <label class="seg-opt"><input type="radio" name="wgender" value="male"><span>ذكر</span></label>
          <label class="seg-opt"><input type="radio" name="wgender" value="female"><span>أنثى</span></label>
        </div>
        <p class="hint" style="margin-top:6px">بطاقة الرجال تُنشر تلقائيًا في مجموعة الرجال، وبطاقة النساء تُنشر تلقائيًا في مجموعة النساء. النشر يتم أول ما تسجّل ورد اليوم، من غير أي خطوة زيادة.</p></div>
      <div class="field"><label>كلمة المرور</label>
        <input class="input" id="wpass" type="password" autocomplete="new-password" minlength="8" placeholder="8 أحرف على الأقل">
        <p class="hint" style="margin-top:6px">تُكتب مرة واحدة فقط، وتُحفظ مشفّرة، وتدخل بها في أي وقت من أي جهاز، ويعود تقدّمك.</p></div>
      <button class="btn btn-primary" id="wsave" style="width:100%">حفظ</button>
      <p class="hint" style="margin-top:12px">تقدّمك مربوط باسم المستخدم، فإذا غيّرت جهازك فاكتب اسم المستخدم نفسه وكلمة المرور، ويعود تقدّمك.</p>
      <a class="btn-wa" href="https://whatsapp.com/channel/0029Vb5hTeFBfxo54kOCPs1Q" target="_blank" rel="noopener noreferrer">
        <span class="btn-wa-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A10 10 0 1 0 12 2Z"/><path fill="#fff" d="M8.9 7.2c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.5l.8 1.9c.1.3 0 .5-.2.7l-.5.6c-.2.2-.2.4-.1.6.4.7 1 1.4 1.6 1.9.6.5 1.3.9 2 1.2.2.1.4 0 .6-.1l.6-.7c.2-.2.4-.3.7-.2l1.8.9c.3.1.5.3.5.5v.6c0 .5-.3 1-.7 1.3-.5.4-1.2.6-1.9.5-1.2-.2-2.6-.8-3.9-1.8-1.2-1-2.3-2.3-2.9-3.6-.4-.9-.6-1.7-.5-2.4 0-.5.2-1 .4-1.4Z"/></svg></span>
        <span>قناة ختمتين على واتساب</span>
      </a>
    </div>
  </section>`;
  const askAltName = (sugg) => {
    const m = modal(`<h3 style="margin:0 0 8px">الاسم مستخدم بالفعل</h3>
      <p style="margin:0">لو ده حسابك، اكتب كلمة المرور الصح وادخل. أو نعمل لك حساب جديد بالاسم المقترح ده:</p>
      <div dir="ltr" style="margin:12px 0 0;padding:10px 12px;border:1px solid rgba(18,80,138,.18);border-radius:12px;background:#f4f8fd;color:#0b3a63;font:800 .98rem/1.55 Cairo,system-ui,sans-serif;text-align:center;overflow-wrap:anywhere;word-break:break-word;max-width:100%">${esc(sugg)}</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">
        <button class="btn btn-ghost" data-x style="flex:1 1 120px;min-width:0;white-space:normal">رجوع</button>
        <button class="btn btn-primary" data-ok style="flex:2 1 170px;min-width:0;white-space:nowrap">استخدم المقترح</button>
      </div>`);
    m.el.querySelector('[data-x]').onclick = () => { m.close(); const p = $('#wpass'); if (p) p.focus(); };
    m.el.querySelector('[data-ok]').onclick = () => { m.close(); submit(true); };
  };
  const submit = async (acceptSuggestion) => {
    const name = $('#wname').value.trim().replace(/\s+/g, ' ');
    const tgUser = $('#wtg').value.trim().replace(/^@/, '');
    const password = $('#wpass').value;
    const gEl = document.querySelector('input[name="wgender"]:checked');
    const gender = gEl ? gEl.value : '';
    if (name.trim().length < 2) return toast('اكتب اسمك أو كنيتك');
    if (!/^[a-zA-Z0-9_ ]{4,32}$/.test(tgUser) || !/[a-zA-Z0-9_]/.test(tgUser)) return toast('اسم المستخدم: حروف إنجليزية وأرقام ومسافات، من 4 إلى 32 حرفًا');
    if (password.length < 8) return toast('كلمة المرور 8 أحرف على الأقل');
    if (gender !== 'male' && gender !== 'female') return toast('اختر ذكر أو أنثى');
    const btn = $('#wsave'); btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
    const payload = { name, tgUser, password, gender, tz: tzGuess() };
    if (acceptSuggestion) payload.acceptSuggestion = true;
    try {
      const r = await api('/auth/enter', { method: 'POST', body: payload });
      const finalUser = (r && r.username) || tgUser;
      await LDB.set('identity', { name, tgUser: finalUser });
      const tgEl = $('#wtg'); if (tgEl) tgEl.value = finalUser;
      S.me = r.user; S.mePayload = null; S.offline = false;
      toast(r.created ? (r.username ? 'تم إنشاء حسابك باسم «' + r.username + '»' : 'تم إنشاء حسابك، فلنبدأ') : 'أهلًا بعودتك، تم استرجاع تقدّمك');
      go('/app'); route();
    } catch (e) {
      btn.disabled = false; btn.textContent = 'حفظ';
      if (e.status === 409 && e.data && e.data.code === 'username_taken' && e.data.suggestion) {
        askAltName(e.data.suggestion);
        return;
      }
      toast(e.message || 'تعذّر الحفظ، حاول مرة أخرى');
    }
  };
  $('#wsave').onclick = () => submit();
  $('#wtg').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  $('#wpass').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
};


/* ------------------------------ مشاركة الموقع ------------------------------ */
// نص المشاركة: كلام حسام حرفيًا كما وصله، بدون أي تعديل. الرابط جزء من النص، فما ينفعش يتبعت كحقل تاني.
const SHARE_MSG = "الحياة بغير القرآن صعبة ومتعبة.\n\nمع برنامج ختمتين، نختم القرآن كل شهر مرة، ونتدبر القرآن كل سنة مرة، وبعضنا يقرأ البقرة يوميًا فقط، انضم معنا ولو لم تقرأ إلا بعض الآيات، وشارك بالنشر واحتسب عظيم الأجر، فالقرآن مفتاح الخير والبركات.\n\n🔗 رابط المنصة:\nhttps://khatma.islamic1.workers.dev";
function shareSite() {
  if (navigator.share) {
    // نص واحد فقط: لو المنصة بتضيف الرابط لوحدها، إحنا مش بنبعت رابط تاني
    navigator.share({ text: SHARE_MSG }).catch((e) => {
      if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return;
      copyShareText();
    });
    return;
  }
  copyShareText();
}
function copyShareText() {
  const text = SHARE_MSG;
  const done = () => toast('تم نسخ الرسالة، الصقها في تليجرام أو واتساب');
  const legacy = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta); done();
    } catch (e) { toast('تعذّر النسخ، استخدم متصفحًا آخر'); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(legacy);
  } else legacy();
}
window.__shareSite = shareSite;

/* ------------------- الإشعارات والتثبيت (خانتان في صفحة الروابط) ------------------- */
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });
window.addEventListener('appinstalled', () => { deferredInstall = null; toast('تم تثبيت التطبيق على جهازك'); });

function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function pushState() {
  const supported = ('Notification' in window) && ('PushManager' in window) && ('serviceWorker' in navigator);
  if (!supported) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted' && localStorage.getItem('pushOn') === '1') return 'on';
  return 'off';
}
function notifyStateText(st) {
  if (st === 'on') return 'مفعّلة';
  if (st === 'denied') return 'ممنوعة من المتصفح';
  if (st === 'unsupported') return 'غير مدعومة';
  return 'غير مفعّلة';
}
function installStateText() {
  if (isStandalone()) return 'مثبَّت';
  if (deferredInstall) return 'اضغط للتثبيت';
  if (isIOS()) return 'من سفاري: مشاركة ← إضافة';
  return 'من المتصفح';
}
function renderLinkTiles(root) {
  const n = (root || document).querySelector('#notifyTile');
  if (n) {
    const st = pushState();
    const s = n.querySelector('.fc-state');
    if (s) s.textContent = notifyStateText(st);
    n.classList.toggle('is-on', st === 'on');
  }
  const i = (root || document).querySelector('#installTile');
  if (i) {
    const s = i.querySelector('.fc-state');
    if (s) s.textContent = installStateText();
    i.classList.toggle('is-on', isStandalone());
  }
}
function installHelp() {
  const ios = isIOS();
  const steps = ios
    ? ['افتح الموقع في متصفح سفاري (وليس في متصفح آخر).', 'اضغط زر المشاركة في شريط سفاري (المربع الذي يخرج منه سهم).', 'اختر «إضافة إلى الشاشة الرئيسية».', 'اضغط «إضافة» في أعلى اليمين.']
    : ['افتح قائمة المتصفح (النقاط الثلاث).', 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».', 'أكّد التثبيت، وستجد أيقونة «ختمتين» على شاشتك.'];
  const old = document.getElementById('installHelpBox');
  if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'installHelpBox';
  box.className = 'helpbox';
  box.innerHTML = `<div class="helpbox-in"><h3>تثبيت ختمتين على الشاشة الرئيسية</h3>
    <ol>${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
    <p class="hint">إن لم يظهر خيار التثبيت، فاستخدم سفاري على آيفون أو كروم على أندرويد.</p>
    <button class="btn btn-primary btn-sm" type="button" id="installHelpClose">فهمت</button></div>`;
  document.body.appendChild(box);
  box.querySelector('#installHelpClose').onclick = () => box.remove();
  box.onclick = (e) => { if (e.target === box) box.remove(); };
}
async function onNotifyTile(btn) {
  const st = pushState();
  if (st === 'on') { toast('إشعارات الورد اليومي مفعّلة بالفعل'); return; }
  if (st === 'denied') { toast('الإشعارات ممنوعة من إعدادات المتصفح. اسمح بها لهذا الموقع ثم أعد المحاولة'); return; }
  if (st === 'unsupported') { toast('هذا المتصفح لا يدعم الإشعارات، استخدم كروم أو سفاري على الجوال'); return; }
  btn.disabled = true;
  try {
    await enablePushNow();
    const rem = S.reminders || { time_local: defaultRemTime() };
    await api('/reminders', { method: 'PUT', body: { time_local: rem.time_local || defaultRemTime(), tz: tzGuess(), enabled: 1, channel: 'push', skip_if_done: 1 } });
    S.reminders = Object.assign({}, rem, { enabled: 1, channel: 'push' });
    toast('تم تفعيل إشعارات الورد اليومي');
  } catch (e) {
    toast((e && e.message) || 'تعذّر تفعيل الإشعارات، حاول مرة أخرى');
  }
  btn.disabled = false;
  renderLinkTiles(document);
}
async function onInstallTile(btn) {
  if (isStandalone()) { toast('التطبيق مثبَّت على جهازك بالفعل'); return; }
  // أول دوسة بتحاول تطلع برومبت المتصفح الحقيقي. لو المتصفح ما جهزش اللحظة دي، نستناه لحظة صغيرة قبل ما نعرض الشرح.
  if (!deferredInstall) {
    btn.disabled = true;
    for (let k = 0; k < 12 && !deferredInstall; k++) await new Promise((r) => setTimeout(r, 100));
    btn.disabled = false;
  }
  if (deferredInstall) {
    btn.disabled = true;
    try {
      deferredInstall.prompt();
      const ch = await deferredInstall.userChoice.catch(() => null);
      if (ch && ch.outcome === 'accepted') toast('تم تثبيت التطبيق');
    } catch (e) { installHelp(); }
    deferredInstall = null;
    btn.disabled = false;
    renderLinkTiles(document);
    return;
  }
  installHelp();
}
function bindLinkTiles(view) {
  const n = view.querySelector('#notifyTile');
  if (n) n.onclick = () => onNotifyTile(n);
  const i = view.querySelector('#installTile');
  if (i) i.onclick = () => onInstallTile(i);
  renderLinkTiles(view);
}


VIEWS['/'] = async () => {
  // مفيش صفحة تعريفية قبل التسجيل: الزائر يروح على فورم التسجيل، والمسجّل على لوحته
  go(S.me ? '/app' : '/welcome');
};

/* ---------------------------------- auth ---------------------------------- */
function authShell(inner) {
  return `<div style="max-width:520px;margin:0 auto">
    <div class="card" style="padding:28px">
      <div class="center" style="margin-bottom:16px">
        <img src="/logo.png" alt="ختمتي الشهرية" width="96" height="69" style="border-radius:12px">
      </div>
      ${inner}
    </div>
  </div>`;
}

/* ---- الدخول والتسجيل من صفحة الترحيب فقط: الاسم + اسم المستخدم ---- */
const authEntry = () => go(S.me ? '/app' : '/welcome');
VIEWS['/login'] = async () => { authEntry(); };
VIEWS['/register'] = async () => { authEntry(); };
VIEWS['/forgot'] = async () => { authEntry(); };
VIEWS['/reset'] = async () => { authEntry(); };

function tzGuess() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'; } catch { return 'Africa/Cairo'; }
}

let __mePromise = null;
/* وقت التذكير الافتراضي بعد الفجر: 5 صباحًا، و6 صباحًا في الدول الأوروبية */
function defaultRemTime() {
  const t = tzGuess();
  return /^Europe\//.test(t) ? '06:00' : '05:00';
}
async function loadMe(force = false) {
  // نداء واحد فقط لكل تحميل: الطلبات المتوازية تشترك في نفس الوعد، والنتيجة تُخزَّن بعد أول نجاح
  if (S.me && !force && S.mePayload) return S.mePayload;
  if (__mePromise && !force) return __mePromise;
  __mePromise = api('/me').then((r) => {
    S.me = r.user;
    S.reminders = r.reminders;
    S.config = { telegram: r.telegram_configured, push: r.push_configured, bot: r.bot_username };
    S.mePayload = r;
    return r;
  }).finally(() => { __mePromise = null; });
  return __mePromise;
}

const HIJRI_ORD_F = ['الأولى','الثانية','الثالثة','الرابعة','الخامسة','السادسة','السابعة','الثامنة','التاسعة','العاشرة','الحادية عشرة','الثانية عشرة'];
function khatmaOrdinal(day) {
  const m = Number(String((day && day.hijri_date) || '').split('-')[1]);
  return HIJRI_ORD_F[m - 1] || '';
}
function monthLabel(k) {
  return `${k.month_name} ${ar(k.hijri_year)}هـ`;
}

function localDateStr(dt) {
  const d = dt || new Date();
  const p2 = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
}
function isFutureDay(d) { return String(d.greg_date || '') > localDateStr(); }

function dayRow(d, khatma, opts = {}) {
  const isToday = d.greg_date === localDateStr();
  const locked = isFutureDay(d);
  const pill = d.status === 'done' ? '<span class="pill pill-ok">مكتمل</span>'
    : d.status === 'skipped' ? '<span class="pill pill-idle">لم أتممه</span>'
      : d.status === 'missed' ? '<span class="pill pill-warn">يوم فائت</span>'
        : '<span class="pill pill-idle">لم يبدأ</span>';
  const hd = d.hijri_date.split('-').map(Number);
  const btn = locked ? ''
    : d.status === 'done'
    ? `<button class="check" data-cardday="${d.id}" title="البطاقة"><svg viewBox="0 0 24 24" fill="none" stroke="#1f7a3d" stroke-width="2.6" style="opacity:1;transform:none"><path d="M20 6L9 17l-5-5"/></svg></button>`
    : `<button class="check" data-done="${d.id}" title="تسجيل القراءة"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg></button>`;
  return `<div class="day ${d.status} ${isToday ? 'today' : ''} ${locked ? 'locked' : ''}" data-day="${d.id}">
    <div class="num">${ar(d.day_number)}</div>
    <div class="dmain">
      <div class="dline">
        <strong class="pages">صفحة ${ar(d.page_from)} إلى ${ar(d.page_to)}</strong>
        <span class="pcount">(${countWord(d.pages, 'page', ar)} فقط)</span>
        ${isToday ? '<span class="pill pill-gold">اليوم</span>' : ''}
        ${pill}
        ${opts.actions && d.status !== 'done' && !locked ? (d.status === 'skipped'
          ? `<button class="mini" data-unskip="${d.id}">إرجاع اليوم</button>`
          : `<button class="mini" data-skip="${d.id}">لم أتممها</button>`) : ''}
      </div>
      <div class="meta"><strong style="color:var(--blue-800)">${esc(juzPhrase(d))}</strong> · ${ar(hd[2])} ${khatma ? esc(khatma.month_name) : ''} · ${gregShort(d.greg_date)}</div>
      ${d.ayah_from_text && !locked ? `<div class="ayah">من «${esc(d.ayah_from_text)}» <span class="ref">(${esc(d.ayah_from_surah)}: ${ar(d.ayah_from_num)})</span> إلى «${esc(d.ayah_to_text)}» <span class="ref">(${esc(d.ayah_to_surah)}: ${ar(d.ayah_to_num)})</span></div>` : ''}
    </div>
    <div class="dact">${btn}</div>
  </div>`;
}

function bindDayActions(root) {
  $$('[data-done]', root).forEach(b => b.onclick = () => { try { b.blur(); } catch (e) {} completeDay(b.dataset.done, b); });
  $$('[data-undo]', root).forEach(b => b.onclick = () => undoDay(b.dataset.undo));
  $$('[data-cardday]', root).forEach(b => b.onclick = () => { try { b.blur(); } catch (e) {} dayActionsModal(findDay(b.dataset.cardday)); });
  $$('[data-donestate]', root).forEach(b => b.onclick = () => { try { b.blur(); } catch (e) {} toast('اليوم مسجّل بفضل الله ✓'); });
  $$('[data-skip]', root).forEach(b => b.onclick = () => skipDay(b.dataset.skip));
  $$('[data-unskip]', root).forEach(b => b.onclick = () => unskipDay(b.dataset.unskip));
}


/* --------------------------- سؤال الجنس (مرة واحدة) --------------------------- */
function genderPromptHTML() {
  if (!S.me || S.me.gender) return '';
  return `
    <div class="card gcard" id="gcard" style="max-width:560px;margin:0 0 16px">
      <h3 style="margin:0 0 6px">ذكر أم أنثى؟</h3>
      <p class="hint" style="margin:0 0 12px">بطاقة الرجال تُنشر في مجموعة الرجال، وبطاقة النساء في مجموعة النساء. اختر مرة واحدة، ويُحفظ اختيارك على حسابك.</p>
      <div class="row"><button class="btn btn-primary btn-sm" type="button" data-g="male">ذكر</button><button class="btn btn-ghost btn-sm" type="button" data-g="female">أنثى</button></div>
    </div>`;
}
function bindGenderPrompt(view) {
  const card = view.querySelector('#gcard');
  if (!card) return;
  card.querySelectorAll('[data-g]').forEach((b) => {
    b.onclick = async () => {
      const g = b.getAttribute('data-g');
      card.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      try {
        await api('/me/gender', { method: 'POST', body: { gender: g } });
        S.me.gender = g;
        card.remove();
        toast(g === 'male' ? 'تم الحفظ: ذكر' : 'تم الحفظ: أنثى');
      } catch (e) {
        card.querySelectorAll('button').forEach((x) => { x.disabled = false; });
        toast(e.message || 'تعذّر الحفظ، حاول مرة أخرى');
      }
    };
  });
}

/* ---------------------- تحديث التطبيق (زر أسفل الهيدر) ---------------------- */
/* APP_VER لازم يساوي VER اللي في sw.js، عشان ما يظهرش تنبيه تحديث على أول تثبيت */
const APP_VER = 'kh-202';
const UP = { ready: false, busy: false };
function updatePillHTML() {
  return '<div class="up-row" id="upRow">'
    + '<span class="up-badge">في تحديث جديد</span>'
    + '<button class="up-btn" id="upBtn" type="button">'
    + '<span class="up-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20.4 12a8.4 8.4 0 1 1-2.5-6"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20.4 3.6v4.8h-4.8"/></svg></span>'
    + '<span class="up-t" id="upTxt">تحديث التطبيق</span>'
    + '<span class="up-dot" aria-hidden="true"></span>'
    + '</button></div>';
}
function upPaint() {
  const row = document.getElementById('upRow');
  const btn = document.getElementById('upBtn');
  const txt = document.getElementById('upTxt');
  if (!row || !btn || !txt) return;
  row.classList.toggle('is-new', !!UP.ready);
  btn.classList.toggle('is-new', !!UP.ready);
  txt.textContent = UP.busy ? 'جارٍ التحديث…' : (UP.ready ? 'تحديث الآن' : 'تحديث التطبيق');
  btn.disabled = !!UP.busy;
}
function upMark() {
  if (UP.ready) return;
  UP.ready = true;
  upPaint();
  let told = '';
  try { told = sessionStorage.getItem('khUpdTold') || ''; } catch (e) { /* ignore */ }
  if (told !== APP_VER) {
    try { sessionStorage.setItem('khUpdTold', APP_VER); } catch (e) { /* ignore */ }
    toast('في تحديث للتطبيق — اضغط «تحديث الآن»', 'gold');
  }
}
async function upApply() {
  if (UP.busy) return;
  if (!('serviceWorker' in navigator)) { location.reload(); return; }
  if (!navigator.onLine) { toast('التحديث يحتاج اتصالًا بالإنترنت'); return; }
  UP.busy = true; upPaint();
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) { try { await reg.update(); } catch (e) { /* ignore */ } }
    if (reg && navigator.serviceWorker.controller) {
      await new Promise((res) => {
        let done = false;
        const fin = () => { if (done) return; done = true; res(); };
        navigator.serviceWorker.addEventListener('controllerchange', fin);
        setTimeout(fin, 4000);
      });
    }
  } catch (e) { /* ignore */ }
  location.reload();
}
/* نقارن رقم نسخة app.js اللي في الصفحة الحالية باللي في الصفحة الجديدة من الشبكة.
   لا نقرأ sw.js هنا لأن عامل الخدمة يخدّم الملفات الثابتة من الكاش أولًا. */
function upMine() {
  const el = document.querySelector('script[src*="app.js"]');
  const m = el && String(el.src).match(/app\.js\?v=(\d+)/);
  return m ? m[1] : '';
}
async function upProbe() {
  try {
    const r = await fetch('/?up=' + Date.now(), { cache: 'no-store' });
    const t = await r.text();
    const m = t.match(/app\.js\?v=(\d+)/);
    const mine = upMine();
    return !!(m && mine && m[1] !== mine);
  } catch (e) { return false; }
}
async function upCheck() {
  if (!('serviceWorker' in navigator) || !navigator.onLine) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    if (await upProbe()) { upMark(); try { reg.update().catch(() => {}); } catch (e) { /* ignore */ } return; }
    await reg.update();
  } catch (e) { /* ignore */ }
}
async function upPress() {
  if (UP.ready) return upApply();
  if (!navigator.onLine) { toast('التحديث يحتاج اتصالًا بالإنترنت'); return; }
  UP.busy = true; upPaint();
  await upCheck();
  if (!UP.ready) await new Promise((r) => setTimeout(r, 1200));
  UP.busy = false;
  upPaint();
  if (UP.ready) return upApply();
  toast('أنت على آخر نسخة من التطبيق');
}
function upBind() {
  const btn = document.getElementById('upBtn');
  if (!btn) return;
  btn.onclick = upPress;
  upPaint();
  if (!('serviceWorker' in navigator)) return;
  upCheck();
}

const QUOTES = [
  "قال رسول الله ﷺ: «خيركم من تعلم القرآن وعلمه». رواه البخاري.",
  "قال رسول الله ﷺ: «اقرؤوا القرآن فإنه يأتي يوم القيامة شفيعًا لأصحابه». رواه مسلم.",
  "قال رسول الله ﷺ: «من قرأ حرفًا من كتاب الله فله به حسنة، والحسنة بعشر أمثالها». رواه الترمذي.",
  "قال رسول الله ﷺ: «الماهر بالقرآن مع السفرة الكرام البررة». متفق عليه.",
  "قال رسول الله ﷺ: «والذي يقرأ القرآن ويتتعتع فيه وهو عليه شاق له أجران». متفق عليه.",
  "قال رسول الله ﷺ: «إن الله يرفع بهذا الكتاب أقوامًا ويضع به آخرين». رواه مسلم.",
  "قال رسول الله ﷺ: «تعاهدوا القرآن، فوالذي نفس محمد بيده لهو أشد تفلتًا من الإبل في عقلها». متفق عليه.",
  "قال رسول الله ﷺ: «لا حسد إلا في اثنتين: رجل آتاه الله القرآن فهو يقوم به آناء الليل وآناء النهار». متفق عليه.",
  "قال رسول الله ﷺ: «يقال لصاحب القرآن: اقرأ وارتق ورتل كما كنت ترتل في الدنيا، فإن منزلتك عند آخر آية تقرؤها». رواه أبو داود والترمذي.",
  "قال رسول الله ﷺ: «مثل الذي يقرأ القرآن وهو حافظ له مع السفرة الكرام البررة». متفق عليه.",
  "قال رسول الله ﷺ: «اقرؤوا الزهراوين: البقرة وسورة آل عمران». رواه مسلم.",
  "قال رسول الله ﷺ: «إنما مثل صاحب القرآن كمثل صاحب الإبل المعقلة، إن عاهد عليها أمسكها، وإن أطلقها ذهبت». متفق عليه.",
  "قال رسول الله ﷺ: «من نام عن حزبه، أو عن شيء منه، فقرأه فيما بين صلاة الفجر وصلاة الظهر، كتب له كأنما قرأه من الليل». رواه مسلم.",
  "قال رسول الله ﷺ: «اقرؤوا سورة البقرة، فإن أخذها بركة وتركها حسرة». رواه مسلم.",
  "قال رسول الله ﷺ: «إن البيت الذي تُقرأ فيه سورة البقرة لا يدخله الشيطان». رواه مسلم في حديث بمعناه ضمن فضائل السورة.",
  "قال رسول الله ﷺ: «مثل المؤمن الذي يقرأ القرآن مثل الأترجة، ريحها طيب وطعمها طيب». متفق عليه.",
  "قال رسول الله ﷺ: «مثل الذي لا يقرأ القرآن كالتمرة، لا ريح لها وطعمها حلو». متفق عليه.",
  "قال رسول الله ﷺ: «خير الحديث كتاب الله، وخير الهدي هدي محمد». رواه مسلم.",
  "قال رسول الله ﷺ: «من قام بعشر آيات لم يكتب من الغافلين». رواه أبو داود، وصححه عدد من أهل العلم.",
  "قال رسول الله ﷺ: «اقرأ القرآن في كل شهر». وفي الحديث توجيه إلى المداومة على التلاوة وعدم هجرها. متفق عليه بألفاظه في قصة عبد الله بن عمرو.",
  "قال عثمان بن عفان رضي الله عنه: «لو طهرت قلوبنا ما شبعت من كلام الله».",
  "قال عبد الله بن مسعود رضي الله عنه: «لا تنثروه نثر الدقل، ولا تهذوه هذ الشعر، قفوا عند عجائبه، وحركوا به القلوب». ورد عنه في آثار قراءة القرآن.",
  "قال عبد الله بن عباس رضي الله عنهما: «لأن أقرأ سورة وأرتلها أحب إلي من أن أقرأ القرآن كله هذرمة».",
  "قال الحسن البصري رحمه الله: «نزل القرآن ليُتدبر ويُعمل به، فاتخذوا تلاوته عملًا».",
  "قال وهيب بن الورد رحمه الله: «لم نجد شيئًا أرق لهذه القلوب ولا أشد استجلابًا للحق من قراءة القرآن لمن تدبره».",
  "قال شيخ الإسلام ابن تيمية رحمه الله: «المطلوب من القرآن هو فهم معانيه والعمل به، فإن لم تكن هذه همته لم يكن من أهل العلم والدين».",
  "قال شيخ الإسلام ابن تيمية رحمه الله: «من تدبر القرآن طالبًا منه الهدى تبين له طريق الحق».",
  "قال الإمام ابن القيم رحمه الله: «فلا شيء أنفع للقلب من قراءة القرآن بالتدبر والتفكر».",
  "قال الإمام ابن القيم رحمه الله: إن القرآن يورث القلب المحبة والشوق والخوف والرجاء والإنابة والتوكل والصبر وسائر الأحوال التي بها حياة القلب وكماله.",
  "قال الإمام النووي رحمه الله: ينبغي للقارئ أن يكون شأنه الخشوع والتدبر والخضوع، فهذا هو المقصود المطلوب.",
  "قال الحسن البصري رحمه الله: «يا ابن آدم، كيف يرق قلبك، وإنما همتك في آخر السورة؟».",
  "قال إبراهيم بن يزيد النخعي رحمه الله: كانوا يعظمون كتاب الله ويكرهون تصغير المصحف.",
  "قال ابن رجب الحنبلي رحمه الله: من أعظم ما يحصل به محبة الله تعالى من النوافل تلاوة القرآن، وخصوصًا مع التدبر.",
  "قال ابن حجر رحمه الله: القراءة بالتدبر أعظم أجرًا.",
  "قال ابن القيم رحمه الله: قراءة القرآن بالتدبر من أعظم أسباب حياة القلب وصلاحه.",
  "قال شيخ الإسلام ابن تيمية رحمه الله: قراءة القرآن وتدبره من أقوى الأسباب المانعة من المعاصي.",
  "قال ابن مسعود رضي الله عنه: «إن هذه القلوب أوعية، فاشغلوها بالقرآن ولا تشغلوها بغيره». يُروى عنه بألفاظ متعددة.",
  "قال أحد السلف: «إذا أردت صلاح قلبك فأكثر من قراءة القرآن».",
  "قال بعض السلف: «القرآن ربيع القلوب».",
  "قال بعض أهل العلم: «من جعل القرآن أنيسه لم يستوحش من قلة الأنيس».",
  "قال الإمام ابن القيم رحمه الله: «هجر القرآن أنواع: هجر سماعه والإيمان به، وهجر العمل به، وهجر تحكيمه، وهجر تدبره وتفهمه». من كتاب الفوائد بمعناه.",
  "قال شيخ الإسلام ابن تيمية رحمه الله: إن تدبر القرآن من أعظم أسباب الهداية والانتفاع بكلام الله.",
  "قال بعض السلف: «من أحب أن يكلمه الله فليقرأ القرآن».",
  "قال بعض السلف: «دواء القلوب خمسة: قراءة القرآن بالتدبر والتفكر». يُروى ضمن كلام إبراهيم الخواص.",
  "قال الإمام ابن القيم رحمه الله: «القرآن هو الشفاء النافع للداء المزيل لمرض القلوب».",
  "لا تجعل يومك يمر دون أن تقرأ كلام الله، فهناك قلب ينتظر أن تحييه آية.",
  "افتح مصحفك الآن، فربما تكون الآية القادمة هي ما تحتاجه روحك منذ زمن.",
  "لا تنتظر أن تشعر بالنشاط حتى تقرأ القرآن، اقرأ وستجد في المداومة خيرًا عظيمًا.",
  "دقائق تقضيها مع القرآن خير من ساعات تضيع في أمور لن تنفعك في آخرتك.",
  "لا تسمح للانشغال بالدنيا أن يسرق منك أعظم لحظات يومك: لحظات الوقوف مع كلام الله.",
  "كل يوم تقرأ فيه القرآن هو يوم تستثمره في آخرتك.",
  "لا تقل: سأقرأ عندما أتفرغ، بل اجعل للقرآن وقتًا لا تسمح لأحد أن يسرقه منك.",
  "ربما تنسى كل ما قرأت اليوم، لكن الأجر عند الله لا يضيع.",
  "لا تحرم قلبك من القرآن بسبب انشغال جسدك بالدنيا.",
  "اجعل القرآن أول اهتماماتك، ولا تجعله آخر ما يتبقى من وقتك.",
  "إذا وجدت نفسك تتكاسل عن الورد، فتذكر أنك تتكاسل عن كلام رب العالمين!",
  "لا تجعل هاتفك يسرق منك وقت القرآن، أعطِ كلام الله بعضًا من وقتك.",
  "افتح المصحف ولو لعشر دقائق، فالبداية الصغيرة قد تكون بداية تغيير كبير في حياتك.",
  "لا تترك وردك اليومي من أجل تعب عابر، فالقلب يحتاج إلى القرآن في كل الأحوال.",
  "كل آية تقرؤها عبادة، وكل حرف لك به حسنة، فلا تستهِن بالقليل.",
  "ليس المطلوب أن تقرأ كثيرًا في يوم وتنقطع أيامًا، بل أن تثبت على عمل صالح.",
  "لا تجعل يومك ينتهي قبل أن تمنح قلبك نصيبه من القرآن.",
  "إذا وجدت وقتًا لتصفح الهاتف، فستجد وقتًا لقراءة بضع آيات من كتاب الله.",
  "لا تنتظر رمضان حتى تعود إلى القرآن، ابدأ اليوم، فرب رمضان القادم ليس مضمونًا لك.",
  "القرآن ليس عبئًا على يومك، بل هو من أعظم ما يعينك على صلاح يومك.",
  "لا تجعل الشيطان ينتصر عليك كل يوم بحجة أنك متعب أو مشغول.",
  "ربما تكون آية واحدة بتدبر سببًا في تغيير حياتك كلها.",
  "لا تقارن وردك بورد غيرك، المهم ألا تهجر كتاب الله.",
  "إذا انقطعت بالأمس، فلا تسمح لانقطاع الأمس أن يتحول إلى انقطاع اليوم.",
  "كلما شعرت بالفتور، تذكر أن الاستمرار على الطاعة يحتاج إلى مجاهدة وصبر.",
  "لا تنتظر أن يصبح قلبك صالحًا حتى تقرأ القرآن، بل اقرأ القرآن واطلب من الله صلاح قلبك.",
  "اجعل لك موعدًا يوميًا مع القرآن، فكما لا تنسى طعام جسدك، لا تنسَ غذاء روحك.",
  "لا تسمح للدنيا أن تأخذ منك وقتًا أكثر مما تستحق، واجعل للآخرة نصيبًا من يومك.",
  "ربما تكون اليوم مشغولًا، لكن هل ستجد وقتًا تقف فيه بين يدي الله يوم القيامة؟",
  "لا تترك وردك حتى لو لم تقرأ إلا صفحة واحدة، فالمداومة خير عظيم.",
  "اجعل علاقتك بالقرآن علاقة يومية، لا علاقة موسمية تظهر في رمضان وتختفي بعده.",
  "لا تترك مصحفك مغلقًا بينما تفتح هاتفك عشرات المرات كل يوم.",
  "كلما قرأت القرآن اقتربت من الخير، فلا تحرم نفسك هذا الباب العظيم.",
  "لا تجعل الكسل أقوى من إرادتك في طاعة الله.",
  "القرآن ينتظرك، فمتى ستعود إلى أعظم كتاب أنزله الله؟",
  "إذا أردت أن تبدأ صفحة جديدة مع الله، فابدأها بالمحافظة على كتاب الله.",
  "لا تقل إن وردك قليل، بل احمد الله أنك ما زلت تقرأ، ثم اجتهد في الزيادة.",
  "لا تؤجل وردك حتى آخر الليل، فقد يغلبك النوم وتفوتك فرصة عظيمة.",
  "عندما تفتح المصحف، تذكر أنك تقرأ كلام رب العالمين، فلا تجعل القراءة عادة بلا قلب.",
  "لا يوجد يوم لا تحتاج فيه إلى هداية القرآن.",
  "اجعل القرآن صاحبك في الرخاء، تجده زادًا لك في الشدائد بإذن الله.",
  "لا تسمح لمشاغل الحياة أن تجعلك غريبًا عن كتاب ربك.",
  "كل يوم يمر دون قراءة القرآن هو فرصة للخير فاتتك، فلا تجعل الغد مثل الأمس.",
  "إذا كنت تستطيع قراءة الرسائل لساعات، فأنت تستطيع أن تمنح القرآن دقائق من وقتك.",
  "لا تنتظر من يذكرك كل يوم، كن أنت من يحافظ على عهده مع القرآن.",
  "لا تجعل وردك مرتبطًا بمزاجك، فالعبادات تحتاج إلى صدق ومجاهدة واستمرار.",
  "اجعل لك نصيبًا من القرآن في الصباح، ونصيبًا من التدبر في يومك.",
  "لا تترك القرآن بسبب ذنب ارتكبته، بل عُد إلى الله وتُب إليه وأقبل على كتابه.",
  "مهما كثرت ذنوبك، لا تجعلها سببًا لهجر القرآن، بل اجعل القرآن طريقًا للتوبة والهداية.",
  "تذكر أن دقائقك في الدنيا معدودة، فاجعل بعضها في تلاوة كلام الله.",
  "لا تبحث عن البركة في وقتك وأنت تحرم يومك من أعظم أسباب الخير.",
  "ابدأ وردك الآن، ولا تقل بعد قليل؛ فالتسويف باب واسع للحرمان.",
  "لا تجعل آخر عهدك بالقرآن آيات قرأتها منذ أيام، جدد عهدك معه كل يوم.",
  "قد تنسى همومك وأنت تقرأ، وقد تجد في آية ما يغير نظرتك إلى الحياة، فلا تحرم نفسك.",
  "اجعل القرآن رفيق حياتك، حتى تلقى الله وأنت من أهل القرآن الذين يتلونه ويعملون به.",
  "(إن أبقى الناس عقولًا قَرَأَةُ\nالقرآن).\nعبدالملك بن عمير",
  "من قرأ القرآن لم يرد إلى أرذل\nالعمر، ثم تلا: ﴿لَكَيْلَا يَعْلَمَ مِنْ\nبَعْدَ عِلْمٍ شَيْئًا﴾.\nعكرمة بن عبدالله",
  "(إن لم يحصل التدبر إلا\nبترداد الآية، فَلْيُرَدِّدها).\nابن قدامة",
  "(إن هذه القلوب أوعية\nفاشغلوها بالقرآن، ولا\nتشغلوها بغيره).\nابن مسعود رضي الله عنه",
  "(المطلوب من القرآن هو فهم\nمعانيه، والعمل به، فإن لم تكن\nهذه هِمَّةَ حافظه لم يكن من أهل\nالعلم والدين، والله سبحانه أعلم).\nابن تيمية",
  "(الإنسان إذا قرأ القرآن وتدبَّره كان\nذلك من أقوى الأسباب المانعة له من\nالمعاصي أو بعضها...، وقال رحمه\nالله: مَنْ تَدبَّر القرآن طالبًا منه الهدى\nتبيَّن له طريق الحق).\nابن تيمية",
  "(ومن أعظم ما يحصل به محبة\nالله تعالى من النوافل: تلاوة\nالقرآن، وخصوصًا مع التدبُّر).\nابن رجب",
  "(لو أن قلوبنا طهرت ما\nشبعت من كلام الله).\nعثمان رضي الله عنه",
  "(مَنْ أَحَبَّ القرآن فقد\nأَحَبَّ الله).\nسفيان بن عيينة",
  "(من لم يردعه القرآن والموت،\nلو تناطحت الجبال بين يديه لم\nيرتدع).\nالحسن بن عبد العزيز",
  "(القرآن لا يجد حلاوته ولا\nيذوق طعمه إلا القلب\nالمطهر من الأنجاس).\nابن القيم",
  "(صوت القرآن يُسكِّن النفوس\nويُطمئنها ويُوقرها، وصوت\nالغناء يستفزها ويُزعجها\nويُهيجها).\nابن القيم",
  "(القرآن العظيم أعظم رحمة\nرَحِمَ بها الرحمنُ عباده، فَمَنْ\nقَبِلَها فقد قَبِلَ خير الواهب،\nوفاز بأعظم المطالب\nوالرغائب).\nابن سعدي",
  "(كلام الله كله هُدًى، وكله\nشفاء، وكله نور، وكله\nحكمة وبيان).\nابن جبرين",
  "(لا شيء أعظم بركة من هذا\nالقرآن، فإن كل خير ونعمة\nوزيادة دينية أو دنيوية، أو\nأخروية، فإنها بسببه، وأثر\nمن العمل به).\nابن سعدي",
  "(الوصية بكتاب الله إكثارًا من\nتلاوته بالليل والنهار، وتدبّرًا\nله، وعملًا به، ورجوعًا إليه في\nكل شيء؛ لأنه خير كتاب،\nوأفضل كتاب، وأصدق كتاب).\nابن باز",
  "(الإنسان لو عمل بالقرآن\nوإن لم يكن يحفظه فهو\nمن أهل القرآن ومن\nالمتمسكين به).\nصالح الفوزان",
  "(أعظم ما يصد المرء\nعن القرآن: النظر،\nوالغناء).\nصالح آل الشيخ",
  "القراءة اليومية للقرآن\nترسخ لك الأصول الشرعية\nوالثوابت المرعية\nفلا تتغير عندك المبادئ والأساسات\nبل تجدك سريع التوبة وجمع الحسنات\nولم تهتم بالماديين\nبل تنتظر لقاء رب العالمين",
  "أعلم أن القرآن نجاة\nلكني لا أستطيع القراءة\nفما الحل؟!",
  "الذنوب منعتنا\nأكثر من الاستغفار والحوقلة\nوستجد الإعانة من الله",
  "لا تحرم قلبك\nأن يَرْتَوي يومًا\nبقراءة القرآن.",
  "لا تحرم عينيك\nأن تَكْتَحل يومًا\nبقراءة القرآن.",
  "أربعة لا تتركهم في حياتك :\n١- لا تترك الشُّكر فتحرم الزيادة\n﴿ولئن شَكَرْتُم لأزيدنَّكم﴾.\n٢- لا تترك ذكر الله فتحرم ذكر الله لك\n﴿فاذكروني أذكركم﴾.\n٣- لا تترك الدُّعاء فتحرم الاستجابة\n﴿ادْعُونِي أَسْتَجِبْ لَكُمْ﴾.\n٤- لا تترك الاستغفار فتحرم النجاة\n﴿وَمَا كَانَ اللَّهُ مُعَذِّبَهُمْ\nوَهُمْ يَسْتَغْفِرُونَ﴾.\n\n﴿وَيُسْئَلُونَكَ عَنِ الْجِبَالِ\nفَقُلْ يَنسِفُهَا رَبِّي نَسْفًا﴾.\nهمومك التي ظننتها لن تزول؛\nأحزانك التي ظننتها ستطول،\nجميعها ستتلاشى وتنتهي للأبد،\nمثلما أنَّ الله قادر على\nأن ينسف الجبال بصلابتها؛\nفكذلك الهموم لا يُعجزه كشفها وإزالتها،\nمن تدبّر هذه الآية أغلق عن روحه نوافذ الألم،\nوذاق بها طعم التَّعيم والأمل.",
  "زحام أعمالك لا يخففه\nإلا زحامه بوردك من القرآن\nفقد توارد بالتجارب وكلام السلف\nوبالقرآن قبل ذلك\nأنه ما زاد أحد في مقدار تلاوته\nإلا زيد له في إنجازاته،\nوهذا هو معنى البركة،\nفكلما ضاق وقتك\nوسِّعه بالقرآن.",
  "ما ضاع حزبك\nإلا بذنب\nفاستغفر واستدرك.",
  "إذا سعيت في إقناع\nكل شهر شخصًا واحدًا\nبأن يقترب من القرآن،\nويختمه كل شهر مرة،\nفستحمد العاقبة\nيوم القيامة بجبال\nمن الأجور والحسنات،\nوالكثير محتاج للقرآن.",
  "من صور تعظيم القرآن\nأنك إذا مررت بمقطع تلاوة في وسائل\nالتواصل أن لا تتجاوزه\nحتى تكمل على الأقل الآية،\nفلا تعمل للمقطع (تخطي)أو(skip)\nحتى تتم الآية فلن يأتي شيء\nأجمل وأعظم وأنفع\nمن القرآن.",
  "كثير من الأشياء\nتتوهم أنها هامة وضرورية\nفي بداية يومك،\nوفي الحقيقة\nلن تأتي أهم من استفتاح يومك\nبقراءة القرآن،\nفقدم الأهم على المهم\nوالعاجل على الآجل.",
  "والله لا يختم القرآن\nفي الشهر مرة أو أكثر إلا شخص:\n١- جادٌّ في الحياة\n٢- مرتبٌ ومنظمُ الأوقات\n٣- موفقٌ عرف حقيقة الدنيا",
  "بركة القرآن في البيوت\nقال أبو هريرة رضي الله عنه:\n(إن البيت ليتسع على أهله، وتحضره الملائكة\nوتهجره الشياطين، ويكثر خيره؛\nإن يقرأ فيه القرآن،\nوإن البيت ليضيق على أهله، وتهجره الملائكة\nوتحضره الشياطين، ويقل خيره؛\nإن لم يقرأ فيه القرآن).",
  "التلاوة طريقك للحفظ\nغالبًا من لم يستطع ختم القرآن\nتلاوة كل شهر مرة\nفلن يستطيع حفظ القرآن؛\nلأن من لم يستطع حبس نفسه للتلاوة\nعشرين دقيقة في اليوم،\nفلن يستطيع أن يحبس نفسه\nللحفظ والمراجعة والتكرار\nفالصبر على الحفظ\nأضعاف الصبر على التلاوة\nوالتلاوة طريقك للحفظ.",
  "إذا أحببت أحدًا\nفدلّه على القرآن،\nوالقرآن سيكشف\nله بحار الخيرات\nوالبركات.",
  "القراءة اليومية للقرآن ترسخ لك\nالأصول الشرعية، والثوابت المرعية،\nفلا تتغير عندك المبادئ والأساسات،\nبل تجدك سريع التوبة وجمع\nالحسنات، ولم تهتم بالماديين، بل\nتنتظر لقاء رب العالمين.",
  "(إن العبد ليحرم الرزق بسبب\nالذنب يصيبه).\nأعظم أنواع الرزق القرآن، وأشد\nأنواع الحرمان هجر القرآن.",
  "اختم القرآن كل أسبوع، فإن لم\nتستطع فكل شهر أو شهرين، فإن\nلم تستطع فاقرأ البقرة يوميًا أو\nشهريًا، فإن لم تستطع فلا تنام إلا\nوقد قرأت على الأقل ولو صفحة\nمن القرآن.",
  "الحياة بغير القرآن\nصعبة ومتعبة\nخاصة في هذا الزمن.",
  "لا تبتعد عن القرآن\nإذا لم تستطع حفظ القرآن،\nفلا تغلق على نفسك الباب\nوتبتعد عن القرآن،\nاقترب من تلاوة القرآن\nآناء الليل وأطراف النهار،\nواختمه ولو في الشهر مرة",
  "ظلمة القبر\nوشفاعة القرآن لك فيه\nتستحق أن تفني ساعات\nمن يومك لتلاوة القرآن.",
  "من علامات التوفيق\nالاقتراب من القرآن،\nومن علامة الحرمان\nالابتعاد عن القرآن.\nأسأل الله أن يجعله\nربيع قلبك",
  "قد يُفْتَح عليك\nفي حفظ القرآن،\nفلا تُغلب بترك تلاوته،\nوعليك بختمه\nولو في الشهر مرة",
  "ليس شرطًا\nأن تحفظ القرآن،\nولكن من المهم\nأن تختم القرآن تلاوة\nكل شهر ولو مرة.",
  "قاعدة حياتية:\nأغلب من عندهم\nختمة تلاوة شهرية\nفمعرفتهم ومتابعتهم\nللتاريخ الهجري قوية،\nوحياتهم وأوقاتهم وعبادتهم\nمرتبة وعزيزة.",
  "عود نفسك\nأن لا تقرأ القرآن إلا على طهارة،\nولا تجعل هذه العادة\nعائقة لك عن القراءة\nإن لم تتيسر أو تثقلت عليك الطهارة.",
  "مما يعينك على كثرة ذكر الله= إلزام نفسك\nبأعداد وصفحات معلومة من الآيات والأذكار\nترتيبًا لها، لا اعتقادا لفضيلة تلك الأعداد\nبعينها.\n\nوإذا انتهيت من وردك الخاص المعلوم، لا\nيعني أن تتوقف عن كثرة ذكر الله طيلة اليوم.\n\n﴿وَالذَّاكِرِينَ اللَّهَ كَثِيرًا وَالذَّاكِرَاتِ\nأَعَدَّ اللَّهُ لَهُمْ مَغْفِرَةً وَأَجْرًا عَظِيمًا﴾.",
  "أعظم علاج لمن ابتلي\nباطلاق البصر في الحرام\nأو التفاهات\nإدامة النظر في قراءة القرآن\nوالاستكثار من الختمات.",
  "قراءة القرآن ليس لها علاقة\nبجمال الصوت\nأو تعليم القرآن\nأو إمامة المسجد\nأو بجودة القراءة والأداء\n\nبل كل مسلم محتاج لقراءة القرآن\nمهما كانت حاله وتعددت أوضاعه\n\nفلا تترك قراءة القرآن\nمهما كان الأمر",
  "لابد أن تجاهد نفسك\nعلى قراءة القرآن\nكما تجاهدها\nعلى تصفح رسائل\nوسائل التواصل\n\n{وَالَّذِينَ جَاهَدُوا فِينَا\nلَنَهْدِيَنَّهُمْ سُبُلَنَا}",
  "يسعد المرء إذا قرأ القرآن\nيوم الجمعة وفي رمضان،\nفكيف ستكون سعادته\nإذا فعل ذلك كل يوم طيلة العام.\n\nاللهم لا تبعدنا عن القرآن\nولا تحرمنا الاقتراب منه.",
  "من حق نفسك\nأن تعودها على قراءة القرآن يوميًا،\nوليس في يوم الجمعة ورمضان فقط.\nقال ﷺ: (وإن لنفسك عليك حقًا).",
  "أنت بخير،\nوستزال بخير،\nوستنال أفضل الخير\nما دمت مع القرآن.",
  "قد يعينك الله على دعم حلقات القرآن بالمال،\nوعلى طباعة المصاحف ونشرها في بلاد الإسلام،\nوعلى تعليم ومنح الإجازات والشهادات لأهل\nالقرآن،\nلكنك قد لا تعان على تلاوة القرآن وختمه\nفي الشهر مرة وربما حتى في رمضان،\nفإنما هي مراتب ودرجات ونور من رب الأرض\nوالسماوات، فاسأل الله أن يعينك على الاستكثار\nمن الختمات،\nوأن يجعل لك من كل سهم نصيبًا،\nومن كل نهر مشربًا.",
  "إذا كانت قراءة القرآن عليك ثقيلة،\nفاطلب من الله أن يُليّن ويسهل\nويخفف عليك قراءة القرآن،\nفقد جعل الله الحديد لداوود\nعليه السلام لينًا،\nفكيف بالقرآن اليسير الْمُيَسَّر؟!",
  "قصة حرمان وخسران\nيجد وقتا لكل شيء إلا القرآن إذا قيل له\nاقرأ قال: قرأ قال:\n(ما عندي وقت)\nإذا لم يحزم مع نفسه مع القرآن ويتخفف\nمن وسائل الأعلام فسيعض أصابع الندم\nيوما من الأيام.",
  "- اللى ع الشمال دة منهج مادتين ذاكرتهم فى مده(شهور) ،\nفهمتهم و ذاكرتهم و امتحنت فيهم و نسبة استيعابي ممكن تكون\nوصلت 85% .\n- واللي ع اليمين ده منهج برضو ، ربنا مديهولي من يوم ما\nاتولدت و لو امتحني فيه اي حد دلوقتي ممكن نسبة استيعابي\nمتتجوزش 5% منه .\n- اللى ع الشمال ده هيحدد مصيري لمدة 25سنة مثلاً .\nواللي ع اليمين هيحدد مصيري مالا نهاية.\nأكتر حاجة بتخوفني في حياتي إني أموت و انا لسة حتى مش فاهم\nمعاني الآيات اللي نزلت عشان أعيش بيها\n- المشكلة دي مش مشكلتي انا بس ، مشكلة جيل كامل سواء\nمتدينين او مش متدينين ، بيوصلوا او مبيوصلوش ، منتقبة ولا\nمحجبة ولا بشعرها إلا من رحم الله\n، لو ربع الوقت بس اللي بنضيعه علي السوشيال ميديا في أقل من\nسنة هنبقي فاهمين كتاب الله وحافظينه.\n\nمنقول",
  "ستبقى تائهًا مشتتًا مبعثرًا\nمهمومًا مغمومًا ضعيف الإنجاز، سريع\nالاستفزاز، قليل البركة، دائم التفكير، كثير\nالتأخير، عديم التأثير = حتى تقترب من\nالصلاة والقرآن ثم تتبدد تلك كلها.\nلا تنتظر التغيير حتى تتغير،\n﴿إن الله لا يغير ما بقوم حتى يغيروا ما\nبأنفسهم﴾.",
  "مشغوووول جدا\nما عندك وقت زايد\nاقترب من قراءة القرآن\nثم انظر كيف تحيط بك\nالبركااااات والخيرااااات\nفي الأوقااااات\nوبقية أمور الحياة",
  "سيصرفك الشيطان عند قراءة\nالقرآن إلى بر الوالدين،\nوالاستغفار والتسبيح وبعض\nالأعمال الصالحة، احذر ثم احذر\nمن خداعه وخُطواته فهو يعلم\nأثر القرآن وبركته عليك لذلك بك\nيمكر، ولك يصرف.",
  "إذا لم يكن ضمن خططتك\nالشخصية السنوية عناية\nبالقرآن، فخططتك تحتاج\nإلى مراجعة فقد تبوء بنزع\nالبركة والحرمان.",
  "ليس شرطًا أن تحفظ\nالقرآن، ولكن من المهم\nأن تختم القرآن تلاوة\nكل شهر ولو مرة.",
  "إذا لم تستطع\nحفظ القرآن\nفلا تترك تلاوته."
];

/* التبديل: نص عشوائي في كل زيارة أو تحديث للصفحة، وتبديل عشوائي تاني كل ٣٠ دقيقة لو الصفحة مفتوحة،
   وبدون أن يتكرر نفس النص مرتين ورا بعض */
const Q_KEY = 'kh_q_rot';
const Q_PERIOD = 30 * 60 * 1000;
function qRead() {
  try { return JSON.parse(localStorage.getItem(Q_KEY) || 'null'); } catch (e) { return null; }
}
function qNext(force) {
  const st = qRead();
  if (!force && st && typeof st.i === 'number' && st.t && (Date.now() - st.t) < Q_PERIOD) return st.i;
  let i = Math.floor(Math.random() * QUOTES.length);
  if (st && typeof st.i === 'number' && i === st.i) {
    i = (i + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length;
  }
  try { localStorage.setItem(Q_KEY, JSON.stringify({ i: i, t: Date.now() })); } catch (e) { /* ignore */ }
  return i;
}
/* ===== لطائف وتدبرات قرآنية: كارت الرئيسية ===== */
const LAT_KEY = 'kh_lat_last';
const LAT_HINT_KEY = 'kh_lat_hint_v1';
const LAT_PERIOD = 2 * 60 * 1000;
const LAT_DATA_URL = '/data/lataif.json';
let LAT = { items: null, loading: null, timer: null, busy: false };
function latLoad() {
  if (LAT.items) return Promise.resolve(LAT.items);
  if (LAT.loading) return LAT.loading;
  LAT.loading = fetch(LAT_DATA_URL, { cache: 'force-cache' })
    .then((r) => r.json())
    .then((d) => { LAT.items = Array.isArray(d) ? d : []; return LAT.items; })
    .catch(() => { LAT.items = LAT.items || []; return LAT.items; })
    .finally(() => { LAT.loading = null; });
  return LAT.loading;
}
function latPickIndex() {
  const n = LAT.items ? LAT.items.length : 0;
  if (!n) return -1;
  let last = -1;
  try { last = Number(localStorage.getItem(LAT_KEY)); } catch (e) { last = -1; }
  let i = Math.floor(Math.random() * n);
  if (n > 1 && i === last) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
  try { localStorage.setItem(LAT_KEY, String(i)); } catch (e) { /* ignore */ }
  return i;
}
function latClean(t) {
  let x = String(t || '');
  x = x.replace(/\*/g, ' ');
  x = x.replace(/\s+-\s+/g, '، ');
  x = x.replace(/^\s*-\s+/, '');
  x = x.replace(/[\u061F\u061B]?\s*\(\s*\)/g, '');
  x = x.replace(/\[\s*\]/g, '');
  x = x.replace(/\s*«\s*»\s*/g, ' ');
  x = x.replace(/\s{2,}/g, ' ');
  x = x.replace(/\s+([،؛:.!؟])/g, '$1');
  x = x.replace(/،\s*،/g, '،');
  return x.trim();
}
function latFill(i) {
  if (!LAT.items || i < 0) return false;
  const it = LAT.items[i];
  const a = document.getElementById('latAyah');
  const r = document.getElementById('latRef');
  const w = document.getElementById('latW');
  if (!a || !w) return false;
  a.textContent = latClean(it.a);
  if (r) r.textContent = it.r || '';
  w.textContent = latClean(it.w);
  return true;
}
function latShow(animate) {
  const card = document.getElementById('latCard');
  if (!card || !LAT.items || !LAT.items.length) return false;
  if (LAT.busy) return false;
  const i = latPickIndex();
  if (i < 0) return false;
  const spin = card.querySelector('.lat-spin');
  if (!animate) { latFill(i); return true; }
  LAT.busy = true;
  card.classList.add('is-out');
  if (spin) { spin.classList.remove('is-spin'); void spin.offsetWidth; spin.classList.add('is-spin'); }
  setTimeout(() => {
    latFill(i);
    card.classList.remove('is-out');
    setTimeout(() => { LAT.busy = false; }, 260);
  }, 220);
  return true;
}
function latCardHTML() {
  return '<section class="lat-card" id="latCard" role="button" tabindex="0" aria-label="لطائف وتدبرات قرآنية — اضغط لغيرها">'
    + '<div class="lat-top"><span class="lat-badge">لطائف وتدبرات</span>'
    + '<span class="lat-spin" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div>'
    + '<div class="lat-in">'
    + '<p class="lat-ayah" id="latAyah"></p>'
    + '<p class="lat-ref" id="latRef"></p>'
    + '<div class="lat-waq"><span class="lat-waq-k">الوقفة</span><p class="lat-waq-t" id="latW"></p></div>'
    + '</div>'
    + '</section>';
}
function latBind() {
  if (LAT.timer) { clearInterval(LAT.timer); LAT.timer = null; }
  const card = document.getElementById('latCard');
  if (!card) return;
  const change = (animate) => { latShow(animate); };
  card.addEventListener('click', () => change(true));
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); change(true); } });
  latLoad().then(() => { latShow(false); });
  LAT.timer = setInterval(() => {
    if (!document.getElementById('latCard')) { clearInterval(LAT.timer); LAT.timer = null; return; }
    change(true);
  }, LAT_PERIOD);
}

/* ---------------------- عدّاد رمضان (أسفل لوحة الرئيسية) ---------------------- */
/* ١ رمضان و١ شوال بتقويم أم القرى، بتوقيت القاهرة (UTC+02:00) — كل التواريخ شتوية فلا تحويل صيفي */
/* ١ رمضان و١ شوال بتقويم أم القرى، بمنتصف ليل القاهرة (توقيت مصر الصيفي محسوب لكل تاريخ) */
const RM_TABLE = [
  [1448, '2027-02-08T00:00:00+02:00', '2027-03-09T00:00:00+02:00'],
  [1449, '2028-01-28T00:00:00+02:00', '2028-02-26T00:00:00+02:00'],
  [1450, '2029-01-16T00:00:00+02:00', '2029-02-14T00:00:00+02:00'],
  [1451, '2030-01-05T00:00:00+02:00', '2030-02-04T00:00:00+02:00'],
  [1452, '2030-12-26T00:00:00+02:00', '2031-01-24T00:00:00+02:00'],
  [1453, '2031-12-16T00:00:00+02:00', '2032-01-14T00:00:00+02:00'],
  [1454, '2032-12-04T00:00:00+02:00', '2033-01-03T00:00:00+02:00'],
  [1455, '2033-11-23T00:00:00+02:00', '2033-12-23T00:00:00+02:00'],
  [1456, '2034-11-12T00:00:00+02:00', '2034-12-12T00:00:00+02:00'],
  [1457, '2035-11-01T00:00:00+02:00', '2035-12-01T00:00:00+02:00'],
  [1458, '2036-10-21T00:00:00+03:00', '2036-11-19T00:00:00+02:00'],
  [1459, '2037-10-10T00:00:00+03:00', '2037-11-09T00:00:00+02:00'],
  [1460, '2038-09-30T00:00:00+03:00', '2038-10-29T00:00:00+02:00'],
  [1461, '2039-09-19T00:00:00+03:00', '2039-10-19T00:00:00+03:00'],
  [1462, '2040-09-08T00:00:00+03:00', '2040-10-07T00:00:00+03:00'],
  [1463, '2041-08-28T00:00:00+03:00', '2041-09-27T00:00:00+03:00'],
  [1464, '2042-08-17T00:00:00+03:00', '2042-09-16T00:00:00+03:00'],
  [1465, '2043-08-06T00:00:00+03:00', '2043-09-05T00:00:00+03:00'],
  [1466, '2044-07-26T00:00:00+03:00', '2044-08-24T00:00:00+03:00'],
  [1467, '2045-07-16T00:00:00+03:00', '2045-08-14T00:00:00+03:00'],
  [1468, '2046-07-05T00:00:00+03:00', '2046-08-04T00:00:00+03:00'],
  [1469, '2047-06-25T00:00:00+03:00', '2047-07-24T00:00:00+03:00'],
  [1470, '2048-06-13T00:00:00+03:00', '2048-07-13T00:00:00+03:00'],
  [1471, '2049-06-02T00:00:00+03:00', '2049-07-02T00:00:00+03:00'],
  [1472, '2050-05-22T00:00:00+03:00', '2050-06-21T00:00:00+03:00']
];
const arD = (v) => String(v).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const rmAt = (iso) => Date.parse(iso);
function rmState(now) {
  for (let i = 0; i < RM_TABLE.length; i++) {
    const hy = RM_TABLE[i][0], st = rmAt(RM_TABLE[i][1]), en = rmAt(RM_TABLE[i][2]);
    if (now < st) return { mode: 'before', hy: hy, start: st, end: en };
    if (now < en) return { mode: 'during', hy: hy, start: st, end: en };
  }
  return null;
}
const RM_ORN = '<span class="rm-orn" aria-hidden="true"><svg viewBox="0 0 54 10"><path d="M2 5h16M36 5h16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/><path d="M27 1.7 30.3 5 27 8.3 23.7 5z" fill="currentColor"/></svg></span>';
function rmCardHTML() {
  const st = rmState(Date.now());
  if (!st) return '';
  if (st.mode === 'during') {
    return '<section class="rm-card is-now" id="rmCard" aria-label="رمضان المبارك">'
      + RM_ORN
      + '<h2 class="rm-h">رمضان المبارك <span class="rm-y">' + arD(st.hy) + '</span> هـ</h2>'
      + '<p class="rm-line">بلغنا الله رمضان، وتقبّل منّا ومنكم صالح العمل.</p>'
      + '<p class="rm-fine">يُثبَّت بدء الشهر وانتهاؤه بالرؤية الشرعية.</p>'
      + '</section>';
  }
  return '<section class="rm-card" id="rmCard" aria-label="العدّ التنازلي لرمضان">'
    + RM_ORN
    + '<h2 class="rm-h">اقترب رمضان <span class="rm-y">' + arD(st.hy) + '</span> هـ، اللهم بلّغنا رمضان!</h2>'
    + '<p class="rm-line" id="rmLine">جارٍ حساب الوقت المتبقي…</p>'
    + '<div class="rm-count">'
    + '<div class="rm-c"><b id="rmD">٠٠</b><span>يوم</span></div>'
    + '<div class="rm-c"><b id="rmH">٠٠</b><span>ساعة</span></div>'
    + '<div class="rm-c"><b id="rmM">٠٠</b><span>دقيقة</span></div>'
    + '<div class="rm-c"><b id="rmS">٠٠</b><span>ثانية</span></div>'
    + '</div>'
    + '<p class="rm-fine">التاريخ تقديري وفق تقويم أم القرى، ويُثبَّت بدء الشهر بالرؤية الشرعية.</p>'
    + '</section>';
}
function rmTick() {
  const el = document.getElementById('rmD');
  if (!el) return false;
  const st = rmState(Date.now());
  if (!st || st.mode !== 'before') return false;
  const left = st.start - Date.now();
  if (left <= 0) return false;
  const pad = (n) => arD(String(n).padStart(2, '0'));
  el.textContent = pad(Math.floor(left / 86400000));
  document.getElementById('rmH').textContent = pad(Math.floor(left / 3600000) % 24);
  document.getElementById('rmM').textContent = pad(Math.floor(left / 60000) % 60);
  document.getElementById('rmS').textContent = pad(Math.floor(left / 1000) % 60);
  const days = Math.ceil(left / 86400000);
  const line = document.getElementById('rmLine');
  if (line) {
    line.textContent = days >= 2
      ? 'باقٍ على رمضان المبارك ' + arD(days) + ' يومًا بإذن الله'
      : (days === 1 ? 'باقٍ على رمضان المبارك يوم واحد بإذن الله'
        : 'باقٍ على رمضان المبارك ساعات بإذن الله');
  }
  return true;
}
function rmBind() {
  if (window.__rmT) { clearInterval(window.__rmT); window.__rmT = null; }
  if (!document.getElementById('rmCard')) return;
  if (!rmTick()) return;
  window.__rmT = setInterval(() => {
    if (!rmTick()) { clearInterval(window.__rmT); window.__rmT = null; }
  }, 1000);
}

VIEWS['/app'] = async (view) => {
  await loadMe();
  S.data = await api('/khatma?tz=' + encodeURIComponent(tzGuess()));
  const d = S.data;
  if (!d.khatma) {
    view.innerHTML = `
      ${genderPromptHTML()}
      ${updatePillHTML()}
      ${latCardHTML()}
      <div class="card card-hero" style="margin-bottom:18px">
        <h1 style="font-size:1.7rem">أهلًا ${esc(S.me.name.split(' ')[0])}</h1>
    
        <p>تبدأ ختمتك من جزء اليوم، وما مضى من الشهر لا يُحسب عليك.</p>
      </div>
      <button class="btn btn-primary" id="create">ابدأ الختمة</button>`;
    $('#create').onclick = async (e) => {
      e.target.disabled = true; e.target.innerHTML = '<span class="spin"></span>';
      try { await api('/khatma', { method: 'POST', body: { target: 'current', tz: tzGuess() } }); toast('بدأت ختمتك، وفّقك الله'); route(); }
      catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = 'ابدأ الختمة'; }
    };
    bindGenderPrompt(view);
    upBind();
    latBind();
    return;
  }

  const k = d.khatma, st = d.stats, today = st.today;
  // الأيام الفائتة: كل يوم قبل النهارده ما اتسجلش، حتى الأيام اللي قبل التسجيل
  const missedDays = (d.days || []).filter(x => x.status === 'missed').sort((a, b) => a.day_number - b.day_number);
  const todayStr = localDateStr();
  const past = d.days.filter(x => String(x.greg_date) < todayStr);
  const future = d.days.filter(x => String(x.greg_date) > todayStr);
  const hijriTop = today ? hijriDayMonth(today.hijri_date) : (d.days[0] ? hijriDayMonth(d.days[0].hijri_date) : '');
  view.innerHTML = `
    ${genderPromptHTML()}
    ${updatePillHTML()}
    ${latCardHTML()}
    <div style="text-align:center;margin:2px 0 16px">
      <div style="font-size:1.35rem;font-weight:800;color:var(--blue-900);line-height:1.5">${esc(hijriTop)}</div>
      <div class="muted" style="font-size:.88rem">${esc(khatmaOrdinal(today) ? ('الختمة ' + khatmaOrdinal(today) + ' لعام ' + ar(k.hijri_year) + 'هـ') : ('ختمة ' + monthLabel(k)))}</div>
    </div>
    ${today ? `
    <div class="heroday">
      <div class="heroday-in">
        <h2 class="hday">${esc(juzPhrase(today))}</h2>
        <p class="hpages"><span class="hp">${countWord(today.pages, 'page', ar)} فقط</span><span class="hsep">·</span><span class="hp">من ${ar(today.page_from)} إلى ${ar(today.page_to)}</span></p>
        ${(() => { const jb = juzBand(today); return `
        <div class="hletters">
          <div class="hl"><span class="hl-k">حروف هذا الجزء</span><span class="hl-v">${countWord(jb.letters, 'letter', fmtInt)}</span></div>
          <div class="hl"><span class="hl-k">الحسنات بإذن الله</span><span class="hl-v">≈ ${fmtInt(jb.hasanat)}</span></div>
          <div class="hl-note">الحسنة بعشر أمثالها × 10</div>
        </div>`; })()}
        <div class="hprog">
          <div class="hprog-top"><span>${esc((S.data.stats.texts && S.data.stats.texts.readLabel) || 'المقروء من القرآن الكريم')}</span><b>${esc((S.data.stats.texts && S.data.stats.texts.readText) || '0٪')}</b></div>
          <div class="hbar"><i style="width:${Math.max(0, Math.min(100, Number(S.data.stats.readPercent) || 0))}%"></i></div>
          <div class="hjuz">${esc((S.data.stats.texts && S.data.stats.texts.juzTextYou) || '')}</div>
        </div>
        ${today.ayah_from_text ? `<p class="hayah">من «${esc(today.ayah_from_text)}» <span class="ref">(${esc(today.ayah_from_surah)}: ${ar(today.ayah_from_num)})</span> إلى «${esc(today.ayah_to_text)}» <span class="ref">(${esc(today.ayah_to_surah)}: ${ar(today.ayah_to_num)})</span></p>` : ''}
        <div class="hcards">
          <a class="ajrbar hcard wirdbar" href="#/wird">
            <span class="ab-ic hc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M12 6.6C10.6 5.3 8.6 4.7 6 4.7c-.9 0-1.7.1-2.5.3v13.2c.8-.2 1.6-.3 2.5-.3 2.6 0 4.6.6 6 1.9 1.4-1.3 3.4-1.9 6-1.9.9 0 1.7.1 2.5.3V5c-.8-.2-1.6-.3-2.5-.3-2.6 0-4.6.6-6 1.9Zm0 0v13.4"/></svg></span>
            <span class="ab-t hc-t">اقرأ الورد اليومي</span>
            <span class="ab-go hc-go">افتح<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M14 6l-6 6 6 6"/></svg></span>
          </a>
          <a class="ajrbar hcard snbar" href="#/sanawi">
            <span class="ab-ic hc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M4.5 6.2c2.4-.9 5-.9 7.5.9 2.5-1.8 5.1-1.8 7.5-.9v12.1c-2.4-.9-5-.9-7.5.9-2.5-1.8-5.1-1.8-7.5-.9V6.2Z"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M12 7.1v12.1"/><path fill="currentColor" d="M12 1.6l.9 1.7 1.9.3-1.4 1.3.3 1.9-1.7-.9-1.7.9.3-1.9L9.2 3.6l1.9-.3z"/></svg></span>
            <span class="ab-t hc-t">الختمة السنوية التدبرية</span>
            <span class="ab-go hc-go">افتح<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M14 6l-6 6 6 6"/></svg></span>
          </a>
          <a class="ajrbar hcard bqbar" href="#/baqara">
            <span class="ab-ic hc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M3.6 20.4c2.9 0 2.9-5.4 6-5.4s3.1 5.4 6 5.4"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M5.6 15.6V4.6"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M5.6 5.4h6.2l-1.6 3 1.6 3H5.6"/></svg></span>
            <span class="ab-t hc-t">رحلتك مع سورة البقرة</span>
            <span class="ab-go hc-go">افتح<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M14 6l-6 6 6 6"/></svg></span>
          </a>
        </div>
        <div class="hact${today.status === 'done' ? ' is-done' : ''}">
          ${today.status === 'done'
            ? `<div class="hdone" role="status"><span class="hdone-mark" aria-hidden="true">✓</span><span class="hdone-t">تمت القراءة بفضل الله</span></div>
               <button class="btn hghost" data-undo="${today.id}" type="button">تراجع عن التسجيل</button>
               <button class="btn hghost" data-cardday="${today.id}" type="button">مشاركة الإنجاز</button>`
            : `<button class="btn hgold" data-done="${today.id}" type="button">تمت القراءة بفضل الله</button>`}
        </div>
      </div>
    </div>` : ''}
    ${missedDays.length ? `
    <section class="card missedcard" id="missedCard" aria-label="الأيام الفائتة">
      <div class="mc-head">
        <div>
          <h3 class="mc-title">الأيام الفائتة</h3>
          <p class="mc-sub">عليك ${countWord(missedDays.length, 'day', ar)} فائتة في ${esc('ختمة ' + (k.month_name || ''))}. لو قرأت أي يوم منها فعلًا، اضغط «أنا متأكد» وسجّله وتُحسب لك.</p>
        </div>
        <span class="pill pill-warn">${ar(missedDays.length)}</span>
      </div>
      <div class="mc-list" id="mcList">
        ${missedDays.map(x => `<div class="mday" data-dayrow="${x.id}">
          <div class="mnum">${ar(x.day_number)}</div>
          <div class="mmain">
            <strong class="mpages">${esc(juzPhrase(x))} · صفحة ${ar(x.page_from)} إلى ${ar(x.page_to)}</strong>
            <span class="mmeta">${ar(Number(String(x.hijri_date).split('-')[2]))} ${esc(k.month_name || '')} · ${gregShort(x.greg_date)}</span>
          </div>
          <button class="btn btn-gold btn-sm mbtn" type="button" data-done="${x.id}">أنا متأكد</button>
        </div>`).join('')}
      </div>
    </section>` : ''}
    <section class="follow-card" aria-label="تابعنا">
      <h3 class="fc-title">تابعنا</h3>
      <div class="fc-grid">
        <a class="fc-btn fc-wa fc-2" href="https://chat.whatsapp.com/HysTm4kXAnx7l4CfLZ5n3h" target="_blank" rel="noopener noreferrer"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A10 10 0 1 0 12 2Z"/><path fill="#fff" d="M8.9 7.2c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.5l.8 1.9c.1.3 0 .5-.2.7l-.5.6c-.2.2-.2.4-.1.6.4.7 1 1.4 1.6 1.9.6.5 1.3.9 2 1.2.2.1.4 0 .6-.1l.6-.7c.2-.2.4-.3.7-.2l1.8.9c.3.1.5.3.5.5v.6c0 .5-.3 1-.7 1.3-.5.4-1.2.6-1.9.5-1.2-.2-2.6-.8-3.9-1.8-1.2-1-2.3-2.3-2.9-3.6-.4-.9-.6-1.7-.5-2.4 0-.5.2-1 .4-1.4Z"/></svg></span><span class="fc-txt"><strong>مجموعة الواتساب — رجال</strong></span></a>
        <a class="fc-btn fc-wa fc-2" href="https://chat.whatsapp.com/ChmdjphpPOHAuiYMVrL73p" target="_blank" rel="noopener noreferrer"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A10 10 0 1 0 12 2Z"/><path fill="#fff" d="M8.9 7.2c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.5l.8 1.9c.1.3 0 .5-.2.7l-.5.6c-.2.2-.2.4-.1.6.4.7 1 1.4 1.6 1.9.6.5 1.3.9 2 1.2.2.1.4 0 .6-.1l.6-.7c.2-.2.4-.3.7-.2l1.8.9c.3.1.5.3.5.5v.6c0 .5-.3 1-.7 1.3-.5.4-1.2.6-1.9.5-1.2-.2-2.6-.8-3.9-1.8-1.2-1-2.3-2.3-2.9-3.6-.4-.9-.6-1.7-.5-2.4 0-.5.2-1 .4-1.4Z"/></svg></span><span class="fc-txt"><strong>مجموعة الواتساب — نساء</strong></span></a>
        <a class="fc-btn fc-wa fc-2" href="https://whatsapp.com/channel/0029Vb5hTeFBfxo54kOCPs1Q" target="_blank" rel="noopener noreferrer"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A10 10 0 1 0 12 2Z"/><path fill="#fff" d="M8.9 7.2c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.5l.8 1.9c.1.3 0 .5-.2.7l-.5.6c-.2.2-.2.4-.1.6.4.7 1 1.4 1.6 1.9.6.5 1.3.9 2 1.2.2.1.4 0 .6-.1l.6-.7c.2-.2.4-.3.7-.2l1.8.9c.3.1.5.3.5.5v.6c0 .5-.3 1-.7 1.3-.5.4-1.2.6-1.9.5-1.2-.2-2.6-.8-3.9-1.8-1.2-1-2.3-2.3-2.9-3.6-.4-.9-.6-1.7-.5-2.4 0-.5.2-1 .4-1.4Z"/></svg></span><span class="fc-txt"><strong>قناة الواتساب العامة — رجال ونساء</strong></span></a>
        <a class="fc-btn fc-tg fc-2" href="https://t.me/katmty1" target="_blank" rel="noopener noreferrer"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#29A9EB"/><path fill="#fff" d="M5.3 11.9l12.1-4.7c.6-.2 1.1.1.9.9l-2.1 9.7c-.2.7-.6.9-1.2.5l-3.1-2.3-1.5 1.4c-.2.2-.3.3-.6.3l.2-3.1 5.6-5.1c.2-.2 0-.3-.3-.1l-6.9 4.4-2.9-.9c-.6-.2-.6-.7-.2-.9z"/></svg></span><span class="fc-txt"><strong>قناة التليجرام العامة — رجال ونساء</strong></span></a>
        <a class="fc-btn fc-tg fc-2" href="https://t.me/khatmty1" target="_blank" rel="noopener noreferrer"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#29A9EB"/><path fill="#fff" d="M5.3 11.9l12.1-4.7c.6-.2 1.1.1.9.9l-2.1 9.7c-.2.7-.6.9-1.2.5l-3.1-2.3-1.5 1.4c-.2.2-.3.3-.6.3l.2-3.1 5.6-5.1c.2-.2 0-.3-.3-.1l-6.9 4.4-2.9-.9c-.6-.2-.6-.7-.2-.9z"/></svg></span><span class="fc-txt"><strong>مجموعة التليجرام — رجال</strong></span></a>
        <a class="fc-btn fc-tg fc-2" href="https://t.me/khatmty2" target="_blank" rel="noopener noreferrer"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#29A9EB"/><path fill="#fff" d="M5.3 11.9l12.1-4.7c.6-.2 1.1.1.9.9l-2.1 9.7c-.2.7-.6.9-1.2.5l-3.1-2.3-1.5 1.4c-.2.2-.3.3-.6.3l.2-3.1 5.6-5.1c.2-.2 0-.3-.3-.1l-6.9 4.4-2.9-.9c-.6-.2-.6-.7-.2-.9z"/></svg></span><span class="fc-txt"><strong>مجموعة التليجرام — نساء</strong></span></a>
        <div class="fc-actions">
          <button class="fc-btn fc-share" id="shareSite" type="button" aria-label="شارك الموقع"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#0b3d6b" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 15V3m0 0L8 7m4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></span><span class="fc-txt"><strong class="t-long">شارك الموقع</strong><strong class="t-short">شارك الموقع</strong></span></button>
          <button class="fc-btn fc-share" id="notifyTile" type="button" aria-label="تفعيل الإشعارات للورد اليومي"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#0b3d6b" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M18 8a6 6 0 1 0-12 0c0 6-2 7-2 7h16s-2-1-2-7M10.3 20a2 2 0 0 0 3.4 0"/></svg></span><span class="fc-txt"><strong class="t-long">تفعيل الإشعارات للورد اليومي</strong><strong class="t-short">إشعارات الورد</strong><span class="fc-state">غير مفعّلة</span></span></button>
          <button class="fc-btn fc-share" id="installTile" type="button" aria-label="تثبيت التطبيق على الشاشة الرئيسية"><span class="fc-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#0b3d6b" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 3v11m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg></span><span class="fc-txt"><strong class="t-long">تثبيت التطبيق على الشاشة الرئيسية</strong><strong class="t-short">تثبيت التطبيق</strong><span class="fc-state">اضغط للتثبيت</span></span></button>
        </div>
      </div>
    </section>
    ${rmCardHTML()}
`;
  const sbtn = $('#shareSite');
  if (sbtn) sbtn.onclick = shareSite;
  bindLinkTiles(view);
  bindGenderPrompt(view);
  bindDayActions(view);
  rmBind();
  upBind();
  latBind();
};

/* ------------------------------ الورد اليومي (مصحف) ------------------------------ */

/* ---------------------------------- التدبر ---------------------------------- */
async function tadabburAll() {
  if (S.tad) return S.tad;
  try {
    const r = await fetch('/data/tadabbur.json?v=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
    S.tad = await r.json();
  } catch (e) { S.tad = null; }
  return S.tad;
}
function pickTadabbur(juz, seed) {
  const t = S.tad;
  if (!t || !t.ajza || !juz) return null;
  const arr = t.ajza[String(juz)];
  if (!arr || !arr.length) return null;
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem('khatma_tad_seen') || '[]'); } catch (e) { seen = []; }
  const fresh = arr.filter((x) => x && x.id && seen.indexOf(x.id) < 0);
  const pool = fresh.length ? fresh : arr;
  const it = pool[Math.abs(Number(seed) || 0) % pool.length];
  try {
    const next = (fresh.length ? seen.concat([it.id]) : [it.id]).slice(-300);
    localStorage.setItem('khatma_tad_seen', JSON.stringify(next));
  } catch (e) { /* ignore */ }
  return it;
}

/* وقفات «القرآن تدبر وعمل» لجزء واحد — تُحمّل مرة واحدة وتُخزَّن */
async function altJuz(juz) {
  S.alt = S.alt || {};
  const k = String(juz || 1);
  if (S.alt[k]) return S.alt[k];
  try {
    const r = await fetch('/data/sanawi/juz/j' + String(Number(k)).padStart(2, '0') + '.json?v=2');
    S.alt[k] = await r.json();
  } catch (e) { S.alt[k] = null; }
  return S.alt[k];
}

/* تختار وقفة من آيات اليوم نفسه من مجموعتنا الكاملة (7841 عنصرًا) — الخادم يرجّع عنصرًا واحدًا فقط */
async function pickAltTadabbur(juz) {
  /* الخادم يختار وقفة عشوائية قصيرة من نفس الجزء، ويستبعد ما أخذه المستخدم قبل كده */
  try {
    const r = await api('/tadabbur/pick?juz=' + encodeURIComponent(juz || 1) + '&n=' + Math.floor(Math.random() * 1e9));
    return (r && r.item) || null;
  } catch (e) { return null; }
}

async function mushafMap() {
  if (S.mushafMap) return S.mushafMap;
  try {
    const r = await fetch('/data/mushaf-juz.json', { cache: 'force-cache' });
    S.mushafMap = await r.json();
  } catch (e) { S.mushafMap = null; }
  return S.mushafMap;
}

VIEWS['/wird'] = async (view, query) => {
  /* ديب لينك من البوت: #/wird?juz=6&m=madinah — يفتح الجزء المطلوب بالمصحف المطلوب */
  const qJuz = Math.max(0, Math.min(30, parseInt((query && query.get('juz')) || '0', 10) || 0));
  const qM = (query && query.get('m')) || '';
  const qMus = qM === 'madinah' ? 'madinah' : (qM === 'short' ? 'short' : null);
  await loadMe();
  if (!S.data) S.data = await api('/khatma?tz=' + encodeURIComponent(tzGuess()));
  const d = S.data;
  const today = d.stats && d.stats.today;
  if (!today && !qJuz) {
    view.innerHTML = `<div class="empty"><div class="empty-ic">✦</div><h3>لا يوجد ورد اليوم</h3>
      <p>ابدأ ختمتك أولًا ليظهر لك ورد اليوم على صفحات المصحف.</p>
      <a class="btn btn-primary btn-sm" href="#/app">اذهب إلى لوحتي</a></div>`;
    return;
  }
  const map = await mushafMap();           // مصحف القيام (المحفز): 122 صفحة، الجزء 4–5 صفحات
  if (!map) {
    view.innerHTML = `<div class="card"><div class="err">تعذّر تحميل صفحات المصحف. أعد المحاولة بعد قليل.</div></div>`;
    return;
  }
  /* مصحف المدينة: 604 صفحة — أول صفحة في كل جزء، متحقق منها من بيانات الموقع نفسها */
  const MAD_START = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
  const madRange = (j) => ({ from: MAD_START[j - 1], to: j < 30 ? MAD_START[j] - 1 : 604 });
  const shortRange = (j) => { const r = map[j - 1]; return r ? { from: r.from, to: r.to } : null; };
  const srcOf = (mus, n) => (mus === 'madinah' ? '/mushaf-mad/' : '/mushaf/') + String(n).padStart(3, '0') + (mus === 'madinah' ? '.png' : '.webp');

  let mus = qMus || 'madinah';  // الافتراضي: مصحف المدينة الكامل (604 صفحة)
  let juzSel = qJuz || null;  // null = ورد اليوم، أو جزء محدد من الرابط
  let i = 0, zoom = 1;
  // موضع القراءة: محفوظ على السيرفر لكل مستخدم/مصحف/يوم — نفس اليوم يكمل من آخر صفحة
  const savedPos = () => {
    const pos = (S.data && S.data.positions) || {};
    return Number(pos[mus]) || 0;
  };
  let posTimer = null;
  const savePos = () => {
    if (juzSel !== null || !today || !today.id || !pages.length) return;
    const page = pages[i];
    if (!page) return;
    clearTimeout(posTimer);
    posTimer = setTimeout(() => {
      api('/reading-position', { method: 'PUT', body: { day_id: today.id, mushaf: mus, page } })
        .then(() => { if (S.data && S.data.positions) S.data.positions[mus] = page; })
        .catch(() => {});
    }, 600);
  };

  const buildPages = () => {
    const out = [];
    if (juzSel) {
      const r = mus === 'madinah' ? madRange(juzSel) : shortRange(juzSel);
      if (r) for (let p = r.from; p <= r.to; p++) out.push(p);
      return out;
    }
    if (mus === 'madinah') {
      for (let p = today.page_from; p <= today.page_to; p++) out.push(p);
      return out;
    }
    const j1 = juzOfPage(today.page_from), j2 = juzOfPage(today.page_to);
    for (let j = j1; j <= j2; j++) { const r = shortRange(j); if (r) for (let p = r.from; p <= r.to; p++) out.push(p); }
    return out;
  };

  view.innerHTML = `
  <div class="wird">
    <div class="wird-head">
      <h1>الورد اليومي</h1>
      <p class="muted" id="wsub"></p>
      <div class="wird-tools">
        <button type="button" class="btn btn-ghost btn-sm" id="pickjuz">قراءة جزء آخر</button>
        <button type="button" class="btn btn-ghost btn-sm" id="swapmus">مصحف القيام (المحفز)</button>
      </div>
    </div>
    <div class="mushaf-stage" id="stage" tabindex="0" aria-label="صفحات المصحف">
      <img id="mpage" alt="" decoding="async">
    </div>
    <div class="wird-zoom" role="group" aria-label="تكبير وتصغير">
      <button type="button" data-z="-" aria-label="تصغير">−</button>
      <span id="zlbl">100٪</span>
      <button type="button" data-z="+" aria-label="تكبير">+</button>
      <button type="button" data-z="0" class="wz-reset">الحجم الأصلي</button>
    </div>
    <div class="wird-bar">
      <button type="button" class="btn btn-ghost" id="prev">السابق</button>
      <span class="wird-count" id="pinfo"></span>
      <button type="button" class="btn btn-primary" id="next">التالي</button>
    </div>
    <p class="hint center" style="margin-top:10px">تغيير الصفحة من زرّي السابق والتالي فقط. اسحب بإصبع واحد يمينًا أو يسارًا لتحريك الصفحة، وبإصبعين للتكبير.</p>
  </div>
  <div class="juzsheet" id="juzsheet" hidden>
    <div class="juzsheet-in">
      <div class="juzsheet-head"><strong>اختر الجزء</strong><button type="button" id="juzclose" aria-label="إغلاق">×</button></div>
      <div class="juzgrid" id="juzgrid"></div>
    </div>
  </div>`;

  const img = $('#mpage'), stage = $('#stage'), pinfo = $('#pinfo'), zlbl = $('#zlbl'), wsub = $('#wsub');
  let pages = [];

  const paint = () => {
    if (!pages.length) return;
    const p = pages[i];
    clearMushafFallback(img);
    img.onerror = () => mushafFallback(img, ar(p));
    img.src = srcOf(mus, p);
    img.alt = 'صفحة ' + ar(p) + ' من المصحف';
    pinfo.textContent = 'صفحة ' + ar(p) + ' · ' + ar(i + 1) + ' من ' + ar(pages.length);
    $('#prev').disabled = i === 0;
    $('#next').disabled = i === pages.length - 1;
    stage.scrollLeft = 0;
    const nx = pages[i + 1]; if (nx) { const im = new Image(); im.src = srcOf(mus, nx); }
    savePos();
  };
  const setZoom = (z) => {
    zoom = Math.max(1, Math.min(3, z));
    img.style.width = (zoom * 100) + '%';
    zlbl.textContent = arf(Math.round(zoom * 100)) + '٪';
  };
  const rebuild = () => {
    pages = buildPages();
    i = 0;
    if (juzSel === null) {
      const saved = savedPos();
      const idx = saved ? pages.indexOf(saved) : -1;
      if (idx > 0) i = idx;
    }
    // سطران صريحان: العنوان ثم عدد الصفحات، بلا فاصل معلّق في آخر السطر
    wsub.textContent = '';
    const l1 = document.createElement('span');
    l1.className = 'wsub-l1';
    l1.textContent = (juzSel ? 'الجزء ' + ar(juzSel) : juzPhrase(today)) +
      ' · ' + (mus === 'madinah' ? 'مصحف المدينة' : 'مصحف القيام (المحفز)');
    const l2 = document.createElement('span');
    l2.className = 'wsub-l2';
    l2.textContent = countWord(pages.length, 'page', ar).replace(/ /g, '\u00a0') + '\u00a0فقط';
    wsub.appendChild(l1); wsub.appendChild(l2);
    const sw = $('#swapmus');
    if (sw) sw.textContent = mus === 'madinah' ? 'مصحف القيام (المحفز)' : 'مصحف المدينة';
    setZoom(1); paint();
  };

  $('#prev').onclick = () => { if (i > 0) { i--; paint(); } };
  $('#next').onclick = () => { if (i < pages.length - 1) { i++; paint(); } };
  $$('.wird-zoom [data-z]').forEach(b => { b.onclick = () => {
    const v = b.dataset.z;
    if (v === '0') return setZoom(1);
    const idx = LEVELS_W.findIndex(l => Math.abs(l - zoom) < 0.01);
    const cur = idx >= 0 ? idx : LEVELS_W.findIndex(l => l > zoom);
    const nx = v === '+' ? Math.min(LEVELS_W.length - 1, (cur < 0 ? 0 : cur) + 1) : Math.max(0, (cur < 0 ? LEVELS_W.length - 1 : cur) - 1);
    setZoom(LEVELS_W[nx]);
  }; });
  $('#swapmus').onclick = () => { mus = mus === 'madinah' ? 'short' : 'madinah'; rebuild(); };
  $('#pickjuz').onclick = () => { $('#juzsheet').hidden = false; };
  $('#juzclose').onclick = () => { $('#juzsheet').hidden = true; };
  $('#juzsheet').onclick = (e) => { if (e.target.id === 'juzsheet') $('#juzsheet').hidden = true; };
  $('#juzgrid').innerHTML = Array.from({ length: 30 }, (_, k) => {
    const j = k + 1;
    return `<button type="button" data-j="${j}" class="${juzSel === j ? 'on' : ''}">الجزء ${ar(j)}</button>`;
  }).join('') + `<button type="button" data-j="0" class="${juzSel === null ? 'on' : ''}">ورد اليوم</button>`;
  $$('#juzgrid [data-j]').forEach(b => { b.onclick = () => {
    const v = parseInt(b.dataset.j, 10);
    juzSel = v ? v : null;
    $$('#juzgrid [data-j]').forEach(x => x.classList.toggle('on', x === b));
    $('#juzsheet').hidden = true;
    rebuild();
  }; });

  stage.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); $('#next').click(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); $('#prev').click(); }
  });

  /* تكبير بإصبعين فقط — ولا تقليب باللمس إطلاقًا */
  let pinchD = 0, pinchZ = 1;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) { pinchD = dist(e.touches); pinchZ = zoom; }
  }, { passive: true });
  stage.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinchD > 0) {
      e.preventDefault();
      setZoom(pinchZ * (dist(e.touches) / pinchD));
    }
  }, { passive: false });
  stage.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) { pinchD = 0; const near = LEVELS_W.reduce((a, b) => Math.abs(b - zoom) < Math.abs(a - zoom) ? b : a, LEVELS_W[0]); setZoom(near); }
  }, { passive: true });

  rebuild();
};

const LEVELS_W = [1, 1.4, 1.8, 2.4, 3];

/* ---------------------------------- table ---------------------------------- */
VIEWS['/table'] = async (view) => {
  if (!S.data) { await loadMe(); S.data = await api('/khatma?tz=' + encodeURIComponent(tzGuess())); }
  const d = S.data;
  if (!d.khatma) { view.innerHTML = `<div class="empty"><div class="empty-ic">✦</div><h3>لا توجد ختمة جارية</h3><p>ابدأ ختمتك وسيظهر جدول الأيام هنا.</p><a class="btn btn-primary btn-sm" href="#/app">ابدأ ختمة</a></div>`; return; }
  const k = d.khatma;
  const render = (filter = 'all') => {
    const days = d.days.filter(x => filter === 'all' ? true : filter === 'done' ? x.status === 'done' : filter === 'missed' ? x.status === 'missed' : x.status === 'pending');
    return days.map(x => dayRow(x, k, { actions: true })).join('') || '<div class="empty"><div class="empty-ic">✦</div><h3>لا توجد أيام في هذا التصنيف</h3><p>اختر تصنيفًا آخر من التبويبات في الأعلى.</p></div>';
  };
  view.innerHTML = `
    <div style="margin-bottom:14px">
      <h1 style="margin:0 0 4px">جدول ختمة ${esc(monthLabel(k))}</h1>
      <div class="row between">
        <p class="muted" style="margin:0">${countWord(k.days_count, 'day', ar)} · ${ar(d.stats.doneDays)} منجز · ${ar(d.stats.remaining)} متبقٍ</p>
        <div class="row"><span class="pill pill-ok">${ar(d.stats.doneDays)} مكتمل</span><span class="pill pill-warn">${ar(d.stats.missedDays)} فائت</span></div>
      </div>
    </div>
    <div class="progress" style="margin-bottom:18px"><i style="width:${d.stats.progress}%"></i></div>
    <div class="tabbar" id="tabs">
      <button data-f="all" class="on">الكل</button>
      <button data-f="pending">لم تبدأ</button>
      <button data-f="done">مكتملة</button>
      <button data-f="missed">فائتة</button>
    </div>
    <div id="days">${render()}</div>`;
  $$('#tabs button').forEach(b => b.onclick = () => {
    $$('#tabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    $('#days').innerHTML = render(b.dataset.f);
    bindDayActions($('#days'));
  });
  bindDayActions($('#days'));
};

/* --------------------------------- history --------------------------------- */
/* جُمل التحفيز في أعلى السجلات.
   تُضاف هنا فقط من قايمة حسام: نص واحد لكل عنصر.
   الصيغة: { t: 'الجملة أو الحديث', s: 'المصدر (اختياري)' } أو نص مجرد.
   ممنوع إضافة أي جملة من عندنا. لو المصفوفة فاضية، الكارت مش بيظهر. */
const MOTIVATION = [
  "كل ختمة أتممتها، وكل ورد حافظت عليه، وكل آية قرأتها؛ هي خطوات في طريق طويل من العبودية. فلا تجعل الأرقام غايتك، بل اجعلها تذكيرًا بنعمة الله عليك، ودافعًا للإخلاص والاستمرار.",
  "ما أجمل أن تجد في سجل أيامك أثرًا من القرآن! حافظ على هذا العهد، واجعل قلبك حاضرًا مع كل آية، فالمقصود ليس كثرة القراءة وحدها، بل الهداية والعمل.",
  "لا تنظر إلى ما أنجزته بعين الإعجاب، بل بعين الشكر. فالتوفيق للطاعة نعمة تستحق الحمد، والثبات عليها يحتاج إلى استعانة بالله.",
  "قد تكون صفحة واحدة تقرؤها بتدبر سببًا في صلاح قلبك. لا تستقل القليل من الخير، وداوم على ما تستطيع.",
  "اجعل أرقام ختماتك شاهدًا على الاستمرار، لا سببًا للاغترار. واسأل الله القبول في كل حرف قرأته.",
  "كل يوم تمنح فيه القرآن وقتًا، تمنح قلبك فرصة جديدة للهداية والسكينة. فلا تحرم نفسك هذا الخير.",
  "إذا رأيت تقدمك فاحمد الله، وإذا رأيت تقصيرك فاستغفره وعد إليه. لا يليق بالمؤمن أن ييأس من طريق الخير.",
  "ليس المهم أن تسبق غيرك في عدد الختمات، بل أن تصدق مع الله، وتحافظ على وردك، ويظهر أثر القرآن في عملك.",
  "اجعل لك من القرآن نصيبًا لا تتركه؛ قليل دائم خير من حماس ينقطع سريعًا.",
  "كلما انتهيت من وردك، فلا تنس أن تسأل الله أن يرزقك فهم كتابه والعمل به.",
  "الختمة ليست خط النهاية؛ إنها فرصة لتبدأ عهدًا جديدًا مع كلام الله. فاجعل آخر صفحة تقرؤها بداية لصفحة أخرى.",
  "لا تجعل انشغالك بمتابعة إنجازك ينسيك التدبر. اقرأ بقلب حاضر، وتوقف عند الآية التي تخاطبك، واسأل نفسك: كيف أعمل بها؟",
  "القرآن لا يحتاج إلى وقت فراغك فقط؛ بل يحتاج إلى مكان ثابت في يومك. رتّب يومك حول وردك، ولا تجعل وردك تابعًا لما يتبقى من يومك.",
  "إذا فاتك ورد اليوم، فلا تسمح لفواته أن يتحول إلى هجر. ارجع بهدوء، واستأنف طريقك، واستعن بالله.",
  "رب آية قرأتها اليوم فأنارت لك طريقًا غدًا. أقبل على القرآن بقلب يرجو الهداية، لا بعين تلاحق عدد الصفحات.",
  "اجعل سجلك دافعًا إلى مزيد من الشكر والعمل، وتذكر أن قبول العمل أعظم من مجرد إتمامه.",
  "من علامات المحبة أن يأنس القلب بما يحب. فاسأل الله أن يجعل القرآن أنيسك، ونور صدرك، وهاديك في الحياة.",
  "لا تنتظر بداية أسبوع أو شهر لتجدد علاقتك بالقرآن. أفضل وقت للعودة هو الآن.",
  "كل ورد تحفظ عليه هو موعد يتجدد بينك وبين كلام ربك. فلا تفرط في هذا الموعد.",
  "اللهم ارزقنا تلاوة كتابك آناء الليل وأطراف النهار، على الوجه الذي يرضيك عنا.",
  "تذكّر: الأرقام تحصي ما قرأت، لكنها لا تحصي أثر القرآن في قلبك. اجمع بين التلاوة والتدبر والعمل.",
  "قد تتفاوت أيامك في النشاط، لكن لا تجعل تفاوت الهمة يقطع صلتك بالقرآن. خذ من العمل ما تطيق واثبت عليه.",
  "حين تفتح المصحف، افتح قلبك معه؛ فالتلاوة عبادة، والتدبر باب انتفاع، والعمل ثمرة الهداية.",
  "لا تحوّل الختمة إلى سباق أرقام. اقرأ بتأنٍّ، وأخلص النية، واطلب من الله أن ينفعك بما تقرأ.",
  "ما دمت تستطيع أن تبدأ من جديد، فلا تجعل تعثر الأمس يمنعك من طاعة اليوم.",
  "اجعل لسانك رطبًا بذكر الله، وقلبك متعلقًا به، ووقتك عامرًا بما يقربك منه.",
  "ربما لا يرى الناس وردك اليومي، لكن الله يعلم سعيك وقراءتك ومجاهدتك لنفسك. فليكن عملك له وحده.",
  "كل إنجاز في سجل الطاعة يستحق الحمد، وكل تقصير يستحق التوبة، وفي الحالتين لا غنى لك عن رحمة الله.",
  "لا تكتفِ بأن تمر الآيات على لسانك؛ امنح قلبك فرصة أن يتأثر، وعقلك فرصة أن يتدبر، وجوارحك فرصة أن تعمل.",
  "اجعل القرآن رفيق أيامك كلها، لا رفيق المواسم وحدها. فحاجتك إلى هدايته مستمرة ما دمت حيًّا.",
  "قال رسول الله ﷺ: «أحب الأعمال إلى الله أدومها وإن قل». رواه البخاري (6464) ومسلم (783). فاثبت على ورد تستطيع المحافظة عليه.",
  "قال رسول الله ﷺ: «خيركم من تعلم القرآن وعلمه». رواه البخاري (5027). فاجعل لك نصيبًا من تعلم القرآن وتعليمه.",
  "قال رسول الله ﷺ: «اقرؤوا القرآن فإنه يأتي يوم القيامة شفيعًا لأصحابه». رواه مسلم (804). فاجعل القرآن صاحبًا لك في الدنيا.",
  "قال رسول الله ﷺ: «من قرأ حرفًا من كتاب الله فله به حسنة، والحسنة بعشر أمثالها». رواه الترمذي (2910)، وقال: حسن صحيح.",
  "قال رسول الله ﷺ: «والذي يقرأ القرآن ويتتعتع فيه وهو عليه شاق له أجران». متفق عليه. فلا يمنعك بطء القراءة أو مشقتها من مواصلة التعلم.",
  "قال رسول الله ﷺ: «مثل الذي يذكر ربه والذي لا يذكر ربه مثل الحي والميت». رواه البخاري (6407). فأحيِ قلبك بكثرة الذكر.",
  "قال رسول الله ﷺ: «كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن: سبحان الله وبحمده، سبحان الله العظيم». متفق عليه.",
  "قال رسول الله ﷺ: «لا يزال لسانك رطبًا من ذكر الله». رواه الترمذي (3375)، وقال: حسن غريب.",
  "قال رسول الله ﷺ: «من صلى علي واحدة صلى الله عليه بها عشرًا». رواه مسلم (408). فأكثر من الصلاة والسلام عليه.",
  "قال رسول الله ﷺ: «لأن أقول سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر، أحب إلي مما طلعت عليه الشمس». رواه مسلم (2695).",
  "قال رسول الله ﷺ: «سبق المفردون». قالوا: وما المفردون يا رسول الله؟ قال: «الذاكرون الله كثيرًا والذاكرات». رواه مسلم (2676).",
  "قال رسول الله ﷺ: «ألا أنبئكم بخير أعمالكم، وأزكاها عند مليككم، وأرفعها في درجاتكم... ذكر الله تعالى». رواه الترمذي (3377)، وصححه الألباني.",
  "قال رسول الله ﷺ: «من قال: سبحان الله وبحمده، في يوم مائة مرة، حُطت خطاياه وإن كانت مثل زبد البحر». متفق عليه.",
  "قال رسول الله ﷺ: «من لزم الاستغفار جعل الله له من كل هم فرجًا، ومن كل ضيق مخرجًا، ورزقه من حيث لا يحتسب». رواه أبو داود (1518)، وفي إسناده كلام؛ فلا يُجزم بصحته.",
  "قال رسول الله ﷺ: «أحب الكلام إلى الله أربع: سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر». رواه مسلم (2137).",
  "لا تجعل عدد الحسنات الظاهر في سجلك يشغلك عن الإخلاص؛ فالله وحده يعلم حقيقة العمل، وهو سبحانه أكرم من يضاعف الأجر.",
  "إنجازك اليوم نعمة، والمحافظة عليه توفيق. فاستعن بالله ولا تعتمد على قوتك وحدها.",
  "لا تجعل الذكر عادة على اللسان فقط؛ استحضر عظمة من تذكر، واطلب أن يوافق لسانك قلبك.",
  "اجعل بينك وبين الله عملًا خفيًّا: ركعات، أو تلاوة، أو ذكرًا لا يعلم به إلا هو.",
  "إذا رزقك الله نشاطًا في الطاعة فاحمده، وإذا ضعفت فاستعن به؛ فالقلب بين أصابع الرحمن يقلبه كيف يشاء.",
  "لا تقارن سجلّك بسجل غيرك. لكل إنسان ظروفه وطاقته، والمهم أن تصدق وتبذل وسعك.",
  "اجعل كل ختمة بداية فهم أعمق، وكل ورد فرصة لتجديد النية، وكل ذكر بابًا لمزيد من القرب من الله.",
  "اللهم لا تجعل القرآن حجة علينا، واجعله حجة لنا، وارزقنا تلاوته آناء الليل وأطراف النهار.",
  "اللهم أعنّا على ذكرك وشكرك وحسن عبادتك، وثبّتنا على طاعتك حتى نلقاك.",
  "اللهم اجعلنا من أهل القرآن الذين هم أهلك وخاصتك.",
  "واصل طريقك ولو بخطوات هادئة؛ فالثبات الصادق خير من اندفاع قصير يعقبه انقطاع.",
  "ليس المطلوب أن يكون كل يوم مثاليًّا، بل أن يكون لك في كل يوم رجوع إلى الله، ولو بخطوة صغيرة.",
  "اجعل ما قرأته نورًا في خلقك: صدقًا في لسانك، ورحمة في قلبك، وأمانة في عملك.",
  "حين ترى عدد أورادك، تذكر أن أعظم المكاسب أن يورثك الذكر قلبًا مطمئنًا ولسانًا صادقًا.",
  "اللهم بارك في وقتنا، وأصلح قلوبنا، واجعل القرآن العظيم ربيع قلوبنا ونور صدورنا."
];
function motivPick() {
  if (!MOTIVATION.length) return null;
  let last = '';
  try { last = localStorage.getItem('kh_motiv_last') || ''; } catch (e) { last = ''; }
  let idx = Math.floor(Math.random() * MOTIVATION.length);
  if (MOTIVATION.length > 1) {
    let guard = 0;
    while (String(idx) === last && guard++ < 20) idx = Math.floor(Math.random() * MOTIVATION.length);
  }
  try { localStorage.setItem('kh_motiv_last', String(idx)); } catch (e) { /* ignore */ }
  const m = MOTIVATION[idx];
  return (m && typeof m === 'object') ? m : { t: String(m || '') };
}
function motivCard() {
  const m = motivPick();
  if (!m || !m.t) return '';
  return '<div class="card motiv-card"><span class="motiv-q" aria-hidden="true">&#10077;</span>'
    + '<p class="motiv-t">' + esc(m.t) + '</p>'
    + (m.s ? '<span class="motiv-s">' + esc(m.s) + '</span>' : '') + '</div>';
}

VIEWS['/history'] = async (view) => {
  if (!S.data) { try { S.data = await api('/khatma?tz=' + encodeURIComponent(tzGuess())); } catch (e) { S.data = null; } }
  const r = await api('/history');
  const cards = r.achievements.filter(a => a.kind === 'daily');
  const certs = r.achievements.filter(a => a.kind === 'khatma');
  const totalDays = r.khatmas.reduce((n, k) => n + (k.days_count || 0), 0);
  const fmtH = (iso) => iso ? hijriLabelClient(iso) : '';
  const fmtG = (iso) => iso ? gregLabelClient(iso) : '';
  /* ملخص شخصي: بيانات حقيقية مخزنة فقط */
  let sn = null; try { sn = await api('/sanawi?tz=' + encodeURIComponent(tzGuess())); } catch (e) { sn = null; }
  const ajrD = await loadAjr();
  const khDays = (S.data && S.data.days) || [];
  const ajrPg = (ajrD && ajrD.pages) || [];
  const totalL = ajrD ? ajrD.total : AJR.totalLetters;
  let curLetters = 0; const doneP = new Set();
  khDays.forEach(d => { if (d.status === 'done') { curLetters += ajrPagesSum(ajrPg, d.page_from, d.page_to); for (let p = d.page_from; p <= d.page_to; p++) doneP.add(p); } });
  let curJuz = 0;
  for (let j = 1; j <= 30; j++) { const f = JUZ_STARTS[j - 1], t = j < 30 ? JUZ_STARTS[j] - 1 : 604; let ok = true; for (let p = f; p <= t; p++) if (!doneP.has(p)) { ok = false; break; } if (ok) curJuz++; }
  const nK = r.khatmas.length;
  /* السور: تُحسب مكتملة فقط إذا قُرئت كل صفحة فيها شيء من آياتها (مصحف المدينة، 604 صفحة). الصفحة المشتركة بين سورتين تلزم لكل منهما. */
  let curSur = 0;
  try {
    const QP = await guestPages();
    const sid = {}; Object.entries(QP.surahs || {}).forEach(([k, v]) => { sid[v] = Number(k); });
    const rg = {};
    for (let p = 1; p <= 604; p++) { const x = QP.pages && QP.pages[p]; if (!x) continue;
      for (let q = sid[x.f[0]]; q <= sid[x.l[0]]; q++) { if (!rg[q]) rg[q] = [p, p]; rg[q][0] = Math.min(rg[q][0], p); rg[q][1] = Math.max(rg[q][1], p); } }
    Object.values(rg).forEach(([f, t]) => { let ok = true; for (let p = f; p <= t; p++) if (!doneP.has(p)) { ok = false; break; } if (ok) curSur++; });
  } catch (e) { curSur = 0; }
  const allLetters = nK * totalL + curLetters;
  const allJuz = nK * 30 + curJuz;
  const allSur = nK * 114 + curSur;
  const allPages = nK * 604 + doneP.size;
  const todayStr = S.data && S.data.khatma && S.data.khatma.today_str;
  let streak = 0;
  { const list = khDays.filter(d => !todayStr || d.greg_date <= todayStr);
    let k = list.length - 1;
    if (k >= 0 && list[k].status !== 'done' && list[k].greg_date === todayStr) k--;
    while (k >= 0 && list[k].status === 'done') { streak++; k--; } }
  const missedN = (S.data && S.data.stats && S.data.stats.missedDays) || 0;
  const doneN = (S.data && S.data.stats && S.data.stats.doneDays) || 0;
  const pctM = (S.data && S.data.stats && Number(S.data.stats.progress)) || 0;
  const snOn = !!(sn && sn.started);
  const snDone = snOn ? (sn.days_done || 0) : 0, snTot = snOn ? (sn.total_days || 365) : 365, snRead = snOn ? (sn.read_count || 0) : 0;
  const pctA = snOn ? Math.min(100, Math.round(snDone / snTot * 1000) / 10) : 0;
  const cheer = nK > 0 ? 'ما شاء الله، أتممتَ القرآن كاملًا. واصل على هذا الإيقاع.'
    : streak >= 2 ? 'واظبتَ على وردك أيامًا متتالية، فاستمر.'
    : doneN > 0 ? 'بدأتَ الطريق وسجّلتَ أولى خطواتك، فواصل.'
    : 'ابدأ اليوم، فكل صفحة تقرؤها تقرّبك من ختمتك.';
  /* ===== السجلات الشاملة: كل عدّاد في التطبيق من بيانات المستخدم المخزّنة ===== */
  let khS = null; try { khS = await api('/kahf'); } catch (e) { khS = null; }
  let salS = null; try { salS = await api('/kahf/salawat'); } catch (e) { salS = null; }
  let bqS = null; try { bqS = await bqLoad(); } catch (e) { bqS = null; }
  const bqLtr = Number((BQ.letters && BQ.letters.letters) || 25864);
  const bqMul = Number((BQ.letters && BQ.letters.multiplier) || 10);
  const khReads = khS ? Number(khS.total || 0) : 0;
  const khLtr = khS ? Number(khS.letters || 0) : 0;
  const khPer = khS ? (Number(khS.hasanat || 0) || khLtr * 10) : 0;
  const khH = khReads * khPer;
  const bqReads = bqS ? Number(bqS.total || 0) : 0;
  const bqH = bqReads * bqLtr * bqMul;
  const wirdH = curLetters * AJR.mult;
  const allH = khH + bqH + wirdH;
  const salN = salS ? Number(salS.n || 0) : 0;
  const bqMissed = (bqS && bqS.miss && Number(bqS.miss.count)) || 0;
  const khStreak = khS ? Number(khS.streak || 0) : 0;
  const khatmaDays = (S.data && S.data.khatma && S.data.khatma.days_count) || 30;
  const hxCard = (ic, k, v, sub) => '<div class="hx-card"><span class="hx-ic" aria-hidden="true">' + ic + '</span><span class="hx-k">' + k + '</span><b class="hx-v">' + v + '</b>' + (sub ? '<span class="hx-s">' + sub + '</span>' : '') + '</div>';
  const hxSec = (t, sub, body) => '<section class="hx-sec"><div class="hx-sh"><h2 class="hx-h">' + t + '</h2>' + (sub ? '<span class="hx-ss">' + sub + '</span>' : '') + '</div><div class="hx-grid">' + body + '</div></section>';
  const I = {
    book: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8L12 3Z"/></svg>',
    layers: '<svg viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="m4 12.5 5 5L20 6.5"/></svg>',
    calendar: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
    flame: '<svg viewBox="0 0 24 24"><path d="M12 3s5 4.5 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 1-6 1-7.5Z"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24"><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/></svg>',
    page: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>',
    award: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-2.5 5 2.5-1.5-7"/></svg>'
  };
  const heroHtml = [
    '<div class="card card-hero rec-hero hx-hero">',
    '<span class="chip">إنجازك حتى الآن</span>',
    '<p class="rec-cheer">' + cheer + '</p>',
    '<div class="rec-bars">',
    '<div class="rec-bar"><div class="rb-t"><span>الختمة الشهرية</span><b>' + ar(pctM) + '%</b></div><div class="hbar"><i style="width:' + Math.min(100, pctM) + '%"></i></div></div>',
    '<div class="rec-bar"><div class="rb-t"><span>الختمة التدبرية</span><b>' + (snOn ? ar(pctA) + '%' : 'لم تبدأ') + '</b></div><div class="hbar"><i style="width:' + pctA + '%"></i></div></div>',
    '</div></div>'
  ].join('');
  const secReads = hxSec('قراءاتك', 'من سجلّك الفعلي', [
    hxCard(I.book, 'مرات قراءة سورة البقرة', countWord(bqReads, 'time', fmtInt), bqS && bqS.streak ? 'سلسلة ' + countWord(bqS.streak, 'day', fmtInt) : 'ورد البقرة اليومي'),
    hxCard(I.moon, 'قراءات سورة الكهف', countWord(khReads, 'time', fmtInt), khStreak ? 'سلسلة ' + countWord(khStreak, 'friday', fmtInt) : 'جُمَع الكهف'),
    hxCard(I.star, 'الصلاة على النبي ﷺ', countWord(salN, 'time', fmtInt), salN ? 'صلاة الله عليك ' + fmtInt(salN * 10) : 'لم تُصلِّ بعد'),
    hxCard(I.calendar, 'أيام قرأت فيها', countWord(doneN, 'day', fmtInt), 'من ' + fmtInt(khatmaDays) + ' يومًا')
  ].join(''));
  const secMonthly = hxSec('الختمة الشهرية', 'وردك اليومي', [
    hxCard(I.award, 'ختمات شهرية أتممتها', countWord(nK, 'khatma', fmtInt), nK ? 'ما شاء الله' : 'لم تُتمّ ختمة بعد'),
    hxCard(I.layers, 'أجزاء قرأتها', countWord(allJuz, 'juz', fmtInt), 'في ' + countWord(nK, 'khatma', fmtInt)),
    hxCard(I.check, 'أيام أتممتها', countWord(doneN, 'day', fmtInt), 'في الختمة الحالية'),
    hxCard(I.calendar, 'أيام فاتتك', countWord(missedN, 'day', fmtInt), bqMissed ? 'و' + fmtInt(bqMissed) + ' في ورد البقرة' : 'في الختمة الحالية'),
    hxCard(I.flame, 'أيام متتالية', countWord(streak, 'day', fmtInt), 'على وردك')
  ].join(''));
  const secHasanat = hxSec('حسناتك', 'الحسنة بعشر أمثالها', [
    hxCard(I.moon, 'من الكهف', countWord(khH, 'hasana', fmtInt), khReads ? fmtInt(khReads) + ' × ' + fmtInt(khPer) : 'لا قراءات بعد'),
    hxCard(I.book, 'من ورد البقرة', countWord(bqH, 'hasana', fmtInt), bqReads ? fmtInt(bqReads) + ' × ' + fmtInt(bqLtr * bqMul) : 'لا قراءات بعد'),
    hxCard(I.page, 'من الجزء اليومي', countWord(wirdH, 'hasana', fmtInt), 'عن ' + countWord(curLetters, 'letter', fmtInt)),
    hxCard(I.sparkle, 'المجموع الكلي', countWord(allH, 'hasana', fmtInt), 'بإذن الله وكرمه')
  ].join(''));
  const secSanawi = hxSec('الختمة التدبرية', 'رحلتك السنوية', [
    hxCard(I.sparkle, 'وصلتَ إلى اليوم', snOn ? fmtInt(snDone) + ' من ' + fmtInt(snTot) : 'لم تبدأ', snOn ? ar(pctA) + '% من الختمة' : 'ابدأها من صفحة الختمة السنوية'),
    hxCard(I.book, 'وقفات تدبرية', snOn ? fmtInt(snRead) : '0', 'آيات تدبرتها'),
    hxCard(I.page, 'صفحات قرأتها', countWord(allPages, 'page', fmtInt), 'في ' + countWord(nK, 'khatma', fmtInt)),
    hxCard(I.check, 'سور أتممتها', countWord(allSur, 'surah', fmtInt), 'حروف: ' + countWord(allLetters, 'letter', fmtInt))
  ].join(''));
  const secAwards = hxSec('إنجازاتك', 'بطاقات وشهادات', [
    hxCard(I.award, 'بطاقات إنجاز', countWord(cards.length, 'card', fmtInt), 'بطاقة يومية'),
    hxCard(I.star, 'شهادات ختمة', countWord(certs.length, 'cert', fmtInt), 'شهادة إتمام')
  ].join(''));
  const bigHtml = '<div class="hx-big">'
    + '<div class="hx-big-c is-gold"><span>حسناتك بإذن الله</span><b>' + fmtInt(allH) + '</b><i>حسنة</i></div>'
    + '<div class="hx-big-c"><span>أجزاء قرأتها</span><b>' + fmtInt(allJuz) + '</b><i>جزءًا</i></div>'
    + '</div>';
  const summary = motivCard() + bigHtml + heroHtml + secReads + secMonthly + secHasanat + secSanawi + secAwards;
  view.innerHTML = `
    <div style="margin-bottom:14px">
      <h1 style="margin:0">السجلات</h1>
      <p class="muted" style="margin:0">كل ختمة أتممتها، وكل بطاقة إنجاز سجّلتها</p>
    </div>
    ${summary}
    <div class="card">
      <h3 style="margin:0 0 10px">بطاقات الإنجاز</h3>
      ${r.khatmas.map(k => `
        <div class="day" style="grid-template-columns:minmax(0,1fr) auto">
          <div>
            <strong>ختمة ${esc(k.month_name)} ${ar(k.hijri_year)}هـ</strong>
            <div class="meta">${countWord(k.days_count, 'day', ar)} · <span dir="ltr">${esc(k.start_date)} → ${esc(k.end_date)}</span></div>
          </div>
          ${certs.filter(c => c.khatma_id === k.id).length
            ? `<button class="btn btn-ghost btn-sm" data-cert="${certs.find(c => c.khatma_id === k.id).id}">شهادة الختمة</button>`
            : `<span class="pill pill-ok">مكتملة</span>`}
        </div>`).join('')}
      ${cards.length ? cards.slice(0, 30).map(a => `
        <div class="day" style="grid-template-columns:minmax(0,1fr) auto">
          <div>
            <strong>اليوم ${ar(a.day_number)}${a.days_count ? ` من ${ar(a.days_count)}` : ''} · صفحة ${ar(a.page_from)} إلى ${ar(a.page_to)}</strong>
            <div class="meta">${esc(a.month_name || '')} · ${esc(fmtH(a.hijri_date))} — <span dir="ltr">${esc(fmtG(a.greg_date))}</span></div>
          </div>
          <button class="btn btn-ghost btn-sm" data-card="${a.id}">البطاقة</button>
        </div>`).join('')
      : `<div class="empty"><div class="empty-ic">✦</div><h3>لا توجد إنجازات مسجَّلة بعد</h3><p>سجّل ورد أول يوم وستظهر بطاقتك هنا.</p></div>`}
    </div>`;
  $$('[data-card]', view).forEach(b => b.onclick = async () => {
    const a = r.achievements.find(x => x.id === b.dataset.card);
    await showCardFor(a);
  });
  $$('[data-cert]', view).forEach(b => b.onclick = async () => {
    const a = r.achievements.find(x => x.id === b.dataset.cert);
    const k = r.khatmas.find(x => x.id === a.khatma_id) || {};
    await showCardFor({ ...a, kind: 'khatma', month_name: k.month_name || a.month_name || '', hijri_month: k.hijri_month || a.hijri_month || null, hijri_year: k.hijri_year || a.hijri_year, page_from: 1, page_to: 604, pages: 604, day_number: null, juzCount: 30 });
  });
};

/* --------------------------- بطاقة الإنجاز (canvas) -------------------------- */
async function ensureFonts() {
  const loads = [
    '400 52px "Noto Naskh Arabic"', '400 52px "Amiri Quran"', '400 30px Amiri',
    '400 18px Cairo', '400 21px Cairo', '400 26px Cairo', '600 19px Cairo', '600 26px Cairo',
    '700 19px Cairo', '700 25px Cairo', '700 30px Cairo', '800 19px Cairo', '800 26px Cairo',
    '800 30px Cairo', '800 34px Cairo', '800 58px Cairo', '800 60px Cairo'
  ];
  try { await Promise.all(loads.map(f => document.fonts.load(f))); } catch { /* ignore */ }
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxWidth && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// رمز QR الرسمي — مضمّن في القالب نفسه، لا يعتمد على أي طلب شبكة
const QR_DATA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAZAAAAGQAQAAAACoxAthAAACpklEQVR42u2cQW6rQBBEqwLSeIdvgG+Cb4Z9M7gJvoHZgQSuv5jBkOwSKZO/qFmB4G1are7qmgEK310fMGLkO0vP/ZqSbkGSpFshpfyrj3lYy0E2kiMt25iI6qgnENQBlbQAQJAW1ELKVS1OSyO5kJUkTwBQ6TbzSj1xL1FLE/qgAQB6krw5Ykb+ABl5C+qAkZJ68oRmccSM5EbKz7eVMLNZud3PBFAPjpiR/EghSVOqlmn0IdkkQTkAQCNJbuJGsiF3xnV9j0E8A4V6YuZ15QWY0yulI2YkSxOv9LmJQ1CcgwAE9SUAOWJGciK7bxnUpavmdXyh0ABNaF6oopnpIBvJkpZJW0b5GCRFM3PAJjyRBKd9SyM/Q9oFDyLonvierEXyAgRpJhmHm1QHHTEjv1/6trU13b3KxYfLeyfRHdlIboQn9MV7J3EkgySe4ngtSS+M1OKIGclULW/HqnlL80srDZDeQ42FopHMTXwBoCkdB0o2+KfzFtvM3cpN3EgWJPVrhNSnpU48417iQY28riQx80pJ9saN5GvihQYgqGNq5LsJGdQV73nI1dJIXhPyYH9/NSF3bflEa21pJFdatssh8w5bN4AmNEs8RBnT0tXSSFZEklbWR9+yFoLuJQBW0guVtaWRn56ELARgPgEYiQAA4znWwjA1S/kgZoKv8QywHhxkI1ncnn3FprubkFtH3s1IC0UjmdyebX0cBeMaN7hjRz7FB628wW0kE/L+JnH7+EusFZ3JfY6JxvnKiyNmJI+2XEsAYYqaMgjCSBRHbQmAm+B0kI38CZJ2FB/UhL6M2lIrz46Ykb9C0gc1mnlJmvKxC08fnjSSDdm/SdyrJcNhEgf2k5WOmJFfR778HeiJdgKAKh0DSjnr40BGsiL0j9GM/H/IP8BaDtJE0/RBAAAAAElFTkSuQmCC';

async function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (/^https?:/i.test(src) && !src.startsWith(location.origin)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}


/* ارتفاع بطاقة التدبر: صيغة واحدة للقياس المسبق وللرسم، حتى لا يتداخل أي سطر مهما طال النص */
function tadCardHeight(a, t, q, sl) {
  return 54 + (a ? a * 50 + 10 + 30 : 0) + t * 46 + 8 + (q ? 36 + q * 38 + 14 : 0) + 14 + sl * 30 + 26;
}
function altAyahLabel(it) {
  return String(it.s || '').replace(/^سورة\s*/, '') + ': ' + (String(it.af) === String(it.at) ? '\u2066' + it.af + '\u2069' : '\u2066' + it.af + '-' + it.at + '\u2069');
}
function altSourceLine(it) {
  return 'المصدر: القرآن تدبر وعمل · altadabbur.com' + (it.r ? ' · ' + it.r : '') + ' · ' + altAyahLabel(it);
}
async function renderCardBlob(data, opts) {
  opts = opts || {};
  await ensureFonts();
  await tadabburAll();
  const W = 1080, PAD = 64;
  /* نجهّز عنصر التدبر ونقيس ارتفاعه قبل إنشاء الكانفس، عشان ارتفاع الكارت يكفي ولا يحصل تداخل */
  const tJuzPre = juzOfPage(data.pageFrom || 1);
  const tSeedPre = (data.dayNumber || 0) + (data.pageFrom || 0);
  const altPre = ('altItem' in opts) ? opts.altItem : (data.certificate ? null : await pickAltTadabbur(tJuzPre));
  const mctx = document.createElement('canvas').getContext('2d');
  mctx.direction = 'rtl';
  const mAmiri = (s, w = 400) => `${w} ${s}px 'Noto Naskh Arabic', 'Amiri Quran', serif`;
  const mCairo = (s, w = 600) => `${w} ${s}px Cairo`;
  let preTadH = 0;
  if (altPre && altPre.t) {
    const innerTW = W - 2 * PAD - 52;
    mctx.font = mAmiri(33);
    const ayL = altPre.a ? wrapText(mctx, bidi(String(altPre.a)), innerTW - 30) : [];
    mctx.font = mAmiri(30);
    const txL = wrapText(mctx, bidi(String(altPre.t)), innerTW);
    mctx.font = mCairo(23, 600);
    const qL = altPre.q ? wrapText(mctx, bidi(String(altPre.q)), innerTW - 10) : [];
    mctx.font = mCairo(20, 600);
    const sL = wrapText(mctx, bidi(altSourceLine(altPre)), innerTW);
    preTadH = tadCardHeight(ayL.length, txL.length, qL.length, sL.length);
  }
  const H = Math.max(2060, Number(opts.minH) || 0, 1384 + preTadH + 470);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.direction = 'rtl';
  ctx.textBaseline = 'top';

  const KUFI = (s, w = 800) => `${w} ${s}px Cairo`;
  const CAIRO = (s, w = 600) => `${w} ${s}px Cairo`;
  const AMIRI = (s, w = 400) => `${w} ${s}px 'Noto Naskh Arabic', 'Amiri Quran', serif`;
  const INK = '#0b2350', BLUE = '#123a78', BLUE2 = '#2f7fd1', MUTED = '#7b8fa3',
        SOFT = '#5b7692', LINE = '#dbe7f4';

  const day = ar(data.dayNumber), of = ar(data.ofDays || 30);

  /* ---------- خلفية ---------- */
  ctx.fillStyle = '#f2f6fb';
  ctx.fillRect(0, 0, W, H);

  /* ---------- شهادة إتمام الختمة (تصميم أخضر/ذهبي) ---------- */
  if (data.certificate) {
    const GOLD = '#d8b978', GOLD_LINE = 'rgba(216,185,120,.55)', GOLD_FAINT = 'rgba(216,185,120,.26)',
          CREAM = '#f6efdf', CREAM_80 = 'rgba(246,239,223,.80)', CREAM_62 = 'rgba(246,239,223,.72)';

    // أرقام لاتينية بفاصل آلاف لاتيني (طلب حسام: كل أرقام الشهادة إنجليزية)
    const lat = (str) => String(str).replace(/[0-9]/g, (d) => String('0123456789'.indexOf(d)));
    const drawNum = (value, cx, y, size, weight, color, prefix) => {
      const str = Number(value || 0).toLocaleString('en-US');
      ctx.font = `${weight} ${size}px Cairo`;
      ctx.textAlign = 'center'; ctx.fillStyle = color;
      ctx.fillText(str, cx, y);
      if (prefix) {
        const w = ctx.measureText(str).width;
        ctx.font = `700 ${Math.round(size * 0.62)}px Cairo`;
        ctx.fillText(prefix, cx - w / 2 - 22, y + 12);
      }
      ctx.textAlign = 'center';
    };

    // تخطيط مسبق: كل المسافات محسوبة قبل الرسم
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.direction = 'rtl';
    ctx.font = KUFI(58, 800);
    const nameLines = wrapText(ctx, bidi(String(data.name || '')), W - 320).slice(0, 2);
    ctx.font = AMIRI(30);
    const phraseLines = wrapText(ctx, bidi('الحسنة بعشر أمثالها، والله يضاعف لمن يشاء إلى سبعمائة ضعف'), W - 300).slice(0, 2);

    const plateW = 198, plateH = 140, plateY = 92;
    const brandY = plateY + plateH + 26;
    const dy = brandY + 76;
    const titleY = dy + 34;
    const subY = titleY + 106;
    const nameY = subY + 64;
    const nameEnd = nameY + nameLines.length * 76;
    const duaY = nameEnd + 52;
    const py = duaY + 112, ph = 178, pw = W - 200, px = 100;
    const phraseY = py + ph + 46;
    const encY = phraseY + phraseLines.length * 42 + 34;
    const metaY = encY + 76;
    const qrS = 124, qrY = metaY + 100;
    const CH = qrY + qrS + 56;
    cv.height = CH;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.direction = 'rtl';

    // خلفية خضراء هادئة
    const bg = ctx.createLinearGradient(0, 0, 0, CH);
    bg.addColorStop(0, '#082e20'); bg.addColorStop(.45, '#0a3a29'); bg.addColorStop(1, '#051f17');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, CH);
    const glow = ctx.createRadialGradient(W / 2, 150, 60, W / 2, 150, 820);
    glow.addColorStop(0, 'rgba(216,185,120,.09)'); glow.addColorStop(1, 'rgba(216,185,120,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 820);

    // إطار مزدوج هادئ
    ctx.strokeStyle = GOLD_LINE; ctx.lineWidth = 3;
    roundRect(ctx, 30, 30, W - 60, CH - 60, 28); ctx.stroke();
    ctx.strokeStyle = GOLD_FAINT; ctx.lineWidth = 1.2;
    roundRect(ctx, 48, 48, W - 96, CH - 96, 22); ctx.stroke();
    const diamond = (cx, cy, r) => {
      ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill();
    };
    ctx.fillStyle = 'rgba(216,185,120,.75)';
    [[66, 66], [W - 66, 66], [66, CH - 66], [W - 66, CH - 66]].forEach(([x, y]) => diamond(x, y, 7));

    // اللوجو على لوحة كريمية
    ctx.fillStyle = CREAM;
    roundRect(ctx, (W - plateW) / 2, plateY, plateW, plateH, 24); ctx.fill();
    const lg = await loadImage(data.logo || '/logo.png?v=3');
    if (lg) {
      const lh = 88, lw = Math.round(lh * (lg.width / lg.height));
      ctx.drawImage(lg, (W - lw) / 2, plateY + (plateH - lh) / 2, lw, lh);
    }

    // اسم المنصة
    ctx.font = KUFI(30, 800); ctx.fillStyle = GOLD;
    ctx.fillText('ختمتي الشهرية والسنوية', W / 2, brandY);

    // فاصل ذهبي
    ctx.strokeStyle = GOLD_LINE; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(W / 2 - 190, dy); ctx.lineTo(W / 2 - 34, dy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W / 2 + 34, dy); ctx.lineTo(W / 2 + 190, dy); ctx.stroke();
    ctx.fillStyle = GOLD; diamond(W / 2, dy, 6);

    // العنوان
    ctx.font = KUFI(74, 800); ctx.fillStyle = CREAM;
    ctx.fillText('شهادة تقدير', W / 2, titleY);
    ctx.font = AMIRI(30); ctx.fillStyle = CREAM_62;
    ctx.fillText(bidi('تُمنح هذه الشهادة تقديرًا لإتمام ثلاثين جزءًا من القرآن الكريم'), W / 2, subY);

    // الاسم الكامل
    ctx.font = KUFI(58, 800); ctx.fillStyle = '#dcbf85';
    let ny2 = nameY;
    nameLines.forEach((l) => { ctx.fillText(l, W / 2, ny2); ny2 += 76; });

    ctx.strokeStyle = GOLD_FAINT; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(W / 2 - 186, nameEnd + 10); ctx.lineTo(W / 2 + 186, nameEnd + 10); ctx.stroke();

    // الدعاء
    ctx.font = AMIRI(42); ctx.fillStyle = CREAM;
    ctx.fillText(bidi('تقبّل الله منك، وجعلها في ميزان حسناتك'), W / 2, duaY);

    // لوحة الأرقام
    const juzN = Math.min(30, Math.max(1, Number(data.juzCount || 30)));
    // مصدر واحد للأرقام: نفس جدول الحروف اللي بيستخدمه الكابشن وصفحة الأجور
    const letters = Number((data && data.letters) || AJR.totalLetters || 0) || JUZ_LETTERS.slice(0, juzN).reduce((x2, y2) => x2 + y2, 0);
    ctx.fillStyle = 'rgba(255,255,255,.045)';
    roundRect(ctx, px, py, pw, ph, 24); ctx.fill();
    ctx.strokeStyle = GOLD_FAINT; ctx.lineWidth = 1.2;
    roundRect(ctx, px, py, pw, ph, 24); ctx.stroke();
    ctx.strokeStyle = 'rgba(216,185,120,.20)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(W / 2, py + 34); ctx.lineTo(W / 2, py + ph - 34); ctx.stroke();

    ctx.font = KUFI(24, 600); ctx.fillStyle = '#c8a86a';
    ctx.fillText('حروف الختمة كاملة', W / 2 + pw / 4, py + 32);
    drawNum(letters, W / 2 + pw / 4, py + 76, 54, 800, CREAM, '');

    ctx.font = KUFI(24, 600); ctx.fillStyle = '#c8a86a';
    ctx.fillText('الحسنات بإذن الله', W / 2 - pw / 4, py + 32);
    drawNum(letters * 10, W / 2 - pw / 4, py + 76, 54, 800, CREAM, '≈');

    // الحسنة بعشر أمثالها … إلى سبعمائة ضعف
    ctx.font = AMIRI(31); ctx.fillStyle = CREAM_80;
    let phy = phraseY;
    phraseLines.forEach((l) => { ctx.fillText(l, W / 2, phy); phy += 42; });

    // جملة تشجيعية
    ctx.font = AMIRI(36); ctx.fillStyle = CREAM;
    ctx.fillText(bidi('وإن شاء الله تختم الشهر القادم والذي بعده'), W / 2, encY);

    // بيانات الختمة
    const meta = data.certFooter || (data.hijriLabel ? ('ختمة ' + data.hijriLabel) : (data.monthName ? 'ختمة ' + data.monthName : ''));
    if (meta) {
      ctx.font = CAIRO(22, 600); ctx.fillStyle = CREAM_62;
      ctx.fillText(bidi(lat(meta)), W / 2, metaY);
    }

    // رمز الاستجابة السريعة
    const qrImg = (await loadImage(QR_DATA)) || (data.qr ? await loadImage(data.qr) : null);
    if (qrImg) {
      ctx.save();
      ctx.fillStyle = CREAM; roundRect(ctx, W / 2 - qrS / 2, qrY, qrS, qrS, 14); ctx.fill();
      roundRect(ctx, W / 2 - qrS / 2, qrY, qrS, qrS, 14); ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, W / 2 - qrS / 2 + 10, qrY + 10, qrS - 20, qrS - 20);
      ctx.restore();
    }
    ctx.font = CAIRO(19, 400); ctx.fillStyle = CREAM_62;
    ctx.fillText(bidi('امسح رمز الاستجابة السريعة للاطلاع على صفحاتنا'), W / 2, qrY - 34);

    return new Promise((resolve) => cv.toBlob(resolve, 'image/png', 0.96));
  }

  /* ---------- الهيدر ---------- */
  const hg = ctx.createLinearGradient(0, 0, W, 296);
  hg.addColorStop(0, '#0b2350'); hg.addColorStop(.42, '#123a78'); hg.addColorStop(1, '#2f7fd1');
  ctx.fillStyle = hg; ctx.fillRect(0, 0, W, 296);
  const sg = ctx.createLinearGradient(0, 0, W, 0);
  sg.addColorStop(0, '#4aa3e0'); sg.addColorStop(.5, '#a9d6f7'); sg.addColorStop(1, '#4aa3e0');
  ctx.fillStyle = sg; ctx.fillRect(0, 288, W, 8);

  // اللوجو + اسم المنصة
  const lg = await loadImage(data.logo || '/logo.png?v=3');
  const lh = 76, lw = Math.round(lh * ((lg && lg.width && lg.height) ? (lg.width / lg.height) : 1.401));
  const lx = W - PAD - lw, ly = 50;
  if (lg) ctx.drawImage(lg, lx, ly, lw, lh);
  const brandRight = lg ? lx - 16 : W - PAD;
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
  ctx.font = KUFI(27);
  ctx.fillText('ختمتي الشهرية والسنوية', brandRight, ly + 2);

  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = KUFI(60);
  const hm = String(data.hijriLabel || '').match(/^(\S+) (.+) (\S+)هـ$/);
  const hMonthIdx = hm ? HIJRI_AR.indexOf(hm[2]) : -1;
  if (hm && hMonthIdx >= 0) {
    ctx.fillText(bidi(`${hm[1]} ${hm[2]}`), W - PAD, 152);
    ctx.font = CAIRO(27, 400); ctx.fillStyle = '#d3e6f8';
    ctx.fillText(bidi(`الختمة ${HIJRI_ORD_F[hMonthIdx]} لعام ${hm[3]}هـ`), W - PAD, 234);
  } else {
    ctx.fillText(bidi(`اليوم ${day} من ${of}`), W - PAD, 152);
    ctx.font = CAIRO(27, 400); ctx.fillStyle = '#d3e6f8';
    ctx.fillText(bidi(data.monthName || ''), W - PAD, 234);
  }

  /* ---------- سطر التقديم: قد أتم الأخ/الأخت … قراءة الجزء … بفضل الله عز وجل ---------- */
  let y = 330;
  const gnd = (data.gender === 'female') ? 'female' : (data.gender === 'male' ? 'male' : '');
  if (data.name !== undefined) {
    const j1 = juzOfPage(data.pageFrom || 1), j2 = juzOfPage(data.pageTo || data.pageFrom || 1);
    const twoJuz = !!(j1 && j2 && j1 !== j2);
    const juzWord = (n) => JUZ_GEN[(Number(n) || 1) - 1] || '';
    const juzPart = twoJuz ? ('الجزأين ' + juzWord(j1) + ' و' + juzWord(j2)) : ('الجزء ' + juzWord(j1 || data.dayNumber));
    const fromPart = gnd === 'female' ? 'من الأخت' : (gnd === 'male' ? 'من الأخ' : 'من');
    /* نفس الخط ونفس الوزن ونفس الحجم للسطر كله — الألوان وحدها تختلف */
    const F_INTRO = AMIRI(32);
    const parts = [
      { t: 'تم بفضل الله عز وجل قراءة', f: F_INTRO, c: INK },
      { t: juzPart, f: F_INTRO, c: '#8a6d12' },
      { t: 'من', f: F_INTRO, c: INK },
      { t: String(data.name || ''), f: F_INTRO, c: INK }
    ];
    const innerW = W - 2 * PAD - 56;
    const words = [];
    ctx.font = AMIRI(32);
    const SP = ctx.measureText(' ').width;
    parts.forEach((pp) => {
      ctx.font = pp.f;
      const whole = String(pp.t).trim();
      if (!whole) return;
      // الجزء يُلف عند حدود المقاطع، والمقطع الطويل وحده يُقسَّم كلمات
      if (ctx.measureText(whole).width <= innerW * 0.92) {
        words.push({ t: whole, f: pp.f, c: pp.c, w: ctx.measureText(whole).width, sp: SP });
      } else {
        const ws = whole.split(/\s+/).filter(Boolean);
        ws.forEach((w) => {
          ctx.font = pp.f;
          words.push({ t: w, f: pp.f, c: pp.c, w: ctx.measureText(w).width, sp: SP });
        });
      }
    });
    const lines = [];
    let cur = [], curW = 0;
    for (const it of words) {
      const add = it.w + it.sp;
      if (cur.length && curW + add > innerW) { lines.push({ items: cur, w: curW - (cur[cur.length - 1].sp || 0) }); cur = []; curW = 0; }
      cur.push(it); curW += add;
    }
    if (cur.length) lines.push({ items: cur, w: curW - (cur[cur.length - 1].sp || 0) });
    const lineH = 54, padY = 26;
    const bh = lines.length * lineH + padY * 2 - 6;
    ctx.save();
    ctx.shadowColor = 'rgba(18,58,120,.10)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#fff'; roundRect(ctx, PAD, y, W - 2 * PAD, bh, 22); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(201,162,92,.55)'; ctx.lineWidth = 2;
    roundRect(ctx, PAD, y, W - 2 * PAD, bh, 22); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#c9a25c'; ctx.fillRect(W - PAD - 8, y + 10, 8, bh - 20);
    ctx.restore();
    lines.forEach((ln, li) => {
      let x = W / 2 + ln.w / 2;
      const base = y + padY + li * lineH + 6;
      ln.items.forEach((it) => {
        ctx.font = it.f; ctx.fillStyle = it.c; ctx.textAlign = 'right';
        ctx.fillText(it.t, x, base);
        x -= (it.w + it.sp);
      });
    });
    y += bh + 16;
  } else {
    ctx.font = KUFI(58); ctx.fillStyle = INK;
    const nameLines = wrapText(ctx, bidi(data.name || ''), W - 2 * PAD).slice(0, 2);
    nameLines.forEach((l, i) => ctx.fillText(l, W - PAD, y + i * 76));
    y += nameLines.length * 76 + 2;
  }

  if (data.handle) {
    ctx.save();
    ctx.direction = 'ltr'; ctx.textAlign = 'right';
    ctx.font = CAIRO(26, 600); ctx.fillStyle = BLUE2;
    ctx.fillText('@' + String(data.handle).replace(/^@/, ''), W - PAD, y + 4);
    ctx.restore();
    y += 38;
  }

  /* ---------- شرائح النطاق ---------- */
  const chips = [
    { k: 'الصفحات', v: `من صفحة ${ar(data.pageFrom)} إلى صفحة ${ar(data.pageTo)}` },
    { k: 'اليوم', v: `${day} من ${of}` }
  ];
  const chipTop = y + 22, chipH = 58;
  let cx = W - PAD;
  for (const ch of chips) {
    ctx.font = CAIRO(19, 600);
    const kw = ctx.measureText(ch.k).width;
    ctx.font = KUFI(25);
    const vw = ctx.measureText(bidi(ch.v)).width;
    const cw = 22 + kw + 10 + vw + 22;
    const chx = cx - cw;
    ctx.save();
    ctx.shadowColor = 'rgba(18,58,120,.09)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fff'; roundRect(ctx, chx, chipTop, cw, chipH, 16); ctx.fill();
    ctx.restore();
    ctx.textAlign = 'right';
    ctx.font = CAIRO(19, 600); ctx.fillStyle = '#6b8299';
    ctx.fillText(ch.k, cx - 22, chipTop + 19);
    ctx.font = KUFI(25); ctx.fillStyle = BLUE;
    ctx.fillText(bidi(ch.v), cx - 22 - kw - 10, chipTop + 15);
    cx = chx - 14;
  }

  /* ---------- شريط التقدم ---------- */
  const progTop = chipTop + chipH + 18;
  ctx.textAlign = 'right'; ctx.font = CAIRO(21, 400); ctx.fillStyle = SOFT;
  ctx.fillText((data.texts && data.texts.readLabel) || 'المقروء من القرآن الكريم', W - PAD, progTop);
  ctx.save();
  ctx.direction = 'ltr'; ctx.textAlign = 'left';
  ctx.font = KUFI(30); ctx.fillStyle = BLUE;
  ctx.fillText((data.texts && data.texts.readText) || (LATIN ? `${Number(data.readPercent || 0)}%` : `${arf(data.readPercent)}٪`), PAD, progTop - 5);
  ctx.restore();

  const barTop = progTop + 34, barW = W - 2 * PAD, barH = 15;
  ctx.fillStyle = LINE; roundRect(ctx, PAD, barTop, barW, barH, barH / 2); ctx.fill();
  const pct = Math.max(0, Math.min(100, Number(data.readPercent) || 0));
  const fw = Math.max(barH, barW * pct / 100);
  const pg = ctx.createLinearGradient(PAD, 0, PAD + barW, 0);
  pg.addColorStop(0, '#1b4fa0'); pg.addColorStop(1, '#4aa3e0');
  ctx.save();
  roundRect(ctx, PAD, barTop, barW, barH, barH / 2); ctx.clip();
  ctx.fillStyle = pg; ctx.fillRect(PAD, barTop, fw, barH);
  ctx.restore();

  /* ---------- الأجزاء المتمَّمة ---------- */
  ctx.textAlign = 'center'; ctx.font = CAIRO(21, 600); ctx.fillStyle = SOFT;
  ctx.fillText(bidi((data.texts && data.texts.juzText) || ''), W / 2, barTop + barH + 34);

  /* ---------- بطاقة الآيات ---------- */
  const ayTop = barTop + barH + 68;
  const bandTop = 1190;
  const ayHMax = Math.max(230, bandTop - 30 - ayTop);

  const segs = [];
  if (data.ayahFrom) segs.push({ lab: 'من قوله تعالى', q: data.ayahFrom, r: data.ayahFromRef });
  if (data.ayahTo) segs.push({ lab: 'إلى قوله تعالى', q: data.ayahTo, r: data.ayahToRef });

  const textX = W - PAD - 38;
  const innerW = (W - 2 * PAD) - 30 - 38;
  const divH = 27;
  const QF = (sz) => `400 ${sz}px 'Noto Naskh Arabic', serif`;
  const BF = (sz) => `400 ${sz}px 'Amiri Quran', Amiri, serif`;
  const LAYOUT = (s) => {
    const out = [];
    let h = 0;
    ctx.font = BF(s);
    const bw = ctx.measureText('\uFD3F').width;
    const avail = innerW - bw - 14;
    ctx.font = QF(s);
    segs.forEach((sgm, i) => {
      if (i) h += divH;
      const lines = wrapText(ctx, bidi(sgm.q), avail);
      h += 30 + (1.35 * s + (lines.length - 1) * 1.72 * s + 1.05 * s) + 30;
      out.push(lines);
    });
    return { h, out, bw, avail };
  };
  let s = 50, lay = LAYOUT(s);
  const maxH = ayHMax - 44;
  while (lay.h > maxH && s > 15) { s -= 1; lay = LAYOUT(s); }

  const ayH = ayHMax;
  ctx.save();
  ctx.shadowColor = 'rgba(18,58,120,.10)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#fff'; roundRect(ctx, PAD, ayTop, W - 2 * PAD, ayH, 22); ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, PAD, ayTop, W - 2 * PAD, ayH, 22); ctx.clip();
  ctx.fillStyle = BLUE2; ctx.fillRect(W - PAD - 8, ayTop, 8, ayH);
  ctx.restore();

  let ty = ayTop + Math.max(23, (ayH - lay.h) / 2);
  segs.forEach((sgm, i) => {
    if (i) {
      ctx.save();
      ctx.setLineDash([7, 7]); ctx.lineWidth = 2; ctx.strokeStyle = LINE;
      ctx.beginPath(); ctx.moveTo(PAD + 30, ty + divH / 2); ctx.lineTo(W - PAD - 38, ty + divH / 2);
      ctx.stroke(); ctx.restore();
      ty += divH;
    }
    ctx.textAlign = 'right';
    ctx.font = CAIRO(19, 400); ctx.fillStyle = MUTED;
    ctx.fillText(sgm.lab, textX, ty);
    ty += 30;
    ctx.fillStyle = '#12233d';
    ctx.textBaseline = 'alphabetic';
    var lineTop = ty;
    var base0 = lineTop + 1.35 * s;
    var right = textX - lay.bw - 14;
    ctx.font = QF(s);
    lay.out[i].forEach((l, k) => ctx.fillText(l, right, base0 + k * 1.72 * s));
    ctx.font = BF(s);
    ctx.fillText('\uFD3F', textX, base0);
    var lastLine = lay.out[i][lay.out[i].length - 1];
    ctx.font = QF(s);
    var wLast = ctx.measureText(lastLine).width;
    ctx.font = BF(s);
    ctx.fillText('\uFD3E', right - wLast - 10, base0 + (lay.out[i].length - 1) * 1.72 * s);
    ctx.textBaseline = 'top';
    ty = lineTop + 1.35 * s + (lay.out[i].length - 1) * 1.72 * s + 1.05 * s;
    ctx.font = KUFI(20); ctx.fillStyle = BLUE2;
    ctx.fillText(sgm.r || '', textX, ty + 2);
    ty += 30;
  });

  /* ---------- أجر هذا الجزء (من جدول الحروف نفسه) ---------- */
  const jz = data.juz || null;
  if (jz && jz.letters) {
    const bandH = 170;
    ctx.save();
    ctx.shadowColor = 'rgba(18,58,120,.10)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#fdf6e3'; roundRect(ctx, PAD, bandTop, W - 2 * PAD, bandH, 22); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(201,162,92,.55)'; ctx.lineWidth = 2;
    roundRect(ctx, PAD, bandTop, W - 2 * PAD, bandH, 22); ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.font = KUFI(28); ctx.fillStyle = '#6b4f00';
    ctx.fillText(bidi(jz.label), W - PAD - 26, bandTop + 20);
    ctx.font = CAIRO(23, 600); ctx.fillStyle = '#8a6d12';
    ctx.fillText(bidi((data.texts && data.texts.lettersText) || ('حروف الجزء ' + fmtInt(jz.letters) + ' حرفًا')), W - PAD - 26, bandTop + 60);

    ctx.textAlign = 'left';
    ctx.font = KUFI(36); ctx.fillStyle = '#8a6d12';
    ctx.fillText(bidi((data.texts && data.texts.hasanatText) || ('≈ ' + fmtInt(jz.hasanat) + ' حسنة بإذن الله')), PAD + 26, bandTop + 20);
    ctx.font = CAIRO(20, 400); ctx.fillStyle = '#a08736';
    ctx.fillText(bidi(jz.noteText || 'حساب تقريبي: لكل حرف عشر حسنات'), PAD + 26, bandTop + 66);

    ctx.textAlign = 'center';
    ctx.font = CAIRO(23, 600); ctx.fillStyle = '#6b4f00';
    ctx.fillText(bidi(jz.lineText || 'والله يضاعف لمن يشاء · نسأل الله القبول'), W / 2, bandTop + 116);
  }

  /* ---------- فائدة تدبرية من الجزء الذي قرأه: الآية ثم الفائدة ثم المصدر ---------- */
  let tadEndY = 0;
  const tJuz = tJuzPre;
  const tSeed = tSeedPre;
  const altItem = altPre;
  const tdItem = altItem
    ? {
        text: altItem.t, ayah_text: altItem.a || altItem.a1 || '',
        tafsir: 'القرآن تدبر وعمل',
        ayah: String(altItem.s || '').replace(/^سورة\s*/, '') + ': ' + (String(altItem.af) === String(altItem.at) ? '\u2066' + altItem.af + '\u2069' : '\u2066' + altItem.af + '-' + altItem.at + '\u2069'),
        ref: altItem.r || '',
        question: altItem.q || '',
        kind: altItem.y || ''
      }
    : pickTadabbur(tJuz, tSeed);
  if (tdItem && tdItem.text) {
    const tadTop = bandTop + 170 + 24;
    const tadW = W - 2 * PAD;
    const tadPad = 26;
    const innerTW = tadW - tadPad * 2;

    const ayahTxt = String(tdItem.ayah_text || '').trim();
    let aLines = [];
    if (ayahTxt) { ctx.font = QF(33); aLines = wrapText(ctx, bidi(ayahTxt), innerTW - 30); }
    ctx.font = AMIRI(30);
    const tlines = wrapText(ctx, bidi(String(tdItem.text)), innerTW);
    const qTxt = String(tdItem.question || '').trim();
    ctx.font = CAIRO(23, 600);
    const qlines = qTxt ? wrapText(ctx, bidi(qTxt), innerTW - 10) : [];

    const srcLine0 = altItem
      ? altSourceLine(altItem)
      : ('المصدر: ' + String(tdItem.tafsir || '').replace(/\s*—\s*/g, ' — ') + (tdItem.ayah ? ' · ' + String(tdItem.ayah) : ''));
    ctx.font = CAIRO(20, 600);
    const srcLines = wrapText(ctx, bidi(srcLine0), innerTW);
    const qH = qlines.length ? (36 + qlines.length * 38 + 14) : 0;
    const tadH = tadCardHeight(aLines.length, tlines.length, qlines.length, srcLines.length);
    ctx.save();
    ctx.shadowColor = 'rgba(18,58,120,.10)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#ffffff'; roundRect(ctx, PAD, tadTop, tadW, tadH, 22); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(47,127,209,.35)'; ctx.lineWidth = 2;
    roundRect(ctx, PAD, tadTop, tadW, tadH, 22); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#2f7fd1'; ctx.fillRect(W - PAD - 8, tadTop + 12, 8, tadH - 24);
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.font = CAIRO(20, 600); ctx.fillStyle = '#2f7fd1';
    ctx.fillText(bidi('فائدة تدبرية من الجزء الذي قرأته'), W - PAD - tadPad, tadTop + 16);

    let ty = tadTop + 54;
    if (ayahTxt) {
      ctx.font = QF(33); ctx.fillStyle = '#12233d';
      aLines.forEach((l, i) => ctx.fillText(l, W - PAD - tadPad, ty + i * 50));
      ty += aLines.length * 50 + 10;
      ctx.font = CAIRO(21, 600); ctx.fillStyle = '#3f5262';
      ctx.fillText(bidi(String(tdItem.ayah || '')), W - PAD - tadPad, ty);
      ty += 30;
    }
    ctx.font = AMIRI(30); ctx.fillStyle = '#12233d';
    tlines.forEach((l, i) => ctx.fillText(l, W - PAD - tadPad, ty + i * 46));
    ty += tlines.length * 46 + 8;
    if (qlines.length) {
      ctx.font = CAIRO(22, 600); ctx.fillStyle = '#8a6d12';
      ctx.fillText(bidi('سؤال تدبري:'), W - PAD - tadPad, ty + 4);
      ctx.font = CAIRO(23, 400); ctx.fillStyle = '#3a2a08';
      qlines.forEach((l, i) => ctx.fillText(l, W - PAD - tadPad, ty + 36 + i * 38));
      ty += qH;
    }
    ty += 14;

    ctx.font = CAIRO(20, 600); ctx.fillStyle = '#3f5262';
    srcLines.forEach((l, i) => ctx.fillText(l, W - PAD - tadPad, ty + i * 30));
    tadEndY = tadTop + tadH;
  }

  /* ---------- اسم المنصة ثم الرمز في آخر البطاقة ---------- */
  const brandY = H - 330;
  ctx.save();
  ctx.strokeStyle = 'rgba(201,162,92,.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2 - 120, brandY - 44); ctx.lineTo(W / 2 + 120, brandY - 44); ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = KUFI(30); ctx.fillStyle = BLUE;
  ctx.font = KUFI(26); ctx.fillText('ختمتي الشهرية والسنوية', W / 2, brandY);

  const qrS = 150, qrX = W / 2 - qrS / 2, qrY = H - 54 - qrS;
  const qrImg = (await loadImage(QR_DATA)) || (data.qr ? await loadImage(data.qr) : null);
  if (qrImg) {
    ctx.save();
    ctx.fillStyle = '#fff'; roundRect(ctx, qrX, qrY, qrS, qrS, 14); ctx.fill();
    roundRect(ctx, qrX, qrY, qrS, qrS, 14); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(qrX, qrY, qrS, qrS);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, qrX + 12, qrY + 12, qrS - 24, qrS - 24);
    ctx.restore();
  }
  ctx.font = CAIRO(20, 400); ctx.fillStyle = MUTED;
  ctx.fillText(bidi('امسح الرمز لمتابعة صفحاتنا'), W / 2, qrY - 34);

  window.__dbg = { s, ayTop, ayH, maxH, h: lay.h, lines: lay.out.map(x => x.length),
    lf: (data.ayahFrom || '').length, lt: (data.ayahTo || '').length,
    amiri: document.fonts.check("400 30px Amiri"), kufi: document.fonts.check('800 58px Cairo'),
    day: data.dayNumber, of: data.ofDays, pf: data.pageFrom, pt: data.pageTo, prog: data.progress };

  /* لو الرسم الفعلي طلع أطول من المتوقع، نعيد الرسم بارتفاع مضبوط بدل ما يحصل تداخل */
  if (!opts.retried && tadEndY && tadEndY > H - 470) {
    return renderCardBlob(data, { ...opts, altItem: altPre, minH: tadEndY + 470, retried: true });
  }
  return new Promise((resolve) => cv.toBlob(resolve, 'image/png', 0.96));
}

function cardDataFrom(r) {
  const k = r.khatma || {};
  const day = r.achievementDay || {};
  return {
    name: S.me?.name || '',
    gender: S.me?.gender || '',
    avatar: S.me?.avatar_url || '',
    handle: S.me?.telegram_username || '',
    logo: '/logo.png?v=3', qr: '/qr.png',
    ofDays: monthLen(k),
    monthName: k.month_name || '',
    dayNumber: day.day_number || r.achievement?.day_number || 0,
    pageFrom: day.page_from || 0,
    pageTo: day.page_to || 0,
    pages: r.achievement?.pages || 0,
    hijriLabel: day.hijri_date ? hijriLabelClient(day.hijri_date) : '',
    gregLabel: day.greg_date ? gregLabelClient(day.greg_date) : '',
    progress: r.stats?.progress ?? 0,
    encouragement: r.encouragement || '',
    certificate: !!r.finished,
    ayahFrom: day.ayah_from_text || '',
    ayahFromRef: day.ayah_from_surah ? `${day.ayah_from_surah}: ${ar(day.ayah_from_num)}` : '',
    ayahTo: day.ayah_to_text || '',
    ayahToRef: day.ayah_to_surah ? `${day.ayah_to_surah}: ${ar(day.ayah_to_num)}` : ''
  };
}

const HIJRI_AR = ['محرّم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const GREG_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function hijriDayMonth(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return `${ar(d)} ${HIJRI_AR[m - 1] || ''}`.trim();
}
function hijriLabelClient(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${ar(d)} ${HIJRI_AR[m - 1]} ${ar(y)}هـ`;
}
function gregShort(iso) {
  const dt = new Date(iso + 'T00:00:00Z');
  return `${ar(dt.getUTCDate())} ${GREG_AR[dt.getUTCMonth()]}`;
}
function gregLabelClient(iso) {
  const dt = new Date(iso + 'T00:00:00Z');
  return `${ar(dt.getUTCDate())} ${GREG_AR[dt.getUTCMonth()]} ${ar(dt.getUTCFullYear())}م`;
}

const TG_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true" style="vertical-align:-3px;margin-inline-end:6px"><path d="M21.9 4.3 18.7 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.7 8.5-7.7c.4-.3-.1-.5-.6-.2L7.1 12.6 2.6 11.2c-1-.3-1-1 .2-1.4l17.8-6.9c.8-.3 1.5.2 1.3 1.4Z"/></svg>';

async function showCard(blob, r) {
  const url = URL.createObjectURL(blob);
  const finished = !!r.finished;
  const ajr = r.ajr || null;
  const m = modal(`
    <button class="sheet-x" id="close" type="button" aria-label="إغلاق">×</button>
    <div class="modal-body">
    <div class="center" style="margin-bottom:10px">
      <h2 style="margin:0">${finished ? 'أتممتَ ختمة القرآن الكريم 🎉' : 'ما شاء الله، تم تسجيل ورد اليوم'}</h2>
      <p class="muted" style="margin:4px 0 12px">${finished ? 'اللهم اجعلها ختمة مقبولة' : 'بطاقتك جاهزة للحفظ والمشاركة'}</p>
    </div>
    <img class="cardimg" src="${url}" alt="بطاقة الإنجاز">
    ${ajr ? `<p class="ajrline">بإذن الله لك أجر تقريبي <strong>${ajr.reward}</strong> حسنة حتى هذه الصفحة — <a href="#/ajr">الأجور بإذن الله</a></p>` : ''}
    </div>
    <div class="modal-actions">
      <button class="btn btn-gold" id="share">مشاركة الإنجاز</button>
    </div>`, { sheet: true });
  m.el.querySelector('#close').onclick = () => { m.close(); URL.revokeObjectURL(url); };
  m.el.querySelector('#share').onclick = async () => {
    const file = new File([blob], 'khatma-card.png', { type: 'image/png' });
    const text = (r && r.shareText) ? r.shareText : `أتممتُ ورد اليوم في ختمتي الشهرية 🌿`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); } catch { /* cancelled */ }
    } else if (navigator.share) {
      try { await navigator.share({ text, url: location.origin }); } catch { /* cancelled */ }
    } else {
      toast('المشاركة غير مدعومة في هذا المتصفح. حمّل البطاقة وشاركها.');
    }
  };
}

async function showCardFor(a) {
  LATIN = true;
  const k = { month_name: a.month_name || '', hijri_year: a.hijri_year };
  const data = {
    name: S.me?.name || '', gender: S.me?.gender || '', avatar: S.me?.avatar_url || '',
    handle: S.me?.telegram_username || '', logo: '/logo.png?v=3', qr: '/qr.png', ofDays: monthLen(),
    monthName: a.month_name || '', dayNumber: a.day_number,
    pageFrom: a.page_from || 0, pageTo: a.page_to || 0, pages: a.pages,
    hijriLabel: a.hijri_date ? hijriLabelClient(a.hijri_date) : '',
    gregLabel: a.greg_date ? gregLabelClient(a.greg_date) : '',
    progress: 100,
    readPercent: Math.round(((a.page_to || 604) / 604) * 1000) / 10,
    juzDone: juzDoneUpTo(a.page_to || 604),
    juzTotal: 30,
    texts: {
      juzText: `أتمّ ${ar(juzDoneUpTo(a.page_to || 604))} من ${ar(30)} جزءًا من الختمة ${khatmaOrdinal(a) || (a.month_name || '')}`.trim(),
      readText: `${arf(Math.round(((a.page_to || 604) / 604) * 1000) / 10)}٪`
    },
    encouragement: 'تقبّل الله منك، وجعله في ميزان حسناتك.',
    certificate: a.kind === 'khatma', ajr: null,
    ayahFrom: a.ayah_from_text || '', ayahFromRef: a.ayah_from_surah ? `${a.ayah_from_surah}: ${ar(a.ayah_from_num)}` : '',
    ayahTo: a.ayah_to_text || '', ayahToRef: a.ayah_to_surah ? `${a.ayah_to_surah}: ${ar(a.ayah_to_num)}` : ''
  };
  if (a.kind === 'khatma') {
    const mnum = Number(a.hijri_month) || (HIJRI_AR.indexOf(a.month_name) + 1);
    const ord = HIJRI_ORD_F[mnum - 1] || '';
    data.certFooter = ord ? `الختمة ${ord} لعام ${ar(a.hijri_year)}هـ` : '';
  }
  data.ajr = await ajrForPage(a.page_to || 604, 1);
  data.juz = juzBand({ page_from: a.page_from || 1, page_to: a.page_to || 604 });
  const blob = await renderCardBlob(data);
  await showCard(blob, { finished: a.kind === 'khatma', ajr: data.ajr });
  LATIN = false;
}

/* ------------------------------ تسجيل / إلغاء ------------------------------ */
function findDay(dayId) {
  const ds = (S.data && S.data.days) || [];
  return ds.find(x => x.id === dayId) || null;
}

/* تحديث الواجهة فورًا قبل رد السيرفر */
function paintDay(dayId, status) {
  const d = findDay(dayId);
  if (d) d.status = status;
  const el = document.querySelector('.day[data-day="' + dayId + '"]');
  if (!el) return;
  el.classList.remove('done', 'missed', 'skipped', 'pending');
  el.classList.add(status);
  const btn = el.querySelector('.check');
  if (btn) {
    btn.classList.remove('busy');
    if (status === 'done') {
      btn.dataset.undo = dayId; delete btn.dataset.done; btn.title = 'تراجع';
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#1f7a3d" stroke-width="2.6" style="opacity:1;transform:none"><path d="M20 6L9 17l-5-5"/></svg>';
    } else {
      btn.dataset.done = dayId; delete btn.dataset.undo; btn.title = 'تسجيل القراءة';
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>';
    }
  }
  const pills = el.querySelectorAll('.dline .pill');
  const last = pills[pills.length - 1];
  if (last) {
    const map = { done: ['pill-ok', 'مكتمل'], skipped: ['pill-idle', 'لم أتممه'], missed: ['pill-warn', 'يوم فائت'], pending: ['pill-idle', 'لم يبدأ'] };
    const v = map[status] || map.pending;
    last.className = 'pill ' + v[0]; last.textContent = v[1];
  }
}

function paintToday(status) {
  const box = document.querySelector('.todaybox');
  const t = (S.data && S.data.stats && S.data.stats.today) || null;
  if (!box || !t) return;
  if (status === 'done') {
    box.className = 'todaybox ok';
    box.innerHTML = '<span class="tq">هل أتممت ورد اليوم؟</span><strong class="ta">نعم، تم بفضل الله ✓</strong><button class="btn btn-ghost btn-sm" data-undo="' + t.id + '">تراجع</button>';
  } else if (status === 'skipped') {
    box.className = 'todaybox skip';
    box.innerHTML = '<span class="tq">هل أتممت ورد اليوم؟</span><strong class="ta">مسجّل: لم أتممها</strong><button class="btn btn-ghost btn-sm" data-unskip="' + t.id + '">إعادة اليوم</button>';
  } else {
    box.className = 'todaybox';
    box.innerHTML = '<span class="tq">هل أتممت ورد اليوم؟</span><div class="row" style="gap:8px;margin-top:9px"><button class="btn btn-gold" data-done="' + t.id + '">نعم، أتممت ✓</button><button class="btn btn-ghost" data-skip="' + t.id + '">لم أتممها</button></div>';
  }
  bindDayActions(document);
}

function paintStats() {
  const st = S.data && S.data.stats; if (!st) return;
  st.remaining = Math.max(0, st.totalDays - st.doneDays);
  st.progress = Math.round((st.doneDays / st.totalDays) * 1000) / 10;
  const vals = document.querySelectorAll('#dashgrid .stat .v');
  if (vals.length >= 4) {
    vals[0].innerHTML = ar(st.doneDays) + ' <small>من ' + ar(st.totalDays) + '</small>';
    vals[1].innerHTML = ar(st.remaining);
    vals[2].innerHTML = ar(st.pagesDone) + ' <small>من 604</small>';
  }
  const bar = document.querySelector('#dashgrid .progress > i');
  if (bar) bar.style.width = st.progress + '%';
  const ring = document.querySelector('#dashgrid .ring');
  if (ring) { ring.style.setProperty('--p', st.progress); const sp = ring.querySelector('span'); if (sp) sp.textContent = arf(st.progress) + '٪'; }
}

function bumpStats(dDone, dPages) {
  const st = S.data && S.data.stats; if (!st) return;
  st.doneDays = Math.max(0, st.doneDays + dDone);
  st.pagesDone = Math.max(0, st.pagesDone + dPages);
  paintStats();
}

const JUZ_START = [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582];
/* حروف كل جزء محسوبة من نص القرآن العثماني (بدون تشكيل ولا علامات وقف) */
const JUZ_LETTERS = [10285,10455,10347,10276,10572,10288,11050,10449,10366,9978,10569,10583,10327,10171,10912,10746,9805,10847,10728,10187,10410,10604,10673,10068,10691,10782,10591,10886,10954,9869];
const JUZ_GEN = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر','الثالث عشر','الرابع عشر','الخامس عشر','السادس عشر','السابع عشر','الثامن عشر','التاسع عشر','العشرين','الحادي والعشرين','الثاني والعشرين','الثالث والعشرين','الرابع والعشرين','الخامس والعشرين','السادس والعشرين','السابع والعشرين','الثامن والعشرين','التاسع والعشرين','الثلاثين'];
function juzOfPage(p) {
  let j = 1;
  for (let i = 0; i < JUZ_START.length; i++) if (p >= JUZ_START[i]) j = i + 1;
  return j;
}

const JUZ_NAME = ['الجزء الأول', 'الجزء الثاني', 'الجزء الثالث', 'الجزء الرابع', 'الجزء الخامس', 'الجزء السادس', 'الجزء السابع', 'الجزء الثامن', 'الجزء التاسع', 'الجزء العاشر',
  'الجزء الحادي عشر', 'الجزء الثاني عشر', 'الجزء الثالث عشر', 'الجزء الرابع عشر', 'الجزء الخامس عشر', 'الجزء السادس عشر', 'الجزء السابع عشر', 'الجزء الثامن عشر', 'الجزء التاسع عشر', 'الجزء العشرون',
  'الجزء الحادي والعشرون', 'الجزء الثاني والعشرون', 'الجزء الثالث والعشرون', 'الجزء الرابع والعشرون', 'الجزء الخامس والعشرون', 'الجزء السادس والعشرون', 'الجزء السابع والعشرون', 'الجزء الثامن والعشرون', 'الجزء التاسع والعشرون', 'الجزء الثلاثون'];
const AJR = { totalLetters: 325386, mult: 10 };
// قاعدة العدد والمعدود في العربية، مكتوبة كشروط وليست نصوصًا ثابتة:
// 1 مفرد بصفة «واحد/واحدة»، 2 مثنى، من 3 إلى 10 جمع، من 11 فأكثر مفرد.
const COUNT_FORMS = {
  page:   { one: 'صفحة واحدة', two: 'صفحتان', few: 'صفحات', many: 'صفحة' },
  day:    { one: 'يوم واحد',   two: 'يومان',  few: 'أيام',  many: 'يومًا' },
  juz:    { one: 'جزء واحد',   two: 'جزءان',  few: 'أجزاء', many: 'جزءًا' },
  khatma: { one: 'ختمة واحدة', two: 'ختمتان', few: 'ختمات', many: 'ختمة' },
  letter: { one: 'حرف واحد',   two: 'حرفان',  few: 'حروف',  many: 'حرفًا' },
  hasana: { one: 'حسنة واحدة', two: 'حسنتان', few: 'حسنات', many: 'حسنة' },
  surah:  { one: 'سورة واحدة', two: 'سورتان', few: 'سور',   many: 'سورة' },
  time:   { one: 'مرة واحدة',  two: 'مرتان',  few: 'مرات',  many: 'مرة' },
  friday: { one: 'جمعة واحدة', two: 'جمعتان', few: 'جُمَع',  many: 'جمعة' },
  card:   { one: 'بطاقة واحدة',two: 'بطاقتان',few: 'بطاقات',many: 'بطاقة' },
  cert:   { one: 'شهادة واحدة',two: 'شهادتان',few: 'شهادات',many: 'شهادة' }
};
function countWord(n, kind, fmt) {
  const d = Math.abs(Math.round(Number(n) || 0));
  const f = COUNT_FORMS[kind];
  const num = fmt ? fmt(d) : String(d);
  if (d === 1) return f.one;
  if (d === 2) return f.two;
  if (d >= 3 && d <= 10) return `${num} ${f.few}`;
  return `${num} ${f.many}`;
}
function fmtInt(n) {
  /* أرقام لاتينية بفواصل إنجليزية في كل الموقع */
  return Number(Math.round(Number(n) || 0)).toLocaleString('en-US');
}
function ajrPagesSum(pages, from, to) {
  if (!pages || !pages.length) return 0;
  let s = 0;
  const a = Math.max(1, from || 1), b = Math.min(604, to || 0);
  for (let p = a; p <= b; p++) s += pages[p - 1] || 0;
  return s;
}
/* الأجر محسوب من حروف الصفحات الفعلية (نفس منهج جدول الأجزاء) */
async function ajrForPage(pageTo, startPage) {
  const d = await loadAjr();
  const pages = d && d.pages;
  if (!pages) {
    const letters = Math.round(AJR.totalLetters * (Math.min(604, Math.max(0, pageTo)) / 604));
    return { letters: letters, reward: fmtInt(letters * AJR.mult) };
  }
  const letters = ajrPagesSum(pages, startPage || 1, pageTo);
  return { letters: letters, reward: fmtInt(letters * AJR.mult) };
}

function juzOrdinal(n) {
  return (JUZ_NAME[n - 1] || ('الجزء ' + ar(n))).replace('الجزء ', '');
}
function hijriMonthOnly(day) {
  const M = ['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
  const m = Number(String(day.hijri_date || '').split('-')[1]);
  return M[m - 1] || '';
}

function juzPhrase(day) {
  const j1 = juzOfPage(day.page_from), j2 = juzOfPage(day.page_to);
  if (j1 === j2) return 'الجزء ' + juzOrdinal(j1);
  return 'الجزأين ' + juzOrdinal(j1) + ' و' + juzOrdinal(j2);
}

/* حدود الأجزاء: كل يوم في الختمة = جزء واحد بحدوده الحقيقية */
const JUZ_STARTS = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
function juzOfPages(from, to) {
  for (let i = 0; i < JUZ_STARTS.length; i++) {
    const s = JUZ_STARTS[i];
    const e = i + 1 < JUZ_STARTS.length ? JUZ_STARTS[i + 1] - 1 : 604;
    if (s === from && e === to) return i + 1;
  }
  return 0;
}

/* مودال التأكيد: يظهر قبل تسجيل أي يوم، ولا تُسجَّل قراءة بدونه */
async function juzReward(day) {
  const d = await loadAjr();
  const mult = (d && d.multiplier) || AJR.mult;
  const pages = (d && d.pages) || [];
  const jn = juzOfPages(day.page_from, day.page_to);
  const tableJuz = jn && d && d.juz && d.juz[jn - 1];
  const letters = tableJuz && tableJuz.letters
    ? tableJuz.letters
    : (pages.length
      ? ajrPagesSum(pages, day.page_from, day.page_to)
      : Math.round(AJR.totalLetters * ((day.page_to - day.page_from + 1) / 604)));
  return { label: juzPhrase(day), letters, hasanat: letters * mult, mult };
}

function askDayConfirm(day) {
  const juzTxt = juzPhrase(day);
  const fromRef = day.ayah_from_surah ? '«' + esc((day.ayah_from_text || '').slice(0, 48)) + '…» (' + esc(day.ayah_from_surah) + ': ' + ar(day.ayah_from_num) + ')' : '';
  const toRef = day.ayah_to_surah ? '«' + esc((day.ayah_to_text || '').slice(0, 48)) + '…» (' + esc(day.ayah_to_surah) + ': ' + ar(day.ayah_to_num) + ')' : '';
  const ayahLine = (fromRef || toRef) ? `<p class="ayahclip">من ${fromRef || 'أول الورد'} إلى ${toRef || 'آخر الورد'}</p>` : '';
  return new Promise((resolve) => {
    const m = modal(`
      <div class="center" style="margin-bottom:2px"><div style="font-size:1.7rem">📖</div></div>
      <h2 style="margin:0 0 4px;text-align:center">تأكيد قراءة الورد</h2>
      <p class="muted" style="text-align:center;margin:0 0 12px;font-size:.86rem">راجع الأرقام، ثم أكّد القراءة.</p>
      <div class="factbox">
        <div class="fact"><span class="fk">اليوم</span><span class="fv">${ar(day.day_number)}</span></div>
        <div class="fact"><span class="fk">الجزء</span><span class="fv">${juzTxt}</span></div>
        <div class="fact"><span class="fk">الصفحات</span><span class="fv">من ${ar(day.page_from)} إلى ${ar(day.page_to)}</span></div>
      </div>
      ${ayahLine}
      <p class="qbox">هل أنت متأكد أنك قرأت ${juzTxt} من صفحة ${ar(day.page_from)} إلى صفحة ${ar(day.page_to)}؟</p>
      <div class="modal-actions">
        <button class="btn btn-primary" id="yes">نعم متأكد</button>
        <button class="btn btn-ghost" id="no">رجوع</button>
      </div>`, { locked: true });
    m.el.querySelector('#yes').onclick = () => { m.close(); resolve(true); };
    m.el.querySelector('#no').onclick = () => { m.close(); resolve(false); };
  });
}

function monthLen(k) {
  const ds = (S.data && S.data.days) || [];
  let m = 0;
  for (const d of ds) { const n = d.day_number || 0; if (n > m) m = n; }
  if (m) return m;
  if (k && k.days_count > 20) return k.days_count;
  return 30;
}

let __lastCardBlob = null;

/* شريط الجزء في بطاقة الموقع: أساس الحروف بدون تشكيل، والحسنات ×10 */
const JUZ_LINE = 'والله يضاعف لمن يشاء، نسأل الله من فضله';
const JUZ_NOTE = 'لكل حرف عشر حسنات';
function juzDoneUpTo(p) {
  let n = 0;
  for (let j = 1; j <= 30; j++) {
    const to = j < 30 ? JUZ_START[j] - 1 : 604;
    if (p >= to) n++;
  }
  return n;
}
function juzBand(day) {
  const pf = (day && day.page_from) || 1;
  const jn = juzOfPage(pf) || juzOfPages(day.page_from, day.page_to) || 1;
  // أرقام اليوم تأتي من السيرفر محسوبة من جدول حروف الصفحات نفسه،
  // فالبطاقة وصفحة الأجور واللوحة تعرض الرقم ذاته
  const letters = Number(day && day.letters)
    || Number(AJR_DATA && AJR_DATA.juz && AJR_DATA.juz[jn - 1] && AJR_DATA.juz[jn - 1].letters)
    || JUZ_LETTERS[jn - 1] || 0;
  return { label: juzPhrase(day), letters, hasanat: letters * 10, lineText: JUZ_LINE, noteText: JUZ_NOTE };
}

async function cardForDay(day, nums, opts) {
  const k = (S.data && S.data.khatma) || {};
  const n = nums || {};
  const siteCard = !(opts && opts.group);
  LATIN = true;   /* كل أرقام الكارت لاتينية: الموقع والجروب */
  const data = {
    name: (S.me && S.me.name) || '', avatar: (S.me && S.me.avatar_url) || '',
    monthName: k.month_name || n.monthName || '', dayNumber: day.day_number,
    pageFrom: day.page_from, pageTo: day.page_to, pages: day.pages,
    hijriLabel: hijriLabelClient(day.hijri_date), gregLabel: gregLabelClient(day.greg_date),
    ofDays: monthLen(k),
    readPercent: Number(n.readPercent || 0),
    juzDone: Number(n.juzDone || 0),
    juzTotal: Number(n.juzTotal || 30),
    texts: n.texts || (day && day.texts) || null,
    encouragement: (S.data && S.data.encouragement) || 'تقبّل الله منك.',
    certificate: false, ajr: await ajrForPage(day.page_to, k.start_page || 1),
    juz: (() => {
      if (siteCard) { const b = juzBand(day); if (n.juzLabel) b.label = n.juzLabel; return b; }
      return {
        label: n.juzLabel || day.juz_label || juzPhrase(day),
        letters: Number(n.letters || day.letters || 0),
        hasanat: Number(n.hasanat || day.hasanat || 0),
        lineText: 'والله يضاعف لمن يشاء · نسأل الله القبول',
        noteText: 'حساب تقريبي: لكل حرف عشر حسنات'
      };
    })(),
    ayahFrom: day.ayah_from_text || '', ayahFromRef: day.ayah_from_surah ? day.ayah_from_surah + ': ' + ar(day.ayah_from_num) : '',
    ayahTo: day.ayah_to_text || '', ayahToRef: day.ayah_to_surah ? day.ayah_to_surah + ': ' + ar(day.ayah_to_num) : ''
  };
  let blob;
  try { blob = await renderCardBlob(data); } finally { LATIN = false; }
  __lastCardBlob = blob;
  return blob;
}

function dayActionsModal(day) {
  if (!day) return;
  const m = modal(`<div class="center" style="margin-bottom:2px"><div style="font-size:1.6rem">✅</div></div>
    <h3 style="margin:0 0 4px;text-align:center">اليوم ${ar(day.day_number)} مكتمل</h3>
    <p class="muted" style="text-align:center;margin:0 0 14px">صفحة ${ar(day.page_from)} إلى ${ar(day.page_to)}</p>
    <div style="display:grid;gap:8px">
      <button class="btn btn-primary" id="dacard" style="width:100%">عرض البطاقة</button>
      <button class="btn btn-ghost" id="daundo" style="width:100%">تراجع عن التسجيل</button>
    </div>`);
  m.el.querySelector('#dacard').onclick = () => { m.close(); showDayCard(day); };
  m.el.querySelector('#daundo').onclick = () => { m.close(); undoDay(day.id); };
}

async function showDayCard(day) {
  try {
    const st = (S.data && S.data.stats) || {};
    const k = (S.data && S.data.khatma) || {};
    const blob = await cardForDay(day, {
      readPercent: st.readPercent || 0, juzDone: st.juzDone || 0, juzTotal: st.juzTotal || 30,
      monthName: k.month_name || '', juzLabel: day.juz_label, letters: day.letters, hasanat: day.hasanat,
      texts: day.texts || null
    });
    if (blob) showCard(blob, { finished: false, ajr: null });
  } catch (e) { toast('تعذّر عرض البطاقة، حاول مرة أخرى'); }
}

function sessionExpiredModal() {
  const m = modal(`<div class="center" style="margin-bottom:6px"><div style="font-size:1.8rem">🔒</div></div>
    <h2 style="margin:0 0 6px;text-align:center">انتهت جلستك</h2>
    <p class="muted" style="text-align:center;margin:0 0 14px">سجّل الدخول من جديد لتكمل. كل ما حفظته على الخادم لم يتأثر.</p>
    <div class="modal-actions"><button class="btn btn-primary" id="relog">تسجيل الدخول</button></div>`, { locked: true });
  m.el.querySelector('#relog').onclick = () => { m.close(); S.me = null; S.data = null; go('/login'); route(); };
}

/* ---------- طابور بطاقات الأيام التي سُجّلت بدون إنترنت ---------- */
const PENDING_CARDS_KEY = 'khatma_pending_cards';
function pendingCards() { try { const a = JSON.parse(localStorage.getItem(PENDING_CARDS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function addPendingCard(dayId) { const a = pendingCards(); if (a.indexOf(dayId) < 0) a.push(dayId); try { localStorage.setItem(PENDING_CARDS_KEY, JSON.stringify(a)); } catch (e) { /* ignore */ } }
function clearPendingCard(dayId) { const a = pendingCards().filter((x) => x !== dayId); try { localStorage.setItem(PENDING_CARDS_KEY, JSON.stringify(a)); } catch (e) { /* ignore */ } }

async function flushPendingCards() {
  const ids = pendingCards();
  if (!ids.length || !navigator.onLine) return 0;
  let sent = 0;
  for (const dayId of ids.slice()) {
    try {
      let achId = null;
      try { const r = await api('/days/' + dayId + '/achievement'); achId = r && r.id; }
      catch (e) { if (e && e.status === 404) { clearPendingCard(dayId); } continue; }
      if (!achId) continue;
      if (!S.data) S.data = await api('/khatma?tz=' + encodeURIComponent(tzGuess()));
      const day = findDay(dayId);
      if (!day) { clearPendingCard(dayId); continue; }
      const blob = await cardForDay(day, null).catch(() => null);
      if (!blob) continue;
      const groupBlob = await cardForDay(day, null, { group: true }).catch(() => null);
      const res = await fetch(apiUrl('/achievements/' + achId + '/card'), {
        method: 'POST', headers: { 'content-type': 'image/png' }, body: groupBlob || blob, credentials: apiCreds
      });
      if (res.ok || res.status === 404) { clearPendingCard(dayId); sent++; }
    } catch (e) { /* نحاول المرة القادمة */ }
  }
  return sent;
}

async function completeDay(dayId, btn) {
  const day = findDay(dayId);
  if (!day || day.status === 'done' || isFutureDay(day)) return;
  const go = await askDayConfirm(day);
  if (!go) return;
  const prevStatus = day.status;
  paintDay(dayId, 'done');
  paintToday('done');
  bumpStats(1, day.pages);
  confetti();

  try {
    const r = await api('/days/' + dayId + '/complete?localDate=' + localDateStr(), { method: 'POST', body: {} });
    S.data = r;
    toast('تم تسجيل ورد اليوم، تقبل الله', 'gold');
    route();
    const blob = await cardForDay(day, r.numbers || null).catch(e => { console.warn('card render failed', e); return null; });
    if (blob) showCard(blob, { finished: false, ajr: null, shareText: r.shareText });
    if (r.achievement) {
      const notify = () => api('/achievements/' + r.achievement.id + '/notify', { method: 'POST', body: {} }).catch(() => {});
      const groupBlob = blob ? await cardForDay(day, r.numbers || null, { group: true }).catch(() => null) : null;
      if (blob) {
        fetch(apiUrl('/achievements/' + r.achievement.id + '/card'), {
          method: 'POST', headers: { 'content-type': 'image/png' }, body: groupBlob || blob, credentials: apiCreds
        }).catch((e) => { console.warn('card upload failed', e); notify(); });
      } else {
        notify();
      }
    }
  } catch (e) {
    document.querySelectorAll('.modal-bg').forEach(el => el.remove());
    if (e && e.offline) {
      addPendingCard(dayId);
      toast('حُفظ على جهازك، وستُرسل البطاقة للجروب عند عودة الاتصال', 'gold');
      return;
    }
    if (e && e.status === 401) {
      paintDay(dayId, prevStatus);
      bumpStats(-1, day.pages);
      sessionExpiredModal();
      return;
    }
    // قبل مسح العلامة: نتحقق من الخادم. لو الحفظ نجح فعلًا (شبكة/مهلة) لا نُلغي ما حُفظ
    try {
      const fresh = await api('/khatma?tz=' + encodeURIComponent(tzGuess()));
      S.data = fresh;
      const again = findDay(dayId);
      if (again && again.status === 'done') { toast('تم تسجيل ورد اليوم، تقبل الله', 'gold'); route(); return; }
    } catch (e2) { /* الخادم غير متاح أيضًا */ }
    paintDay(dayId, prevStatus);
    bumpStats(-1, day.pages);
    toast('لم يتم التسجيل: ' + e.message);
  }
}

async function undoDay(dayId) {
  const ok = await confirmDialog('إلغاء تسجيل اليوم', 'هل تريد إلغاء تسجيل هذا اليوم؟ سيُحذف الإنجاز المسجل، ويمكنك تسجيله مرة أخرى.', 'نعم، ألغِ');
  if (!ok) return;
  const day = findDay(dayId);
  paintDay(dayId, 'pending');
  paintToday('pending');
  bumpStats(-1, -(day ? day.pages : 0));
  try {
    const r = await api('/days/' + dayId + '/undo', { method: 'POST', body: {} });
    S.data = r;
    toast('تم إلغاء تسجيل اليوم');
    route();
  } catch (e) {
    paintDay(dayId, 'done');
    bumpStats(1, day ? day.pages : 0);
    toast(e.message);
  }
}

async function skipDay(dayId) {
  const day = findDay(dayId);
  const prev = day ? day.status : 'pending';
  paintDay(dayId, 'skipped');
  paintToday('skipped');
  try {
    const r = await api('/days/' + dayId + '/skip?localDate=' + localDateStr(), { method: 'POST', body: {} });
    S.data = r;
    toast('سُجِّل أنك لم تتمّ ورد اليوم');
    route();
  } catch (e) { paintDay(dayId, prev); toast(e.message); }
}

async function unskipDay(dayId) {
  paintDay(dayId, 'pending');
  paintToday('pending');
  try {
    const r = await api('/days/' + dayId + '/unskip?localDate=' + localDateStr(), { method: 'POST', body: {} });
    S.data = r; toast('أُعيد اليوم إلى غير المسجّل');
    route();
  } catch (e) { paintDay(dayId, 'skipped'); toast(e.message); }
}

/* -------------------------------- settings -------------------------------- */
function urlB64ToUint8(b64) {
  const pad = '='.repeat((4 - b64.length % 4) % 4);
  const s = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(s);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}


/* تنبيه الورد داخل التطبيق: لو التطبيق مفتوح وجاء وقت التذكير والورد لم يُسجَّل، نشغّل الصوت مرة واحدة في اليوم */
(function wirdChime() {
  const KEY = 'khatma_chime_date';
  setInterval(() => {
    try {
      if (!S.me || document.hidden) return;
      const r = S.reminders || {};
      if (!r.enabled || !r.time_local) return;
      const now = new Date();
      const parts = String(r.time_local).split(':').map(Number);
      const target = (parts[0] || 0) * 60 + (parts[1] || 0);
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (nowMin < target || nowMin > target + 5) return;
      if (localStorage.getItem(KEY) === localDateStr()) return;
      localStorage.setItem(KEY, localDateStr());
      playNotifySound();
      toast('لا تنس قراءة وردك اليومي من القرآن');
    } catch (e) { /* ignore */ }
  }, 30000);
})();

/* ------------------------------ الإشعارات ------------------------------ */
async function enablePushNow() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('المتصفح لا يدعم الإشعارات');
  const reg = await navigator.serviceWorker.register('/sw.js');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('لم يُسمح بالإشعارات');
  const { key } = await api('/push/key');
  if (!key) throw new Error('الإشعارات غير مهيأة على الخادم');
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(key) });
  await api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
  localStorage.setItem('pushOn', '1');
  return true;
}

function lastPushText() {
  const t = Number(localStorage.getItem('lastPush') || 0);
  if (!t) return 'لم يصل أي إشعار إلى هذا الجهاز بعد.';
  const d = new Date(t);
  const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
  return `آخر إشعار وصل: ${ar(hh)}:${ar(mm)}`;
}

async function maybeAskPush() {
  try {
    if (!S.me) return;
    if (!('Notification' in window) || !('PushManager' in window)) return;
    if (Notification.permission !== 'default') return;
    const askedAt = Number(localStorage.getItem('pushAskedAt') || 0);
    if (localStorage.getItem('pushAsked') === '1' && askedAt && Date.now() - askedAt < 7 * 86400000) return;
    // نسأل في لوحة المستخدم فقط، وبعد ما الصفحة تستقر — مش على الصفحة الرئيسية
    const askPath = (location.hash.replace(/^#/, '').split('?')[0]) || '/';
    if (askPath !== '/app') return;
    const markAsked = () => { localStorage.setItem('pushAsked', '1'); localStorage.setItem('pushAskedAt', String(Date.now())); };
    const m = modal(`
      <div class="center" style="padding:6px 4px 2px">
        <div style="font-size:2.2rem;line-height:1">🔔</div>
        <h2 style="margin:10px 0 6px">فعّل الإشعارات</h2>
        <p class="muted" style="margin:0 0 16px">سنرسل لك تذكيرًا بورّدك اليومي في الوقت الذي تختاره، ويصلك حتى لو كان الموقع مغلقًا.</p>
        <button class="btn btn-primary" id="pOn" style="width:100%">فعّل الإشعارات</button>
        <button class="btn btn-ghost" id="pLater" style="width:100%;margin-top:8px">ليس الآن</button>
      </div>`, { onClose: markAsked });
    m.el.querySelector('#pLater').onclick = () => m.close();
    m.el.querySelector('#pOn').onclick = async () => {
      const btn = m.el.querySelector('#pOn');
      btn.disabled = true; btn.textContent = 'جارٍ التفعيل…';
      try {
        await enablePushNow();
        await api('/push/test', { method: 'POST', body: {} });
        localStorage.setItem('pushAsked', '1');
        localStorage.setItem('pushAskedAt', String(Date.now()));
        m.close();
        toast('تم التفعيل — سيصلك إشعار تجريبي الآن');
      } catch (err) {
        btn.disabled = false; btn.textContent = 'فعّل الإشعارات';
        toast(err.message);
      }
    };
  } catch { /* ignore */ }
}

/* ------------------------------ الأجور بإذن الله ------------------------------ */
let AJR_DATA = null;
async function loadAjr() {
  if (AJR_DATA) return AJR_DATA;
  try { const r = await fetch('/ajr.json'); AJR_DATA = await r.json(); } catch (e) { AJR_DATA = null; }
  return AJR_DATA;
}

VIEWS['/ajr'] = async (view) => {
  await loadMe();
  if (!S.data) { try { S.data = await api('/khatma?tz=' + encodeURIComponent(tzGuess())); } catch (e) {} }
  const ajr = await loadAjr();
  const done = (S.data && S.data.stats && S.data.stats.doneDays) || 0;
  const pagesDone = (S.data && S.data.stats && S.data.stats.pagesDone) || 0;
  const total = ajr ? ajr.total : AJR.totalLetters;
  const ajrPages = (ajr && ajr.pages) || [];
  let readLetters = 0;
  ((S.data && S.data.days) || []).forEach(d => { if (d.status === 'done') readLetters += ajrPagesSum(ajrPages, d.page_from, d.page_to); });
  const mine = readLetters * AJR.mult;
  const juzCards = (ajr ? ajr.juz : []).map(j => `
    <div class="juzcard">
      <div class="jn">${JUZ_NAME[j.juz - 1] || ('الجزء ' + ar(j.juz))}</div>
      <div class="jr">${fmtInt(j.letters * AJR.mult)} <span class="u">حسنة</span></div>
      <div class="jl">${countWord(j.letters, 'letter', fmtInt)}</div>
    </div>`).join('');
  view.innerHTML = `
    <h1>الأجور بإذن الله</h1>
    ${done === 0 ? `<div class="empty" style="margin-bottom:16px"><div class="empty-ic">✦</div><h3>هذا القسم يكون أجمل بعد أول يوم</h3><p>سجّل ورد اليوم، وشاهد أجرك محسوبًا حرفًا بحرف.</p><a class="btn btn-primary btn-sm" href="#/app">اذهب إلى لوحتي</a></div>` : ''}
    <div class="card card-hero" style="margin-bottom:16px">
      <span class="chip">عدد تقريبي</span>
      <h2 style="margin:12px 0 4px;font-size:1.45rem">إجمالي القرآن الكريم: ${fmtInt(total * AJR.mult)} حسنة</h2>
      <p style="margin:0 0 6px">الحرف بحسنة، والحسنة بعشر أمثالها → ≈ <strong>${fmtInt(total * AJR.mult)}</strong> حسنة لمن أتمّ الختمة.</p>
      <p style="margin:0 0 6px;font-size:.82rem;opacity:.85">حساب تقريبي: ${fmtInt(total)} حرفًا × 10 — والأجر والقبول عند الله، والله يضاعف لمن يشاء.</p>
      <p style="margin:0;font-size:.9rem;opacity:.92">${pagesDone ? 'ما قرأته حتى الآن (' + countWord(pagesDone, 'page', ar) + ' = ' + countWord(readLetters, 'letter', fmtInt) + ') ≈ <strong>' + fmtInt(mine) + '</strong> حسنة بإذن الله.' : 'لم تُسجّل صفحات بعد — يبدأ الحساب مع أول يوم.'}</p>
    </div>
    <div class="grid g2" style="margin-bottom:18px">
      <div class="card">
        <h3>الدليل</h3>
        <p class="hadith">عن عبد الله بن مسعود رضي الله عنه قال: قال رسول الله ﷺ: «مَنْ قَرَأَ حَرْفًا مِنْ كِتَابِ اللَّهِ فَلَهُ بِهِ حَسَنَةٌ، وَالْحَسَنَةُ بِعَشْرِ أَمْثَالِهَا، لَا أَقُولُ الم حَرْفٌ، وَلَكِنْ أَلِفٌ حَرْفٌ وَلَامٌ حَرْفٌ وَمِيمٌ حَرْفٌ».</p>
        <p class="muted" style="font-size:.85rem;margin:0">رواه الترمذي في كتاب فضائل القرآن، وقال أبو عيسى الترمذي: «هذا حديث حسن صحيح غريب من هذا الوجه».</p>
      </div>
      <div class="card">
        <h3>كيف حسبنا الرقم؟</h3>
        <ul class="rules">
          <li>القاعدة: حصر حروف المصحف العثماني كامل (6236 آية في 114 سورة) بعد تجريد التشكيل وعلامات الوقف والتطويل، والبسملة غير المرقّمة في أول السور مستبعدة من العدّ.</li>
          <li>العدّ متطابق مع إحصاء مستقل: مجموع الأجزاء 30 جزءًا = ${fmtInt(total)} حرفًا.</li>
          <li>إذا حسبنا البسملة في أول كل سورة، زاد الرقم إلى نحو 327,793 حرفًا — والفرق في المنهج لا في النص.</li>
          <li>الأرقام حسابية تقريبية، وليست ضمانًا لعدد حسنات شخص بعينه؛ الثواب والقبول عند الله وحده، والله يضاعف لمن يشاء.</li>
        </ul>
      </div>
    </div>
    <h2 style="margin:6px 0 12px">أجر الختمة الكاملة</h2>
    <div class="card kcalc" id="kcalc">
      <div class="kc-lbl">عدد الختمات</div>
      <div class="kc-seg" role="group" aria-label="عدد الختمات">${[1,2,3,4].map(n => `<button type="button" class="kc-b${n === 1 ? ' on' : ''}" data-k="${n}">${n}</button>`).join('')}</div>
      <div class="kc-res">
        <div class="kc-cell"><span class="kc-t">إجمالي الحسنات</span><strong id="kc-h"></strong></div>
        <div class="kc-cell"><span class="kc-t">إجمالي الحروف</span><strong id="kc-l"></strong></div>
      </div>
    </div>
    <h2 style="margin:6px 0 12px">أجر كل جزء</h2>
    <div class="juzgrid ajr-juz">${juzCards}</div>
    <p class="muted" style="font-size:.82rem;margin-top:14px">الحساب: حروف الجزء × 10. الأرقام تقريبية والأجر على الله.</p>`;

  const kSum = (ajr ? ajr.juz : []).reduce((t, j) => t + j.letters, 0) || total;
  const kPaint = (n) => {
    $('#kc-h').textContent = fmtInt(kSum * n * AJR.mult);
    $('#kc-l').textContent = fmtInt(kSum * n);
    $$('#kcalc .kc-b').forEach(b => b.classList.toggle('on', Number(b.dataset.k) === n));
  };
  $$('#kcalc .kc-b').forEach(b => { b.onclick = () => kPaint(Number(b.dataset.k)); });
  kPaint(1);
};


/* حالة الإشعارات على هذا الجهاز: التذكير المحفوظ على السيرفر مش معناه إن الجهاز مشترك فعلًا */
async function pushSubscribedHere() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return false;
    if (Notification.permission !== 'granted') return false;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return !!sub;
  } catch (e) { return false; }
}

VIEWS['/settings'] = async (view) => {
  await loadMe();
  const rem = S.reminders || { time_local: defaultRemTime(), enabled: 0, tz: tzGuess() };
  view.innerHTML = `
    <h1>الإعدادات</h1>
    <div class="card" style="max-width:560px;margin-bottom:16px">
      <h3 style="margin:0 0 4px">شارك الموقع</h3>
      <p class="hint" style="margin:0 0 12px">أرسل رسالة «ختمتين» إلى أصدقائك على واتساب أو تليجرام من زر المشاركة.</p>
      <button class="btn btn-ghost" id="shareSite" type="button" style="width:100%"><span aria-hidden="true">↗</span> شارك الموقع</button>
    </div>
    <div class="card" style="max-width:560px">
      <div class="field"><label>الاسم الثلاثي أو الكنية (بالعربي أو الإنجليزية)</label><input class="input" id="sname" placeholder="مثال: أحمد محمد علي أو أبو محمد" value="${esc(S.me.name || '')}"></div>
      <div class="field"><label>اسم المستخدم</label><input class="input" id="stg" dir="ltr" value="${esc(S.me.telegram_username || '')}" placeholder="username"></div>
      <p class="hint" style="margin:0 0 10px">يمكنك تعديل الاسم واسم المستخدم في أي وقت وبأي عدد من المرات. الاسم الجديد يظهر على البطاقات القادمة.</p>
      <button class="btn btn-primary" id="ssave" style="width:100%">حفظ</button>
      <p class="hint" id="sState" style="display:none;margin-top:10px"></p>
      <div class="divider"></div>
      <button class="btn btn-ghost" id="sclear" style="width:100%">مسح هذا الجهاز</button>
      <p class="hint" style="margin-top:8px">يمسح بيانات الجهاز فقط. تقدّمك محفوظ باسم المستخدم، وتستطيع العودة إليه في أي وقت.</p>
    </div>
    <div class="card" style="max-width:560px;margin-top:16px">
      <h3>الإشعارات</h3>
      <p class="hint" style="margin:4px 0 12px">وقت تذكيرك اليومي بورد الختمة.</p>
      <div class="field"><label>وقت التذكير</label><input class="input" type="time" id="nTime" value="${esc(rem.time_local || defaultRemTime())}"></div>
      <div style="display:grid;gap:8px">
        <button class="btn btn-primary" id="nOn" type="button">تفعيل الإشعارات</button>
        <button class="btn btn-ghost" id="nTest" type="button">إرسال إشعار تجريبي</button>
        <button class="btn btn-ghost" id="nOff" type="button">إيقاف الإشعارات</button>
      </div>
      <div style="margin-top:10px">
        <button class="btn btn-ghost" id="nSound" type="button" style="width:100%">${soundMuted() ? 'تشغيل الصوت' : 'كتم الصوت'}</button>
      </div>
      <p class="hint" style="margin-top:8px">التنبيه الصوتي داخل المنصة فقط، والتطبيق مفتوح. المتصفحات لا تسمح بتغيير صوت إشعار النظام.</p>
      <p class="hint" id="nState" style="margin-top:10px">${rem.enabled ? 'الإشعارات مفعّلة على الساعة ' + esc(rem.time_local || defaultRemTime()) : 'الإشعارات موقوفة حاليًا.'}</p>
      <p class="hint" id="nNote" style="display:none"></p>
    </div>
    <div class="card" style="max-width:560px;margin-top:16px">
      <h3>تثبيت التطبيق</h3>
      <p class="hint" style="margin:4px 0 12px">أضف «ختمتي الشهرية» إلى شاشتك الرئيسية ليعمل كتطبيق مستقل، ويُحفظ تقدّمك على جهازك.</p>
      <button class="btn btn-primary" id="nInstall" type="button">تثبيت التطبيق على الشاشة الرئيسية</button>
      <p class="hint" id="nInstallNote" style="margin-top:10px;display:none"></p>
    </div>`;
  const sState = $('#sState');
  const sayS = (msg, bad) => {
    if (!sState) return;
    sState.style.display = 'block';
    sState.textContent = msg;
    sState.style.color = bad ? '#a12b2b' : '#1c6b3a';
  };
  $('#ssave').onclick = async () => {
    const name = $('#sname').value.trim().replace(/\s+/g, ' ');
    const tgUser = $('#stg').value.trim().replace(/^@/, '');
    if (name.trim().length < 2) return sayS('اكتب اسمك أو كنيتك.', true);
    if (!/^[a-zA-Z0-9_ ]{4,32}$/.test(tgUser) || !/[a-zA-Z0-9_]/.test(tgUser)) return sayS('اسم المستخدم: حروف إنجليزية وأرقام ومسافات، من 4 إلى 32 حرفًا.', true);
    const b = $('#ssave'); b.disabled = true; b.textContent = 'جارٍ الحفظ…';
    sayS('جارٍ الحفظ…', false);
    try {
      const r = await api('/identity', { method: 'POST', body: { name, tgUser } });
      const prevId = (await LDB.get('identity')) || {};
      await LDB.set('identity', { ...prevId, name, tgUser });
      S.me = r.user; S.mePayload = null;
      $('#sname').value = r.user.name || name;
      $('#stg').value = r.user.telegram_username || tgUser;
      sayS('تم حفظ بياناتك. الاسم الجديد يظهر على البطاقات القادمة.', false);
      toast('تم حفظ بياناتك');
    } catch (e) {
      sayS(e.message || 'تعذّر الحفظ، حاول مرة أخرى.', true);
      toast(e.message || 'تعذّر الحفظ');
    }
    b.disabled = false; b.textContent = 'حفظ';
  };
  $('#shareSite').onclick = shareSite;
  $('#sclear').onclick = async () => {
    const ok = await confirmDialog('مسح هذا الجهاز', 'سيمسح بيانات هذا الجهاز وجلسته. تقدّمك على الخادم لن يتأثر، ويمكنك العودة إليه بكتابة اسم المستخدم نفسه.', 'نعم، امسح');
    if (!ok) return;
    try { await api('/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    // نفرّغ المخزن بدل حذف قاعدة البيانات: الحذف قد ينتظر اتصالًا مفتوحًا فيتعطّل التطبيق
    try { await LDB.clearAll(); } catch (e) { /* ignore */ }
    try { localStorage.clear(); } catch (e) { /* ignore */ }
    location.hash = '#/welcome';
    location.reload();
  };

  const note = $('#nNote');
  // السطر بيعكس حالة الجهاز فعلًا: تذكير محفوظ من غير اشتراك على المتصفح ما يتقالش عليه «مفعّلة»
  pushSubscribedHere().then((ok) => {
    const st = $('#nState');
    if (st && !ok) st.textContent = 'الإشعارات موقوفة حاليًا.';
  });
  const say = (msg, tone) => { if (!note) return; note.style.display = 'block'; note.textContent = msg; note.style.color = tone === 'bad' ? '#a12b2b' : ''; };
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const saveReminder = async (enabled) => {
    const time = ($('#nTime').value || defaultRemTime());
    const r = await api('/reminders', { method: 'PUT', body: { time_local: time, tz: tzGuess(), enabled: enabled ? 1 : 0, channel: 'push', skip_if_done: 1 } });
    S.reminders = r.reminders;
    const st = $('#nState');
    if (st) st.textContent = (r.reminders.enabled && await pushSubscribedHere())
      ? 'الإشعارات مفعّلة على الساعة ' + r.reminders.time_local
      : 'الإشعارات موقوفة حاليًا.';
    return r.reminders;
  };

  $('#nOn').onclick = async () => {
    if (isIOS && !standalone) {
      say('إشعارات iOS تعمل بعد إضافة الموقع إلى الشاشة الرئيسية: اضغط زر المشاركة في سفاري، ثم «إضافة إلى الشاشة الرئيسية»، ثم افتح الموقع من الأيقونة وأعد التفعيل.', 'bad');
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      say('هذا المتصفح لا يدعم الإشعارات. استخدم Chrome أو Firefox أو Edge على أندرويد، أو سفاري بعد إضافة الموقع إلى الشاشة الرئيسية.', 'bad');
      return;
    }
    try {
      await enablePushNow();
      await saveReminder(true);
      say('تم تفعيل الإشعارات. سيصلك تذكير يومي في الوقت المحدد إن لم تسجّل وردك.', '');
    } catch (e) {
      if (Notification.permission === 'denied') {
        say('الإشعارات مرفوضة من إعدادات المتصفح. لتفعيلها: افتح إعدادات الموقع في المتصفح، ثم «الأذونات» أو «الإشعارات»، واختر «السماح» لهذا الموقع، ثم أعد المحاولة.', 'bad');
      } else {
        say(e.message || 'تعذّر تفعيل الإشعارات.', 'bad');
      }
    }
  };

  $('#nTest').onclick = async () => {
    playNotifySound(); // يشتغل فور الضغط، قبل أي طلب شبكة
    try {
      await saveReminder(true);
      const r = await api('/push/test', { method: 'POST', body: {} });
      const okSent = !!(r && r.results && r.results.some((x) => x && x.ok));
      say(okSent ? 'أُرسل الإشعار التجريبي. إن لم يظهر فتحقّق من أذونات الإشعارات في المتصفح.' : 'لم يُرسل الإشعار: تأكّد من تفعيل الإشعارات أولًا.', okSent ? '' : 'bad');
    } catch (e) { say(e.message || 'تعذّر إرسال الإشعار التجريبي.', 'bad'); }
  };

  const instBtn = $('#nInstall');
  // نقرأ العنصر وقت الضغط نفسه، لأن الصفحة قد تُعاد بناؤها بعد التحميل
  const showInstNote = (t) => {
    const el = document.getElementById('nInstallNote');
    if (el) { el.style.display = 'block'; el.textContent = t; }
  };
  const iosHint = 'لإضافة التطبيق على آيفون أو آيباد: اضغط زر المشاركة في سفاري، ثم «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».';
  const menuHint = 'إن لم تظهر نافذة التثبيت: افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
  if (instBtn) {
    instBtn.onclick = async () => {
      if (!__installPrompt) { showInstNote(isIOS ? iosHint : menuHint); return; }
      try {
        const p = __installPrompt;
        __installPrompt = null;
        await p.prompt();
        const choice = await p.userChoice;
        if (choice && choice.outcome === 'accepted') showInstNote('تم تثبيت التطبيق على الشاشة الرئيسية.');
        else showInstNote('لم يُثبَّت التطبيق. يمكنك المحاولة من قائمة المتصفح: «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».');
      } catch (e) { showInstNote(isIOS ? iosHint : menuHint); }
    };
  }

  const sndBtn = $('#nSound');
  if (sndBtn) sndBtn.onclick = () => {
    const next = !soundMuted();
    try { localStorage.setItem(SOUND_MUTE_KEY, next ? '1' : '0'); } catch (e) {}
    sndBtn.textContent = next ? 'تشغيل الصوت' : 'كتم الصوت';
    if (!next) playNotifySound(); // معاينة فورية عند فتح الصوت
  };

  $('#nOff').onclick = async () => {
    try {
      await saveReminder(false);
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg && await reg.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
      } catch (e) { /* ignore */ }
      localStorage.removeItem('pushOn');
      say('تم إيقاف الإشعارات على هذا الجهاز.', '');
    } catch (e) { say(e.message || 'تعذّر إيقاف الإشعارات.', 'bad'); }
  };
};

VIEWS['/admin'] = async (view) => {
  await loadMe();
  if (S.me.role !== 'admin') { view.innerHTML = '<div class="card center"><h2>هذه الصفحة للمدير فقط</h2></div>'; return; }
  const ov = await api('/admin/overview');
  view.innerHTML = `
    <h1>لوحة الإدارة</h1>
    <div class="grid g4" style="margin-bottom:16px">
      <div class="stat"><div class="k">المستخدمون</div><div class="v">${ar(ov.users)}</div></div>
      <div class="stat"><div class="k">نشطون (7 أيام)</div><div class="v">${ar(ov.activeUsers7d)}</div></div>
      <div class="stat"><div class="k">ختمات جارية</div><div class="v">${ar(ov.activeKhatmas)}</div></div>
      <div class="stat"><div class="k">ختمات مكتملة</div><div class="v">${ar(ov.completedKhatmas)}</div></div>
      <div class="stat"><div class="k">إنجازات اليوم</div><div class="v">${ar(ov.achievementsToday)}</div></div>
      <div class="stat"><div class="k">رسائل مرسلة</div><div class="v">${ar(ov.messagesSent)}</div></div>
      <div class="stat"><div class="k">رسائل فاشلة</div><div class="v" style="color:${ov.messagesFailed ? '#b3382f' : 'inherit'}">${ar(ov.messagesFailed)}</div></div>
      <div class="stat"><div class="k">تليجرام</div><div class="v" style="font-size:1rem">${ov.telegram.token ? '<span class="pill pill-ok">التوكن مُعدّ</span>' : '<span class="pill pill-warn">لا يوجد توكن</span>'} ${ov.telegram.groupId ? '<span class="pill pill-ok">مجموعة</span>' : '<span class="pill pill-warn">لا مجموعة</span>'}</div></div>
    </div>
    <div class="tabbar" id="atabs">
      <button data-t="users" class="on">المستخدمون</button>
      <button data-t="messages">سجل الرسائل</button>
      <button data-t="settings">الإعدادات</button>
      <button data-t="tg">تليجرام</button>
    </div>
    <div id="apanel"></div>`;

  const panel = $('#apanel');
  const loadUsers = async () => {
    const { users } = await api('/admin/users');
    panel.innerHTML = `<div class="card"><table class="table">
      <thead><tr><th>الاسم</th><th>الحساب</th><th>تليجرام</th><th>ختمات</th><th>إنجازات</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${users.map(u => `<tr>
        <td data-l="الاسم">${esc(u.name)}</td>
        <td data-l="الحساب" dir="ltr" style="text-align:start">${esc(u.email || u.phone || '')}</td>
        <td data-l="تليجرام" dir="ltr" style="text-align:start">${esc(u.telegram_username || '—')}</td>
        <td data-l="ختمات جارية / مكتملة">${ar(u.active_khatmas)} / ${ar(u.completed_khatmas)}</td>
        <td data-l="إنجازات">${ar(u.achievements)}</td>
        <td data-l="الحالة">${u.status === 'disabled' ? '<span class="pill pill-warn">موقوف</span>' : '<span class="pill pill-ok">نشط</span>'}</td>
        <td class="row" style="gap:6px">
          <button class="btn btn-ghost btn-sm" data-toggle="${u.id}" data-st="${u.status || 'active'}">${u.status === 'disabled' ? 'تشغيل' : 'إيقاف'}</button>
          <button class="btn btn-ghost btn-sm" data-link="${u.id}">رابط إعادة تعيين</button>
        </td></tr>`).join('')}</tbody></table>
      <p class="hint">الحسابات دائمة: لا يوجد حذف نهائي، الإيقاف فقط.</p></div>`;
    $$('[data-toggle]', panel).forEach(b => b.onclick = async () => {
      const next = b.dataset.st === 'disabled' ? 'active' : 'disabled';
      await api('/admin/users/' + b.dataset.toggle + '/status', { method: 'POST', body: { status: next } });
      toast('تم التحديث'); loadUsers();
    });
    $$('[data-link]', panel).forEach(b => b.onclick = async () => {
      const r = await api('/admin/users/' + b.dataset.link + '/reset-link', { method: 'POST', body: {} });
      modal(`<h3>رابط إعادة تعيين</h3><p class="muted">صالح 24 ساعة. أرسله إلى المستخدم.</p>
        <input class="input" dir="ltr" value="${esc(r.link)}" onclick="this.select()">
        <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn btn-ghost" onclick="this.closest('.modal-bg').remove()">إغلاق</button></div>`);
    });
  };
  const loadMessages = async () => {
    const { messages } = await api('/admin/messages');
    if (!messages.length) {
      panel.innerHTML = `<div class="card"><div class="empty"><div class="empty-ic">✉</div><h3>لا رسائل بعد</h3><p>ستظهر هنا كل رسالة يرسلها البوت إلى المجموعة، مع حالتها وأي خطأ.</p></div></div>`;
      return;
    }
    panel.innerHTML = `<div class="card"><table class="table">
      <thead><tr><th>الوقت</th><th>النوع</th><th>الحالة</th><th>الخطأ</th></tr></thead>
      <tbody>${messages.map(m => `<tr><td data-l="الوقت" dir="ltr" style="text-align:start">${esc((m.created_at || '').slice(0, 16).replace('T', ' '))}</td>
        <td data-l="النوع">${esc(m.kind)}</td>
        <td data-l="الحالة">${m.status === 'sent' ? '<span class="pill pill-ok">تم</span>' : m.status === 'failed' ? '<span class="pill pill-warn">فشل</span>' : '<span class="pill pill-idle">' + esc(m.status) + '</span>'}</td>
        <td data-l="الخطأ" dir="ltr" style="text-align:start;font-size:.8rem">${esc(m.error || '')}</td></tr>`).join('') }</tbody></table></div>`;
  };
  const loadSettings = async () => {
    const s = await api('/admin/settings');
    panel.innerHTML = `<div class="card">
      <h3>رسائل التشجيع</h3>
      <p class="hint">رسالة في كل سطر، وتظهر على البطاقة وفي لوحة المستخدم.</p>
      <textarea id="enc">${esc(s.encouragements.join('\n'))}</textarea>
      <div class="divider"></div>
      <div class="field"><label>معرّف مجموعة تليجرام (chat_id)</label><input class="input" id="gid" dir="ltr" value="${esc(s.telegram_group_id || '')}" placeholder="-1001234567890"></div>
      <div class="field"><label>وقت التذكير الافتراضي</label><input class="input" type="time" id="rtime" value="${esc(s.reminder_default_time || '20:00')}"></div>
      <button class="btn btn-primary btn-sm" id="saveSet">حفظ الإعدادات</button>
    </div>`;
    $('#saveSet').onclick = async () => {
      try {
        await api('/admin/settings', {
          method: 'PUT',
          body: {
            encouragements: $('#enc').value.split('\n').map(x => x.trim()).filter(Boolean),
            telegram_group_id: $('#gid').value.trim(),
            reminder_default_time: $('#rtime').value
          }
        });
        toast('تم الحفظ');
      } catch (e) { toast(e.message); }
    };
  };
  const loadTg = async () => {
    panel.innerHTML = `<div class="card">
      <h3>ربط البوت</h3>
      <p class="muted">التوكن محفوظ كسر على الخادم ولا يظهر في الواجهة.</p>
      <div class="row">
        <button class="btn btn-primary btn-sm" id="test">إرسال رسالة اختبار للمجموعة</button>
        <button class="btn btn-ghost btn-sm" id="detect">اكتشاف المجموعات</button>
        <button class="btn btn-ghost btn-sm" id="hook">ضبط الويب هوك</button>
      </div>
      <div id="tgout" style="margin-top:12px"></div>
    </div>`;
    $('#test').onclick = async () => {
      try { const r = await api('/admin/telegram/test', { method: 'POST', body: {} }); $('#tgout').innerHTML = r.ok ? '<div class="ok">تم الإرسال</div>' : `<div class="err">${esc(r.result?.description || 'فشل')}</div>`; }
      catch (e) { $('#tgout').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    $('#detect').onclick = async () => {
      try {
        const r = await api('/admin/telegram/detect', { method: 'POST', body: {} });
        $('#tgout').innerHTML = r.chats.length
          ? r.chats.map(c => `<div class="day" style="grid-template-columns:1fr auto"><div>${esc(c.title)}</div><code dir="ltr">${esc(c.id)}</code></div>`).join('')
          : '<div class="err">لم يتم العثور على مجموعات. اكتب رسالة في المجموعة ثم أعد المحاولة.</div>';
      } catch (e) { $('#tgout').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    $('#hook').onclick = async () => {
      try { const r = await api('/admin/telegram/webhook', { method: 'POST', body: {} }); $('#tgout').innerHTML = r.ok ? '<div class="ok">تم ضبط الويب هوك</div>' : `<div class="err">${esc(r.result?.description || 'فشل')}</div>`; }
      catch (e) { $('#tgout').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
  };
  $$('#atabs button').forEach(b => b.onclick = () => {
    $$('#atabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    ({ users: loadUsers, messages: loadMessages, settings: loadSettings, tg: loadTg })[b.dataset.t]();
  });
  loadUsers();
};

/* ---------------------------------- boot ---------------------------------- */
/* إصلاح الوميض: بوابة قبل أول عرض — نقيس ونحن مخفيون ثم نكشف مرة واحدة */
function whenFirstScreenReady(firstRender) {
  const html = document.documentElement;
  if (html.classList.contains('kh-ready')) return;
  const cap = (ms) => new Promise((r) => setTimeout(r, ms));
  const fontsReady = () => {
    if (!document.fonts) return Promise.resolve();
    const tasks = [];
    if (document.fonts.ready) tasks.push(document.fonts.ready.catch(() => {}));
    if (document.fonts.load) {
      tasks.push(document.fonts.load('400 16px Cairo', 'بسم الله الرحمن الرحيم').catch(() => {}));
      tasks.push(document.fonts.load('700 20px Cairo', 'بسم الله الرحمن الرحيم').catch(() => {}));
    }
    return Promise.race([Promise.all(tasks), cap(1200)]);
  };
  const imgsReady = () => {
    const imgs = [].slice.call(document.querySelectorAll('#view img, .topbar img'));
    if (!imgs.length) return Promise.resolve();
    const waits = imgs.map((im) => (im.complete && im.naturalWidth) ? Promise.resolve()
      : new Promise((res) => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); }));
    return Promise.race([Promise.all(waits), cap(1200)]);
  };
  Promise.resolve(firstRender).catch(() => {})
    .then(fontsReady)
    .then(imgsReady)
    .then(() => { html.classList.add('kh-ready'); })
    .catch(() => { html.classList.add('kh-ready'); });
}


(async function boot() {
  if ('serviceWorker' in navigator) {
    // بدون await: تسجيل العامل ما يوقفش أول رسم للصفحة
    try { navigator.serviceWorker.register('/sw.js').catch(() => {}); } catch (e) { /* يعمل الموقع بدون عامل الخدمة */ }
  }
  try { await loadMe(); } catch { S.me = null; }
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'app-updated' && navigator.serviceWorker.controller) {
          let seen = ''; try { seen = sessionStorage.getItem('khUpd') || ''; } catch (_) {}
          const ver = String(e.data.ver || '');
          if (seen === ver) return;
          try { sessionStorage.setItem('khUpd', ver); } catch (_) {}
          if (ver && ver !== APP_VER) { upMark(); toast('في تحديث للتطبيق — اضغط «تحديث الآن»', 'gold'); }
          else return;
          const tt = $('#toasts') && $('#toasts').lastElementChild;
          if (tt) { tt.style.pointerEvents = 'auto'; tt.style.cursor = 'pointer'; tt.onclick = () => location.reload(); }
        }
      });
      setInterval(() => { if (document.visibilityState === 'visible') upCheck(); }, 600000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') upCheck(); });
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'baqara-answer') {
          if (String(location.hash).indexOf('#/baqara') === 0) route();
          return;
        }
        if (e.data && e.data.type === 'push') {
          if (e.data.kind === 'baqara') playBaqaraSound(); else playNotifySound();
          localStorage.setItem('lastPush', String(e.data.at || Date.now()));
          const lp = document.querySelector('#lastPush'); if (lp) lp.textContent = lastPushText();
        }
      });
    }
  } catch { /* ignore */ }
  whenFirstScreenReady(route());
  if (S.me) setTimeout(() => maybeAskPush(), 2600);
})();

/* تحضير التطبيق للعمل بدون إنترنت:
   - قشرة التطبيق (٢ ميجا): تتزّل دايمًا بسرعة.
   - التنزيل الكامل (صفحات المصحف + بيانات السنوي): بعد تثبيت التطبيق بس، وفي الخلفية بهدوء. */
(function offlinePrep() {
  if (!('serviceWorker' in navigator)) return;
  const SHELL_KEY = 'khatma_precache_v2';
  const FULL_KEY = 'khatma_precache_full_v1';
  const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  const getFlag = (k) => { try { return localStorage.getItem(k) === '1'; } catch (e) { return true; } };
  const setFlag = (k) => { try { localStorage.setItem(k, '1'); } catch (e) { /* ignore */ } };
  let bar = null;
  // شريط واحد لكل التنزيل: ثابت في الأسفل، ويُحجز له فراغ في الصفحة فلا يغطّي أي زر
  const showBar = (pct, text) => {
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'dl-bar';
      bar.innerHTML = '<span class="dl-bar-t"></span><span class="dl-bar-p"></span><i class="dl-bar-fill"></i>';
      const host = document.querySelector('#view');
      if (host && host.parentNode) host.parentNode.insertBefore(bar, host);
      else document.body.appendChild(bar);
    }
    if (text) bar.querySelector('.dl-bar-t').textContent = text;
    bar.querySelector('.dl-bar-p').textContent = ar(pct) + '٪';
    bar.querySelector('.dl-bar-fill').style.width = pct + '%';
  };
  const hideBar = () => {
    if (bar) { bar.remove(); bar = null; }
  };
  navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type === 'precache-progress') {
      const pct = Math.round((d.done / Math.max(1, d.total)) * 100);
      showBar(pct, d.tag === 'full'
        ? 'تنزيل المصحف كامل للاستخدام بدون إنترنت'
        : 'جارٍ تحضير التطبيق للعمل بدون إنترنت');
    }
    if (d.type === 'precache-done') {
      if (d.tag === 'full') {
        setFlag(FULL_KEY);
        showBar(100, 'تم تنزيل المصحف كاملًا، جاهز للقراءة بدون إنترنت');
        setTimeout(hideBar, 2400);
      } else {
        setFlag(SHELL_KEY);
        showBar(100, 'التطبيق جاهز للعمل بدون إنترنت');
        setTimeout(hideBar, 1600);
      }
    }
  });
  const send = async (type) => {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg.active && navigator.onLine) reg.active.postMessage({ type });
    } catch (e) { /* ignore */ }
  };
  const startFull = () => { if (isStandalone() && !getFlag(FULL_KEY)) send('precache-full'); };
  window.addEventListener('appinstalled', () => { setTimeout(startFull, 1200); });
  setTimeout(async () => {
    if (!getFlag(SHELL_KEY)) send('precache');
    try { const reg = await navigator.serviceWorker.ready; if (navigator.onLine) reg.update().catch(() => {}); } catch (e) { /* ignore */ }
    startFull();
  }, 2500);
  window.addEventListener('online', () => {
    setTimeout(() => { if (!getFlag(SHELL_KEY)) send('precache'); startFull(); }, 1500);
  });
})();

/* تحميل محتوى قسم فضل القرآن (يظهر في القائمة بس لما يكون فيه محتوى) */
loadAjr();
/* رابط القسم مخفي من القائمة لحد ما المستخدم يحدد مكانه */

/* اليوم الجديد يُفتح تلقائيًا عند منتصف الليل بتوقيت الجهاز، حتى لو الصفحة مفتوحة */
let __lastLocalDay = localDateStr();
function scheduleMidnightRefresh() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 3);
  const ms = Math.max(5000, next.getTime() - now.getTime());
  setTimeout(() => {
    __lastLocalDay = localDateStr();
    try { route(); } catch (e) { console.warn(e); }
    scheduleMidnightRefresh();
  }, ms);
}
scheduleMidnightRefresh();
document.addEventListener('visibilitychange', () => {
  const d = localDateStr();
  if (d !== __lastLocalDay) { __lastLocalDay = d; try { route(); } catch (e) { console.warn(e); } }
});

/* ------------- مزامنة العمليات المحفوظة لما النت يرجع ------------- */
window.addEventListener('online', () => {
  drainQueue().then((n) => {
    if (n) { toast('تمت مزامنة العمليات المحفوظة'); route(); }
    return flushPendingCards();
  }).then((k) => { if (k) toast('أُرسلت بطاقات الأيام المحفوظة إلى الجروب', 'gold'); }).catch(() => {});
});

/* ------------- معاينة الشهادة: افتح /?certpreview=1 ------------- */
if (new URLSearchParams(location.search).get('certpreview') === '1') {
  const nm = new URLSearchParams(location.search).get('name') || 'محمد أحمد عبد الرحمن';
  renderCardBlob({ certificate: true, name: nm, juzCount: 30, monthName: 'رجب', hijriLabel: 'رجب 1448هـ', certFooter: 'الختمة السابعة لعام 1448هـ' })
    .then((blob) => {
      const u = URL.createObjectURL(blob);
      document.body.style.cssText = 'margin:0;padding:0;background:#072d1f';
      document.body.innerHTML = '<img id="certPreview" src="' + u + '" style="display:block;width:1080px;height:auto;margin:0">';
      window.__certReady = true;
    })
    .catch((e) => { window.__certError = String(e && e.message || e); });
}
