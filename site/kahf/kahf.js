/* الكهف يوم الجمعة — وحدة مستقلة تُحقن في صفحة «رحلتك مع سورة البقرة» */
(function () {
  'use strict';
  var TZ = 'Africa/Cairo';
  var FROM = 293, TO = 304, COUNT = TO - FROM + 1;
  var AR = function (n) { return String(n); };            // أرقام لاتينية في كل الواجهة
  var NUMS = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  var S = { st: null, i: 0, ov: null, busy: false, duas: null };
  var KH_OV_CSS = 'position:fixed;top:0;right:0;bottom:0;left:0;width:100%;height:100%;z-index:2147483000;display:flex;flex-direction:column;overflow:hidden;margin:0;padding:0';

  function src(n) { return '/mushaf-mad/' + String(n).padStart(3, '0') + '.png'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function cairoToday() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return p; // YYYY-MM-DD
  }
  function weekday(dstr) { return new Date(dstr + 'T00:00:00Z').getUTCDay(); }
  function niceDate(dstr) {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(dstr + 'T00:00:00Z'));
    } catch (e) { return String(dstr); }
  }

  function api(path, opt) {
    return fetch(path, Object.assign({ credentials: 'include', headers: { 'content-type': 'application/json' } }, opt || {}))
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok) throw (j || { error: 'http ' + r.status }); return j; }); });
  }

  function toast(msg, bad) {
    try {
      if (typeof window.toast === 'function') { window.toast(msg); return; }
    } catch (e) {}
    var d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;inset-inline:16px;bottom:26px;z-index:10001;background:' + (bad ? '#8c2f2f' : '#0b3a63') + ';color:#fff;padding:14px 16px;border-radius:14px;font:700 .95rem/1.6 Cairo,system-ui,sans-serif;text-align:center;box-shadow:0 18px 40px -22px rgba(0,0,0,.6)';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 3200);
  }

  var LOCK_IC = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h1Zm2 0h6V8a3 3 0 0 0-6 0v2Z"/></svg>';
  var BOOK_IC = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 6.4C10.2 5 7.6 4.6 4.4 5v13.2c3.2-.4 5.8 0 7.6 1.4 1.8-1.4 4.4-1.8 7.6-1.4V5c-3.2-.4-5.8 0-7.6 1.4Zm0 0v13.2"/></svg>';

  function cardHTML(st) {
    var open = !!st.open;
    var tot = Number(st.total || 0);
    var note = open
      ? (st.done_this_week ? 'سجّلت قراءة هذه الجمعة' : 'لم تُسجّل هذه الجمعة بعد') + (tot ? ' · جُمَعك ' + NUMS(tot) : '')
      : 'يفتح الخميس والجمعة' + (tot ? ' · جُمَعك ' + NUMS(tot) : '');
    var h = '<div class="bq-set-row kh-row' + (open ? '' : ' is-locked') + '" id="khCard" role="button" tabindex="' + (open ? '0' : '-1') + '"' + (open ? '' : ' aria-disabled="true"') + '>';
    h += '<div class="bq-set-txt"><b>قراءة سورة الكهف</b><small>' + note + '</small></div>';
    h += '<span class="kh-arrow">‹</span>';
    h += '</div>';
    return h;
  }

  function paint() {
    var wrapEl = document.querySelector('.bq-wrap');
    if (!wrapEl || !S.st) return;
    var old = document.querySelector('.kh-sec');
    if (old) old.remove();
    var sec = document.createElement('section');
    sec.className = 'bq-set kh-sec';
    sec.setAttribute('aria-label', 'سورة الكهف يوم الجمعة');
    sec.innerHTML = '<div class="bq-set-head"><b>سورة الكهف يوم الجمعة</b><span>' + (S.st.open ? 'مفتوح اليوم' : 'الخميس والجمعة') + '</span></div>' + cardHTML(S.st);
    var anchor = wrapEl.querySelector('.bq-set');
    if (anchor) wrapEl.insertBefore(sec, anchor);
    else wrapEl.appendChild(sec);
    var card = sec.querySelector('#khCard');
    if (card && S.st.open) {
      card.addEventListener('click', function (e) { e.preventDefault(); openPage(); });
      card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPage(); } });
    }
  }

  /* ---------------- صفحة الكهف: الأرقام + المسار + فتح المصحف ---------------- */
  function lastLine(st) {
    if (!st || !st.total) return 'لم تُسجّل أي جمعة بعد. ابدأ من هذه الجمعة، وسيظهر هنا سجلّك.';
    var last = (st.reads && st.reads[0] && st.reads[0].friday_date) ? st.reads[0].friday_date : '';
    var out = 'آخر جمعة سجّلتها: <b>' + esc(niceDate(last)) + '</b>';
    if (st.streak > 1) out += ' · سلسلة <b>' + NUMS(st.streak) + '</b> جُمَع متتابعة';
    return out;
  }

  /* ---------------- طبقات التنقّل: رجوع خطوة واحدة ---------------- */
  var LAYERS = [];
  var SKIP_POP = 0;
  function pushLayer(el, onClose) {
    LAYERS.push({ el: el, onClose: onClose });
    try { history.pushState({ khLayer: LAYERS.length }, ''); } catch (e) {}
  }
  function closeTopLayer(fromPop) {
    var top = LAYERS.pop();
    if (!top) return false;
    try { top.el.remove(); } catch (e) {}
    S.ov = LAYERS.length ? LAYERS[LAYERS.length - 1].el : null;
    if (!LAYERS.length) document.body.style.overflow = '';
    /* لو الإغلاق من زر في الواجهة: نسحب سجلّ المتصفّح مرة واحدة بس،
       ونتجاهل الـpopstate الناتج عنها عشان ما يتقفلش طبقتين مع بعض */
    if (!fromPop) { SKIP_POP++; try { history.back(); } catch (e) { SKIP_POP--; } }
    return true;
  }
  window.addEventListener('popstate', function () {
    if (SKIP_POP > 0) { SKIP_POP--; return; }
    if (LAYERS.length) closeTopLayer(true);
  });
  window.addEventListener('hashchange', function () { boot(); });

  /* ---------------- صفحة الكهف: بنفس ترتيب صفحة البقرة وشكلها ---------------- */
  var READNOW_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 6.5C10.6 5.2 8.6 4.6 6 4.6c-.9 0-1.7.1-2.5.3v13.4c.8-.2 1.6-.3 2.5-.3 2.6 0 4.6.6 6 1.9 1.4-1.3 3.4-1.9 6-1.9.9 0 1.7.1 2.5.3V4.9c-.8-.2-1.6-.3-2.5-.3-2.6 0-4.6.6-6 1.9Zm0 0v13.6"/></svg>';

  function lastLine(st) {
    if (!st || !st.total) return 'لم تُسجّل أي جمعة بعد. ابدأ من هذه الجمعة، وسيظهر هنا سجلّك.';
    var last = (st.reads && st.reads[0] && st.reads[0].friday_date) ? st.reads[0].friday_date : '';
    var out = 'آخر جمعة سجّلتها: <b>' + esc(niceDate(last)) + '</b>';
    if (st.streak > 1) out += ' · سلسلة <b>' + NUMS(st.streak) + '</b> جُمَع متتابعة';
    return out;
  }

  function openPage() {
    var st = S.st || {};
    var tot = Number(st.total || 0), per = Number(st.hasanat || 0), ltr = Number(st.letters || 0);
    var ov = document.createElement('div');
    ov.className = 'kh-ov kh-ov-page';
    ov.style.cssText = KH_OV_CSS + ';background:#f4f7fb';
    ov.innerHTML = '<div class="kh-pagebar"><button type="button" class="kh-back2" id="khPBack" aria-label="رجوع">→</button>'
      + '<span class="kh-pagebar-t">سورة الكهف يوم الجمعة</span></div>'
      + '<div class="kh-shell"><div class="bq-wrap">'
      + '<div class="bq-letters"><div class="bq-lcell"><span class="bq-lk">حروف سورة الكهف</span><b class="bq-lv">' + NUMS(ltr) + '</b></div>'
      + '<div class="bq-lmid"><span>× ' + NUMS(10) + '</span></div>'
      + '<div class="bq-lcell"><span class="bq-lk">الحسنات بإذن الله</span><b class="bq-lv is-gold">' + NUMS(ltr * 10) + '</b></div>'
      + '<p class="bq-lphrase">الحسنة بعشر أمثالها والله يضاعف لمن يشاء</p></div>'
      + '<button type="button" class="bq-readnow" id="khPRead"><span class="bq-rn-ic">' + READNOW_IC + '</span><span class="bq-rn-t">اقرأ الآن سورة الكهف</span></button>'
      + '<div class="bq-hero"><h1 class="bq-h1">سورة الكهف يوم الجمعة</h1>'
      + '<blockquote class="bq-hadith"><div class="bq-had-item"><p class="bq-hadith-t">قال ﷺ: «من قرأ سورة الكهف يوم الجمعة أضاء له من النور ما بين الجمعتين»</p></div>'
      + '<div class="bq-had-item"><p class="bq-hadith-t">وقال ﷺ: «من حفظ عشر آيات من أول سورة الكهف عُصم من الدجال»</p></div>'
      + '<cite class="bq-hadith-s">رواه الحاكم (3436) وصحح إسناده، وصححه الألباني في «صحيح الجامع» (6470) · ورواه مسلم (809)</cite></blockquote>'
      + '<div class="bq-now"><span class="bq-now-k">حالتك هذه الجمعة</span>'
      + '<strong class="bq-now-t">' + (st.done_this_week ? 'سجّلت القراءة' : 'لم تُسجّل بعد') + '</strong>'
      + '<span class="bq-now-d">' + esc(niceDate(st.friday_date || '')) + ' · جُمَعك المسجّلة ' + NUMS(tot) + '</span></div>'
      + '</div>'
      + '<button type="button" class="bq-cta' + (st.done_this_week ? ' is-done' : '') + '" id="khPDone"' + (st.done_this_week ? ' disabled' : '') + '>'
      + (st.done_this_week ? 'أتممت ورد الكهف بفضل الله' : 'أتممت ورد الكهف اليوم') + '</button>'
      + '<section class="bq-set" aria-label="الصلاة على النبي"><div class="bq-set-head"><b>الصلاة على النبي</b><span>عدّادك</span></div>'
      + '<div class="kh-sal-grid">'
      + '<div class="kh-sal-cell"><span>صلواتك</span><b id="khSalN">0</b></div>'
      + '<div class="kh-sal-cell"><span>صلاة الله عليك</span><b id="khSalG">0</b></div>'
      + '<div class="kh-sal-cell"><span>خطيئات حُطّت</span><b id="khSalK">0</b></div>'
      + '<div class="kh-sal-cell is-gold"><span>درجات رُفعت</span><b id="khSalD">0</b></div>'
      + '</div>'
      + '<button type="button" class="kh-sal-btn" id="khSalBtn">اللهم صلِّ وسلم وبارك على نبينا محمد</button>'
      + '<div class="kh-sal-had"><p>«من صلى عليّ صلاة واحدة صلى الله عليه عشر صلوات، وحُطّت عنه عشر خطيئات، ورُفعت له عشر درجات»</p><cite>رواه النسائي (1296)</cite></div>'
      + '<button type="button" class="kh-sal-reset" id="khSalReset">تصفير العداد</button>'
      + '</section>'
      + '<section class="bq-set" aria-label="الكهف"><div class="bq-set-row" role="button" tabindex="0" id="khPTrack"><div class="bq-set-txt"><b>مسار الكهف</b><small>ألقابك وسجل جُمَعك</small></div><span class="kh-arrow">‹</span></div>'
      + '<div class="bq-set-row" role="button" tabindex="0" id="khPDua"><div class="bq-set-txt"><b>الأدعية</b><small>157 دعاء من الكتاب والسنة</small></div><span class="kh-arrow">‹</span></div></section>'
      + '<p class="bq-foot">' + lastLine(st) + '<br>وردك محفوظ في حسابك وعلى هذا الجهاز، ويعود كما هو إن غيّرت هاتفك.</p>'
      + '</div></div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    S.ov = ov;
    pushLayer(ov, null);
    ov.querySelector('#khPBack').onclick = function () { closeTopLayer(false); };
    ov.querySelector('#khPRead').onclick = function () { openReader(); };
    ov.querySelector('#khPTrack').onclick = function () { openTrack(); };
    ov.querySelector('#khPDua').onclick = function () { openDuas(); };
    var doneBtn = ov.querySelector('#khPDone');
    if (doneBtn && !st.done_this_week) doneBtn.onclick = function () { markDoneFromPage(doneBtn); };
    salawatPaint(ov);
    salLoad();
    ov.querySelector('#khSalBtn').onclick = function () { salawatAdd(ov, 1); };
    ov.querySelector('#khSalReset').onclick = function () { salawatReset(ov); };
  }

  /* ---------------- الصلاة على النبي: عدّاد محلي + مزامنة ---------------- */
  var SAL_KEY = 'kh_salawat';
  var SAL = { n: 0, t: null };
  function salRoot(root) { return root || document.querySelector('.kh-ov-page') || S.ov; }
  function salLoad() {
    var n = 0;
    try { n = Number(localStorage.getItem(SAL_KEY) || 0) || 0; } catch (e) { n = 0; }
    SAL.n = n;
    api('/api/kahf/salawat').then(function (j) {
      if (j && typeof j.n === 'number' && j.n !== SAL.n) {
        SAL.n = Math.max(SAL.n, j.n);
        try { localStorage.setItem(SAL_KEY, String(SAL.n)); } catch (e) {}
        salawatPaint(salRoot());
      }
    }).catch(function () {});
  }
  function salawatPaint(root) {
    var el = salRoot(root);
    if (!el || !el.querySelector) return;
    var n = SAL.n;
    var set = function (id, v) { var e = el.querySelector('#' + id); if (e) e.textContent = NUMS(v); };
    set('khSalN', n); set('khSalG', n * 10); set('khSalK', n * 10); set('khSalD', n * 10);
  }
  function salawatPush() {
    var val = SAL.n;
    api('/api/kahf/salawat', { method: 'POST', body: JSON.stringify({ n: val }) }).then(function (j) {
      if (j && typeof j.n === 'number' && j.n !== val) {
        SAL.n = j.n;
        try { localStorage.setItem(SAL_KEY, String(SAL.n)); } catch (e) {}
        salawatPaint(salRoot());
      }
    }).catch(function () {});
  }
  function salawatAdd(root, k) {
    SAL.n += k;
    try { localStorage.setItem(SAL_KEY, String(SAL.n)); } catch (e) {}
    salawatPaint(root);
    clearTimeout(SAL.t);
    SAL.t = setTimeout(salawatPush, 800);
  }
  function salawatReset(root) {
    if (!SAL.n) return;
    if (!window.confirm('تصفير عدّاد الصلاة على النبي؟')) return;
    clearTimeout(SAL.t);
    SAL.n = 0;
    try { localStorage.setItem(SAL_KEY, '0'); } catch (e) {}
    salawatPaint(root);
    salawatPush();
  }

  function markDoneFromPage(btn) {
    if (S.busy) return;
    S.busy = true;
    var old = btn.textContent;
    btn.disabled = true; btn.textContent = 'جارٍ التسجيل...';
    api('/api/kahf/read', { method: 'POST', body: '{}' }).then(function (j) {
      S.busy = false;
      S.st = j;
      toast('سجّلنا قراءة الكهف لهذه الجمعة، تقبل الله.');
      closeTopLayer(false);
      paint();
    }).catch(function (e) {
      S.busy = false; btn.disabled = false; btn.textContent = old;
      toast((e && e.error) || 'تعذّر التسجيل، حاول مرة أخرى.', true);
    });
  }

  function salawatReset(root) {
    if (!SAL.n) return;
    if (!window.confirm('تصفير عدّاد الصلاة على النبي؟')) return;
    SAL.n = 0;
    try { localStorage.setItem(SAL_KEY, '0'); } catch (e) {}
    salawatPaint(root);
    api('/api/kahf/salawat', { method: 'POST', body: { reset: true } }).catch(function () {});
  }

  function watch() {
    var mo = new MutationObserver(function () {
      if (document.querySelector('.bq-wrap') && !document.querySelector('#khCard') && S.st) paint();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  /* ---------------- القارئ: نفس شاشة ورد البقرة ---------------- */
  var RANGES = { short: [60, 62], madinah: [293, 304] };
  var R = { mus: 'short', i: 0, zoom: 1 };
  function pagesOf(m) { var r = RANGES[m], out = []; for (var p = r[0]; p <= r[1]; p++) out.push(p); return out; }
  function srcOf(m, n) { return (m === 'madinah' ? '/mushaf-mad/' : '/mushaf/') + String(n).padStart(3, '0') + (m === 'madinah' ? '.png' : '.webp'); }
  function posKey(m) { return 'kh_read_' + m; }
  /* عدد الصفحات بالمطابقة العربية الصحيحة: «3 صفحات فقط» و«12 صفحة فقط» */
  function pgWord(n) {
    n = Number(n) || 0;
    if (n === 1) return 'صفحة واحدة فقط';
    if (n === 2) return 'صفحتان فقط';
    if (n >= 3 && n <= 10) return NUMS(n) + ' صفحات فقط';
    return NUMS(n) + ' صفحة فقط';
  }
  function arf2(n) { return Number(n).toLocaleString('en-US'); }

  function openReader() {
    var pages = pagesOf(R.mus);
    var saved = Number(localStorage.getItem(posKey(R.mus)));
    var k = pages.indexOf(saved);
    R.i = k >= 0 ? k : 0;
    R.zoom = 1;
    var ov = document.createElement('div');
    ov.className = 'kh-ov kh-ov-read';
    ov.style.cssText = KH_OV_CSS + ';background:#f4f7fb;overflow-y:auto;display:block';
    ov.innerHTML = '<div class="wird kh-wird">'
      + '<div class="wird-head bq-read-head"><button type="button" class="bq-back" id="khBack" aria-label="رجوع">→</button>'
      + '<div class="bq-read-title"><h1>سورة الكهف</h1><p class="muted" id="khSub"></p></div></div>'
      + '<div class="wird-tools"><button type="button" class="btn btn-ghost btn-sm" id="khSwap"></button></div>'
      + '<div class="mushaf-stage" id="khStage2" tabindex="0" aria-label="صفحات سورة الكهف"><img id="khPage" alt="" decoding="async"></div>'
      + '<div class="wird-zoom" role="group" aria-label="تكبير وتصغير">'
      + '<button type="button" data-z="-" aria-label="تصغير">−</button><span id="khZlbl">100٪</span>'
      + '<button type="button" data-z="+" aria-label="تكبير">+</button>'
      + '<button type="button" data-z="0" class="wz-reset">الحجم الأصلي</button></div>'
      + '<div class="wird-bar"><button type="button" class="btn btn-ghost" id="khPrev2">السابق</button>'
      + '<span class="wird-count" id="khPinfo"></span>'
      + '<button type="button" class="btn btn-primary" id="khNext2">التالي</button></div>'
      + '<p class="hint center" style="margin-top:10px">تغيير الصفحة من زرّي السابق والتالي فقط، والتكبير من الأزرار فوق. موضعك محفوظ على هذا الجهاز.</p>'
      + '<div class="kh-read-foot"><button type="button" class="btn btn-gold" id="khDone">تم القراءة</button></div>'
      + '</div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    S.ov = ov;
    pushLayer(ov, null);
    var img = ov.querySelector('#khPage'), pinfo = ov.querySelector('#khPinfo'), zlbl = ov.querySelector('#khZlbl'),
        sub = ov.querySelector('#khSub'), swap = ov.querySelector('#khSwap');
    function paintPage() {
      var pages2 = pagesOf(R.mus), p = pages2[R.i];
      img.style.width = (R.zoom * 100) + '%';
      img.onerror = function () { if (img.dataset.retried) return; img.dataset.retried = '1'; img.src = srcOf(R.mus, p) + '?r=' + Date.now(); };
      img.src = srcOf(R.mus, p);
      img.alt = 'صفحة ' + p + ' من المصحف';
      pinfo.textContent = 'صفحة ' + p + ' · ' + (R.i + 1) + ' من ' + pages2.length;
      sub.textContent = (R.mus === 'madinah' ? 'مصحف المدينة' : 'مصحف القيام (المحفز)') + ' · ' + pgWord(pages2.length);
      swap.textContent = R.mus === 'madinah' ? 'مصحف القيام (المحفز)' : 'مصحف المدينة';
      ov.querySelector('#khPrev2').disabled = R.i === 0;
      ov.querySelector('#khNext2').disabled = R.i === pages2.length - 1;
      try { localStorage.setItem(posKey(R.mus), String(p)); } catch (e) {}
      var nx = pages2[R.i + 1]; if (nx) { var im = new Image(); im.src = srcOf(R.mus, nx); }
    }
    function setZoom(z) { R.zoom = Math.max(1, Math.min(3, z)); img.style.width = (R.zoom * 100) + '%'; zlbl.textContent = arf2(Math.round(R.zoom * 100)) + '٪'; }
    ov.querySelector('#khPrev2').onclick = function () { if (R.i > 0) { R.i--; paintPage(); } };
    ov.querySelector('#khNext2').onclick = function () { var n = pagesOf(R.mus).length; if (R.i < n - 1) { R.i++; paintPage(); } };
    ov.querySelectorAll('.wird-zoom button').forEach(function (b) {
      b.onclick = function () { var z = b.dataset.z; setZoom(z === '+' ? R.zoom + 0.25 : z === '-' ? R.zoom - 0.25 : 1); };
    });
    swap.onclick = function () {
      R.mus = R.mus === 'madinah' ? 'short' : 'madinah';
      var pgs = pagesOf(R.mus);
      var kk = pgs.indexOf(Number(localStorage.getItem(posKey(R.mus))));
      R.i = kk >= 0 ? kk : 0;
      setZoom(1); paintPage();
    };
    ov.querySelector('#khBack').onclick = function () { closeTopLayer(false); };
    ov.querySelector('#khDone').onclick = markDone;
    paintPage();
  }
  function closeReader() {
    if (!S.ov) return;
    closeTopLayer(false);
  }
  function markDone() {
    if (S.busy) return;
    S.busy = true;
    var b = S.ov.querySelector('#khDone');
    b.disabled = true; b.textContent = 'جارٍ التسجيل...';
    api('/api/kahf/read', { method: 'POST', body: '{}' }).then(function (j) {
      S.st = j; S.busy = false;
      closeReader(); paint();
      toast('سجّلنا قراءة الكهف لهذه الجمعة، تقبل الله.');
    }).catch(function (e) {
      S.busy = false; b.disabled = false; b.textContent = 'تم القراءة';
      toast((e && e.error) || 'تعذّر التسجيل، حاول مرة أخرى.', true);
    });
  }

  /* ---------------- مسار الكهف ---------------- */
  function openTrack() {
    if (!S.st) return;
    var st = S.st;
    var tot = Number(st.total || 0), per = Number(st.hasanat || 0), ltr = Number(st.letters || 0);
    var titles = (st.titles || []).map(function (t) {
      return '<div class="kh-trow"><span class="kh-tnum">' + NUMS(t.n) + '</span><span class="kh-tmain"><b>' + esc(t.title) + '</b><small>' + esc(niceDate(t.date)) + '</small></span></div>';
    }).join('') || '<div class="kh-dua"><p>لم يُفتح لك لقب بعد. أتمّ قراءة الكهف في جمعة ليبدأ مسارك.</p></div>';
    var reads = (st.reads || []).map(function (r) {
      return '<div class="kh-logrow"><span>' + esc(niceDate(r.friday_date)) + '</span><b>سورة الكهف كاملة</b></div>';
    }).join('') || '<div class="kh-dua"><p>لم تُسجّل قراءة بعد.</p></div>';
    var ov = document.createElement('div');
    ov.className = 'kh-ov';
    ov.style.cssText = KH_OV_CSS + ';background:#f4f7fb';
    ov.innerHTML = '<div class="kh-ov-top" style="background:#0b3a63"><b>مسار الكهف</b><button type="button" class="kh-x" id="khTX" aria-label="إغلاق">✕</button></div>'
      + '<div class="kh-shell"><div class="kh-wrap">'
      + '<div class="kh-stats" style="margin-top:0">'
      + '<div class="kh-cell"><span>جُمَع محفوظة</span><b>' + NUMS(tot) + '</b></div>'
      + '<div class="kh-cell"><span>متتابعة</span><b>' + NUMS(st.streak) + '</b></div>'
      + '<div class="kh-cell is-gold"><span>الحسنات بإذن الله</span><b>' + NUMS(tot * per) + '</b></div>'
      + '</div>'
      + '<p class="kh-cap">كل جمعة: \u2066' + NUMS(ltr) + ' \u00d7 10 = ' + NUMS(per) + '\u2069 حسنة</p>'
      + '<h3 class="kh-h3">الألقاب</h3><div class="kh-tlist">' + titles + '</div>'
      + '<h3 class="kh-h3">السجل</h3><div class="kh-loglist">' + reads + '</div>'
      + '</div></div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    pushLayer(ov, null);
    ov.querySelector('#khTX').addEventListener('click', function () { closeTopLayer(false); });
  }
  /* ---------------- الأدعية ---------------- */
  var DTAB = 1, DQ = '';
  function openDuas() {
    if (S.duas) { showDuas(); return; }
    api('/api/kahf-duas.json').then(function (j) { S.duas = j; showDuas(); })
      .catch(function () { toast('تعذّر تحميل الأدعية الآن.', true); });
  }
  function copyText(t) {
    var done = function () { toast('تم نسخ الدعاء'); };
    var fb = function () {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('تعذّر النسخ', true); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done).catch(fb);
    } else { fb(); }
  }
  function sq(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
      .replace(/\s+/g, ' ').trim();
  }
  function dData() {
    var j = S.duas || {};
    var all = (j.items || []).filter(function (d) { return d && d.text; });
    var b1 = [], b2 = [];
    for (var i = 0; i < all.length; i++) {
      var bk = Number(all[i].book);
      if (bk === 1) b1.push(all[i]);
      else if (bk === 2) b2.push(all[i]);
    }
    b1.sort(function (a, b) { return (a.n || 0) - (b.n || 0); });
    b2.sort(function (a, b) { return (a.n || 0) - (b.n || 0); });
    var ap = (j.appendix || []).filter(function (d) { return d && d.text; });
    return { b1: b1, b2: b2, ap: ap, total: b1.length + b2.length + ap.length, books: j.books || [] };
  }
  function dCard(d, num, label) {
    var isQ = d.type === 'قرآن';
    var ref = d.ref ? '<div class="kh-dua-ref">' + esc(d.ref) + '</div>' : '';
    var src = d.source ? '<div class="kh-dua-ref">' + esc(d.source) + '</div>' : '';
    var note = d.note ? '<div class="kh-dua-note"><b>من الكتاب:</b> ' + esc(d.note) + '</div>' : '';
    var lab = label ? '<div class="kh-dua-bk">' + esc(label) + '</div>' : '';
    return '<div class="kh-dua">' + lab
      + '<div class="kh-dua-top"><span class="kh-dua-n">' + esc(num) + '</span>'
      + '<button type="button" class="kh-copy" data-copy="' + esc(d.text) + '">نسخ</button></div>'
      + '<p class="kh-dua-txt' + (isQ ? ' kh-dua-q' : '') + '">' + esc(d.text) + '</p>'
      + ref + src + note + '</div>';
  }
  function dBody() {
    var D = dData();
    if (DQ) {
      var q = sq(DQ), rows = [];
      D.b1.forEach(function (d) { if (sq(d.text + ' ' + (d.source || '')).indexOf(q) >= 0) rows.push([d, d.n, 'الكتاب الأول']); });
      D.b2.forEach(function (d) { if (sq(d.text + ' ' + (d.topic || '') + ' ' + (d.ref || '')).indexOf(q) >= 0) rows.push([d, d.n, 'الكتاب الثاني · ' + (d.topic || '')]); });
      D.ap.forEach(function (d, i) { if (sq(d.text).indexOf(q) >= 0) rows.push([d, i + 1, 'توسلات يبتدئ بها الداعي سؤاله']); });
      if (!rows.length) return '<div class="kh-dua"><p class="kh-dua-txt">لا نتائج مطابقة.</p></div>';
      return '<p class="kh-dhead">' + NUMS(rows.length) + ' نتيجة</p><div class="kh-duas">'
        + rows.map(function (r) { return dCard(r[0], r[1], r[2]); }).join('') + '</div>';
    }
    if (DTAB === 1) {
      return '<p class="kh-dhead">' + esc((D.books[0] && D.books[0].title) || 'من جوامع دعاء النبي') + '</p>'
        + '<div class="kh-duas">' + D.b1.map(function (d) { return dCard(d, d.n); }).join('') + '</div>';
    }
    if (DTAB === 2) {
      var out = '<p class="kh-dhead">' + esc((D.books[1] && D.books[1].title) || '100 دعاء من الكتاب والسنة الصحيحة') + '</p>';
      var last = null, buf = [];
      D.b2.forEach(function (d) {
        if (d.topic && d.topic !== last) {
          if (buf.length) { out += '<div class="kh-duas">' + buf.join('') + '</div>'; buf = []; }
          out += '<h4 class="kh-chap">' + esc(d.topic) + '</h4>';
          last = d.topic;
        }
        buf.push(dCard(d, d.n));
      });
      if (buf.length) out += '<div class="kh-duas">' + buf.join('') + '</div>';
      return out;
    }
    return '<h4 class="kh-chap">توسلات يبتدئ بها الداعي سؤاله</h4><div class="kh-duas">'
      + D.ap.map(function (d, i) { return dCard(d, i + 1); }).join('') + '</div>';
  }
  function showDuas() {
    var D = dData();
    var ov = document.createElement('div');
    ov.className = 'kh-ov';
    ov.style.cssText = KH_OV_CSS + ';background:#f4f7fb';
    ov.innerHTML = '<div class="kh-ov-top" style="background:#0b3a63"><b>الأدعية</b>'
      + '<span class="kh-top-n">' + NUMS(D.total) + ' دعاء</span>'
      + '<button type="button" class="kh-x" id="khDX" aria-label="إغلاق">✕</button></div>'
      + '<div class="kh-dbar"><input id="khDQ" class="kh-dsearch" type="search" placeholder="ابحث في نص الدعاء" autocomplete="off"></div>'
      + '<div class="kh-dtabs" id="khDT">'
      + '<button type="button" class="kh-dtab" data-t="1">الكتاب الأول <i>' + NUMS(D.b1.length) + '</i></button>'
      + '<button type="button" class="kh-dtab" data-t="2">الكتاب الثاني <i>' + NUMS(D.b2.length) + '</i></button>'
      + '<button type="button" class="kh-dtab" data-t="3">التوسلات <i>' + NUMS(D.ap.length) + '</i></button>'
      + '</div>'
      + '<div class="kh-shell"><div class="kh-wrap" id="khDBody"></div></div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    S.ov = ov;
    pushLayer(ov, null);
    var bodyEl = ov.querySelector('#khDBody');
    function paintBody() {
      bodyEl.innerHTML = dBody();
      bodyEl.querySelectorAll('.kh-copy').forEach(function (b) {
        b.addEventListener('click', function () { copyText(b.getAttribute('data-copy')); });
      });
      ov.querySelectorAll('.kh-dtab').forEach(function (t) {
        t.classList.toggle('on', Number(t.getAttribute('data-t')) === DTAB);
      });
    }
    ov.querySelector('#khDX').addEventListener('click', function () { closeTopLayer(false); });
    ov.querySelectorAll('.kh-dtab').forEach(function (t) {
      t.addEventListener('click', function () {
        DTAB = Number(t.getAttribute('data-t'));
        DQ = '';
        var inp0 = ov.querySelector('#khDQ'); if (inp0) inp0.value = '';
        paintBody();
        var sh = ov.querySelector('.kh-shell'); if (sh) sh.scrollTop = 0;
      });
    });
    var inp = ov.querySelector('#khDQ'), tmr = null;
    inp.addEventListener('input', function () {
      clearTimeout(tmr);
      tmr = setTimeout(function () { DQ = inp.value.trim(); paintBody(); }, 120);
    });
    paintBody();
  }

  window.__khOpenDuas = openDuas;
  var booted = false;
  function boot() {
    if (booted) { if (!S.st) { api('/api/kahf').then(function (j) { S.st = j; paint(); }).catch(function () {}); } return; }
    booted = true;
    var dbg = new URLSearchParams(location.search).get('d');
    api('/api/kahf' + (dbg ? '?d=' + encodeURIComponent(dbg) : '')).then(function (j) { S.st = j; paint(); }).catch(function () { /* غير مسجّل دخول */ });
    watch();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
