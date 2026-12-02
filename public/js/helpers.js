/* Helpers: DOM, escaping, dates (pure dates, East Africa Time), formatting, toast, sheets, images */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
  const T = k => {return window.CFG?.STR?.[k] ?? k;};
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- dates: stored as 'YYYY-MM-DD' (no time zone drift); "today" is East Africa Time ---- */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: CFG.TZ }).format(new Date());
  const nowIso = () => new Date().toISOString();
  const P = d => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
  const fromMs = ms => new Date(ms).toISOString().slice(0, 10);
  const addDays = (d, n) => fromMs(P(d) + n * 864e5);
  const diffDays = (a, b) => Math.round((P(b) - P(a)) / 864e5);
  function addMonths(d, n) {
    const [y, m, dd] = d.split('-').map(Number); const t = y * 12 + (m - 1) + n;
    const ny = Math.floor(t / 12), nm = t % 12 + 1, dim = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(dd, dim)).padStart(2, '0')}`;
  }
  const fmtDate = d => { if (!d) return '-'; const [y, m, dd] = d.slice(0, 10).split('-').map(Number); return `${dd} ${MON[m - 1]} ${y}`; };
  const fmtDT = iso => { if (!iso) return '-'; const d = new Date(iso); return new Intl.DateTimeFormat('en-GB', { timeZone: CFG.TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d); };
  const monthLabel = k => { const [y, m] = k.split('-'); return `${MON[+m - 1]} ${y.slice(2)}`; };
  const fmt = n => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(+n || 0);
  const money = n => `${CFG.CURRENCY} ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(+n || 0)}`;
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const debounce = (f, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---- toast ---- */
  function toast(msg, type = 'ok') {
    const ic = { ok: 'bi-check-circle-fill', warn: 'bi-exclamation-triangle-fill', err: 'bi-x-circle-fill' }[type] || 'bi-info-circle-fill';
    const el = document.createElement('div'); el.className = `toast ${type}`; el.setAttribute('role', 'status');
    el.innerHTML = `<i class="bi ${ic}"></i><span>${esc(msg)}</span>`;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, 3200);
  }

  /* ---- bottom sheets (modal on desktop) ---- */
  const stack = [];
  function sheet(html, o = {}) {
    const wrap = document.createElement('div'); wrap.className = 'sheetwrap';
    wrap.innerHTML = `<div class="scrim" data-act="closeSheet"></div>
      <div class="sheet ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.title || 'Dialog')}">
        <div class="grab"></div>
        <div class="sh-head"><h3>${esc(o.title || '')}</h3><button class="ib" data-act="closeSheet" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>
        <div class="sh-body">${html}</div></div>`;
    $('#sheets').appendChild(wrap); stack.push({ wrap, onclose: o.onclose });
    const f = $('input:not([type=hidden]),select,textarea', wrap); if (f && !o.nofocus && matchMedia('(min-width:700px)').matches) f.focus();
    return wrap.querySelector('.sheet');
  }
  function closeSheet() {
    const s = stack.pop(); if (!s) return;
    s.wrap.classList.add('out'); setTimeout(() => s.wrap.remove(), 230); s.onclose && s.onclose();
  }
  const closeAllSheets = () => { while (stack.length) closeSheet(); };
  function confirmBox({ title = 'Are you sure?', text = '', ok = 'Confirm', danger = false, extra = '' }) {
    return new Promise(res => {
      let done = false; const fin = v => { if (!done) { done = true; res(v); } };
      const sh = sheet(`<p class="muted">${text}</p>${extra}<div class="row end gap"><button class="btn ghost" data-cb="0">Cancel</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-cb="1">${esc(ok)}</button></div>`,
        { title, onclose: () => fin(false) });
      sh.addEventListener('click', e => { const b = e.target.closest('[data-cb]'); if (b) { fin(b.dataset.cb === '1'); closeSheet(); } });
    });
  }

  /* ---- count-up numbers ---- */
  function countUp(root = document) {
    $$('[data-n]', root).forEach(el => {
      const to = +el.dataset.n || 0, dec = +(el.dataset.dec || 0); if (reduced() || to === 0) { el.textContent = fmt(to); return; }
      const t0 = performance.now(), D = 700;
      const step = t => { const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); el.textContent = (to * e).toFixed(dec).replace(/\B(?=(\d{3})+(?!\d))/g, ','); if (k < 1) requestAnimationFrame(step); else el.textContent = fmt(to); };
      requestAnimationFrame(step);
    });
  }

  /* ---- images: processed on device ----
     full  : upright, max 1600 px, gentle contrast/colour lift, under ~320 KB
     thumb : square 360 px centred on the animal (slightly above middle, where heads usually are), under ~45 KB */
  async function loadBitmap(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { }
    try { return await createImageBitmap(file); } catch (e) { }
    const url = URL.createObjectURL(file);      // last resort (older Safari)
    try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
  const srcSize = b => ({ w: b.width || b.naturalWidth, h: b.height || b.naturalHeight });
  async function compressImage(file, o = {}) {
    const { max = 1600, maxKB = 320, square = 0, focusY = .4, enhance = true } = o;
    const bmp = await loadBitmap(file), { w, h } = srcSize(bmp); if (!w || !h) throw new Error('Unreadable image');
    const c = document.createElement('canvas'), x = c.getContext('2d');
    let sx = 0, sy = 0, sw = w, sh = h;
    if (square) { const side = Math.min(w, h); sw = sh = side; sx = (w - side) / 2; sy = (h - side) * focusY; c.width = c.height = Math.min(square, side); }
    else { const k = Math.min(1, max / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); }
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);          // PNG transparency would otherwise turn black
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (enhance && 'filter' in x) x.filter = 'contrast(1.04) saturate(1.08) brightness(1.02)';
    x.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    let q = .88, blob;
    do { blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); q -= .06; } while (blob && blob.size > maxKB * 1024 && q > .45);
    if (!blob) throw new Error('Could not encode image');
    return blob;
  }
  const makeImages = async file => ({ full: await compressImage(file, { max: 1600, maxKB: 320 }), thumb: await compressImage(file, { square: 360, maxKB: 45 }) });
  /* Blobs are stored as bytes + type: IndexedDB Blob storage is unreliable on some iPhones */
  const packBlob = async b => (b instanceof Blob ? { type: b.type || 'image/jpeg', buf: await b.arrayBuffer() } : b);
  const unpackBlob = v => (v && v.buf ? new Blob([v.buf], { type: v.type || 'image/jpeg' }) : v);

  /* ---- files ---- */
  function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000); }
  const csvText = rows => rows.map(r => r.map(v => { v = v ?? ''; v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n');
  const normTag = t => String(t || '').trim().replace(/\s+/g, ' ').toUpperCase();

  /* ---- delegated events: modules register handlers in ACT / INP / CHG / FORM ---- */
  window.ACT = {}; window.INP = {}; window.CHG = {}; window.FORM = {};
  const dispatch = (fn, el, ev, label) => {
    try {
      const result = fn(el, ev);
      if (result && typeof result.then === 'function') result.catch(err => {
        console.error(`Farm Tracker ${label} failed`, err);
        toast(`${label} failed: ${err && err.message ? err.message : 'Please try again.'}`, 'err');
      });
    } catch (err) {
      console.error(`Farm Tracker ${label} failed`, err);
      toast(`${label} failed: ${err && err.message ? err.message : 'Please try again.'}`, 'err');
    }
  };
  document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) dispatch(ACT[el.dataset.act], el, e, el.dataset.act); });
  document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) dispatch(INP[el.dataset.inp], el, e, el.dataset.inp); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) dispatch(CHG[el.dataset.chg], el, e, el.dataset.chg); });
  document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (f && FORM[f.dataset.form]) { e.preventDefault(); dispatch(FORM[f.dataset.form], f, e, f.dataset.form); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) closeSheet(); });
  ACT.closeSheet = () => closeSheet();

  /* small UI builders */
  const pill = (txt, cls = '', ic = '') => `<span class="pill ${cls}">${ic ? `<i class="bi ${ic}"></i>` : ''}${esc(txt)}</span>`;
  const fld = (label, inner, err = '', id = '') => `<label class="fld" ${id ? `data-fld="${id}"` : ''}><span class="lb">${label}</span>${inner}<span class="err">${esc(err)}</span></label>`;
  const opts = (arr, sel, blank) => (blank ? `<option value="">${esc(blank)}</option>` : '') + arr.map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return `<option value="${esc(v)}" ${v == sel ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
  const empty = (ic, txt, btn = '') => `<div class="empty"><i class="bi ${ic}"></i><p>${esc(txt)}</p>${btn}</div>`;

  Object.assign(window, { $, $$, esc, uuid, T, reduced, today, nowIso, addDays, addMonths, diffDays, fmtDate, fmtDT, monthLabel, fmt, money, cap, debounce, sleep, toast, sheet, closeSheet, closeAllSheets, confirmBox, countUp, compressImage, makeImages, packBlob, unpackBlob, download, csvText, normTag, pill, fld, opts, empty });
})();
