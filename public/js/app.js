/* App core: navigation, landing + login, auth state, cached offline access (14 days), auto-lock, demo mode. */
(function () {
  const initialHash = location.hash;      // read before supabase-js consumes invite / recovery tokens
  const { ST } = D, V = window.V, S = window.S;
  const TITLES = { home: 'Home', animals: 'Animals', animal: 'Animal profile', add: 'Add animal', activities: 'Activities', breeding: 'Breeding and offspring', reports: 'Reports', management: 'Management profile', settings: 'Settings', sync: 'Sync Centre' };
  const DOCK = { home: 'home', animals: 'animals', animal: 'animals', add: 'add', activities: 'activities' };
  const App = {};

  /* ---------- navigation ---------- */
  App.go = (view, params = {}, o = {}) => {
    if (view === 'add' && !D.can('edit_animals')) return toast(T('noPerm'), 'warn');
    if (view === 'animal') { S.animalId = params.id; if (!o.pop) S.tab = 'overview'; }
    const swap = () => {
      S.view = view; $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + view));
      $('#vt').textContent = TITLES[view]; $$('.dk[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === DOCK[view]));
      V.render[view] && V.render[view](); scrollTo({ top: 0 });
    };
    if (!o.pop) { const h = '#/' + view + (view === 'animal' ? '/' + S.animalId : ''); if (location.hash !== h) history.pushState({ view, params }, '', h); }
    if (document.startViewTransition && !reduced()) document.startViewTransition(swap); else swap();
  };
  ACT.nav = el => { if (el.dataset.close) closeAllSheets(); App.go(el.dataset.v); };
  addEventListener('popstate', () => { if (!$('#app').hidden) { const m = location.hash.match(/^#\/(\w+)(?:\/(.+))?/); App.go(m && TITLES[m[1]] && m[1] !== 'animal' ? m[1] : (m && m[1] === 'animal' && ST.byId.has(m[2]) ? 'animal' : 'home'), m && m[2] ? { id: m[2] } : {}, { pop: true }); } });

  /* ---------- live refresh ---------- */
  let tm; const refreshView = () => { clearTimeout(tm); tm = setTimeout(async () => {
    if (!L.db || $('#app').hidden) return; await D.refresh();
    if (S.view === 'add') { /* never disturb a form in progress */ } else if (S.view === 'animals') V.animalsList(); else if (V.render[S.view]) V.render[S.view]();
    const red = D.alerts().some(a => a.lvl === 'red'); const dot = $('#dk-dot'); if (dot) dot.hidden = !red;
    if (Sync.justSynced.size) setTimeout(() => Sync.justSynced.clear(), 4500);
  }, 120); };
  addEventListener('ft:data', refreshView); addEventListener('ft:sync', () => { if (S.view === 'sync') V.render.sync(); });
  addEventListener('ft:revoked', async () => { toast('Your access to this farm was removed', 'err'); await App.logout(true); });

  /* ---------- landing ---------- */
  function paintLanding() {
    $('#l-name').textContent = T('appName'); $('#l-slogan').textContent = T('slogan'); $('#l-login').textContent = T('login'); $('#l-demo').textContent = T('demo'); $('#l-quote').textContent = '"' + T('quote') + '"';
    // UI collections are validated before rendering so a missing translation cannot
    // turn a string into a .map() crash and prevent the entire app from starting.
    const chips = Array.isArray(CFG.STR?.chips) ? CFG.STR.chips : ['Cattle', 'Goats', 'Farm records', 'Offline ready'];
    const perks = Array.isArray(CFG.STR?.perks) ? CFG.STR.perks : [];
    $('#l-chips').innerHTML = chips.map(c => `<span class="chip">${esc(c)}</span>`).join('');
    $('#l-perks').innerHTML = perks.map(([ic, b, s]) => `<div class="perk"><i class="bi ${esc(ic)}"></i><div><b>${esc(b)}</b><span>${esc(s)}</span></div></div>`).join('');
    const n = $('#l-notice'); n.hidden = Sync.configured(); { let host = ''; try { host = new URL(CFG.SUPABASE_URL).host; } catch (e) { } $('#l-proj').textContent = Sync.configured() ? 'Connected to ' + host : ''; } n.textContent = Sync.configured() ? 'Supabase client is configured. Use Test connection if sign-in or syncing is failing.' : (Sync.configError || 'Supabase is not configured. Check js/config.js and the README.');
  }
  ACT.showpw = el => { const i = $('#l-pw'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.innerHTML = `<i class="bi ${show ? 'bi-eye-slash' : 'bi-eye'}"></i>`; };
  App.showLanding = (msg) => { $('#app').hidden = true; $('#lock').hidden = true; $('#landing').hidden = false; if (msg) { $('#l-err').textContent = msg; } paintLanding(); };

  /* ---------- password hash for offline unlock ---------- */
  const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function hashPw(pw, salt) {
    salt = salt || crypto.getRandomValues(new Uint8Array(16));
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, k, 256);
    return { salt: b64(salt), hash: b64(bits) };
  }
  const checkPw = async (uid, pw) => { const r = JSON.parse(localStorage.getItem('ft_pw_' + uid) || 'null'); if (!r) return false; return (await hashPw(pw, unb64(r.salt))).hash === r.hash; };

  /* ---------- login ---------- */
  FORM.login = async f => {
    const fd = new FormData(f), email = fd.get('email').trim().toLowerCase(), pw = fd.get('password'), err = $('#l-err'); err.textContent = '';
    if (!Sync.configured()) { err.textContent = 'Supabase is not set up yet. Use demo mode for now.'; return; }
    if (!email || !pw) { err.textContent = 'Enter your email and password.'; return; }
    if (!Sync.online()) { err.textContent = 'You are offline. The first login on a device needs internet.'; return; }
    const btn = $('#l-go'); btn.disabled = true;
    try {
      const { data, error } = await Sync.sb.auth.signInWithPassword({ email, password: pw });
      if (error) {
        const bad = error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message || '');
        err.textContent = bad ? 'That email or password is not right. Use the account created under Supabase Authentication > Users, not your Supabase dashboard password.'
          : /api key|apikey/i.test(error.message || '') ? 'Invalid API key. Check the Project URL and publishable/anon key in js/config.js.'
          : /not confirmed/i.test(error.message || '') ? 'Email not confirmed. In Supabase open Authentication > Users and confirm this user.'
          : (error.message || 'Supabase sign-in failed');
        err.textContent += ` (${error.code || error.status || 'error'})`;
        return;
      }
      localStorage.setItem('ft_pw_' + data.user.id, JSON.stringify(await hashPw(pw)));
      await App.enter(data.user);
    } catch (e) {
      err.textContent = 'Could not complete sign-in: ' + (e.message || e) + '. Check the connection and Supabase project settings.';
    } finally { btn.disabled = false; }
  };
  ACT.testConnection = async el => {
    const out = $('#l-err'); if (out) out.textContent = 'Checking Supabase Auth and database…';
    const b = el; if (b) b.disabled = true;
    try { const r = await Sync.diagnose(); if (out) out.textContent = r.message; }
    finally { if (b) b.disabled = false; }
  };
  ACT.forgot = async () => {
    const email = ($('input[name=email]').value || '').trim(); if (!Sync.configured()) return toast('Supabase is not set up yet', 'warn'); if (!email) return toast('Type your email first, then tap Forgot password', 'warn');
    try { const { error } = await Sync.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error) return toast('Password reset failed: ' + error.message, 'err'); toast('If that email has an account, a reset link is on its way.'); }
    catch (e) { toast('Password reset failed: ' + (e.message || e), 'err'); }
  };
  ACT.demo = () => App.startDemo();

  /* enter the app for a signed-in user */
  App.enter = async (user, cached) => {
    let m = null, last = JSON.parse(localStorage.getItem('ft_last') || 'null');
    if (!cached && Sync.online()) {
      try {
        const { data, error } = await Sync.sb.from('farm_members').select('*').eq('user_id', user.id).eq('is_active', true).limit(1); if (error) throw error; m = data[0] || null;
        if (!m) return App.setupFarm(user);
      } catch (e) { if (!last || last.userId !== user.id) { App.showLanding('Could not reach the server. Try again.'); return; } }
    }
    if (!m && last && last.userId === user.id) m = { farm_id: last.farmId, role: last.role, perms: last.perms };
    if (!m) return App.showLanding('Log in with internet at least once on this device.');
    L.demo = false; L.farmId = m.farm_id; L.user = { id: user.id, email: user.email }; D.setAccess(m.role, m.perms);
    localStorage.removeItem('ft_demo'); localStorage.setItem('ft_last', JSON.stringify({ farmId: m.farm_id, userId: user.id, email: user.email, role: m.role, perms: m.perms }));
    if (!cached && Sync.online()) localStorage.setItem('ft_verified', nowIso());
    await L.open('farm_' + L.farmId); await App.boot();
    if (/type=(invite|recovery)/.test(initialHash) && !App.pwAsked) { App.pwAsked = true; App.setPassword(); }
  };
  App.setupFarm = user => {
    sheet(`<p class="muted">You are signed in but not part of a farm yet. Create your farm to become its owner. If you were invited, ask the owner to send the invitation again.</p>
      <form data-form="newfarm">${fld('Farm name', '<input type="text" name="name" required>')}<div class="row end gap"><button type="button" class="btn ghost" data-act="logout">Log out</button><button class="btn primary" type="submit">Create farm</button></div></form>`, { title: 'Set up your farm' });
    FORM.newfarm = async f => { const { data, error } = await Sync.sb.rpc('create_farm', { p_name: new FormData(f).get('name').trim() }); if (error) return toast(error.message, 'err'); closeAllSheets(); await App.enter(user); };
  };
  App.setPassword = () => {
    sheet(`<form data-form="setpw">${fld('New password (at least 8 characters)', '<input type="password" name="pw" minlength="8" required autocomplete="new-password">')}<div class="row end gap"><button class="btn primary" type="submit">Save password</button></div></form>`, { title: 'Choose your password' });
    FORM.setpw = async f => { const pw = new FormData(f).get('pw'); const { error } = await Sync.sb.auth.updateUser({ password: pw }); if (error) return toast(error.message, 'err'); localStorage.setItem('ft_pw_' + L.user.id, JSON.stringify(await hashPw(pw))); closeAllSheets(); toast('Password saved'); history.replaceState(null, '', location.pathname); };
  };

  /* ---------- demo ---------- */
  App.startDemo = async () => {
    L.demo = true; L.farmId = 'demo'; L.user = { id: 'demo', email: 'demo@farm.local' }; D.setAccess('owner', {}); localStorage.setItem('ft_demo', '1');
    await L.open('demo'); if (!(await L.meta('seeded', false))) await D.seedDemo(); await App.boot();
  };

  /* ---------- boot ---------- */
  App.boot = async () => {
    $('#landing').hidden = true; $('#lock').hidden = true; $('#app').hidden = false; $('#demotag').hidden = !L.demo;
    $('#net').className = 'net ' + (L.demo ? 'offline' : 'online'); if (L.demo) $('#net').title = 'Demo mode. Nothing leaves this device';
    await D.refresh();
    if (!L.demo) { Sync.start(); if (!ST.animals.length && Sync.online()) { $('#v-home').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; $('#v-home').classList.add('on'); await Promise.race([Sync.syncNow(true), sleep(7000)]); await D.refresh(); } }
    else $('#net').setAttribute('aria-label', T('demoNote'));
    const m = location.hash.match(/^#\/(\w+)(?:\/(.+))?/), v = m && TITLES[m[1]] && !['add', 'animal'].includes(m[1]) ? m[1] : 'home';
    App.go(v, {}, { pop: true }); App.armLock(); A.notify(); toast(L.demo ? T('demoNote') : 'Welcome to ' + D.farmName(), 'ok');
  };

  /* ---------- log out ---------- */
  App.logout = async skip => {
    if (!skip && !L.demo && L.db) {
      const c = await Sync.counts(), n = c.pending + c.held + c.error;
      if (!(await confirmBox({ title: 'Log out?', text: (n ? `${n} change${n > 1 ? 's are' : ' is'} not synced yet. They stay safe on this device and upload after you log in again. ` : '') + (Sync.online() ? '' : 'You are offline, so you need internet to log in again. ') + 'Continue?', ok: 'Log out', danger: true }))) return;
    }
    clearTimeout(App.lockT); closeAllSheets();
    if (L.demo) { localStorage.removeItem('ft_demo'); } else { try { await Sync.sb.auth.signOut(); } catch (e) { } localStorage.removeItem('ft_last'); if (L.user) localStorage.removeItem('ft_pw_' + L.user.id); }
    L.farmId = null; L.user = null; App.showLanding();
  };
  ACT.logout = () => App.logout();

  /* ---------- auto-lock and cached-access expiry ---------- */
  const accessExpired = () => { const v = localStorage.getItem('ft_verified'); return !L.demo && v && Date.now() - new Date(v).getTime() > CFG.ACCESS_DAYS * 864e5; };
  App.armLock = () => {
    if (L.demo) return; const min = D.settings().lockMinutes || CFG.LOCK_MINUTES;
    const reset = () => { clearTimeout(App.lockT); App.lockT = setTimeout(() => App.lock(), min * 60000); };
    if (!App.lockBound) { ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, () => { if ($('#lock').hidden && !$('#app').hidden) App.armLock(); }, { passive: true })); App.lockBound = true; }
    reset();
  };
  ACT.lockNow = () => { closeAllSheets(); App.lock(); };
  App.lock = msg => {
    if (L.demo || $('#app').hidden) return; const el = $('#lock'), exp = accessExpired();
    el.hidden = false; el.innerHTML = `<div class="logincard"><div class="logo" style="margin-top:0"><i class="bi bi-lock-fill" style="color:#FFFBF4;font-size:1.6rem"></i></div><h2 style="text-align:center">Locked</h2><p class="muted" style="text-align:center">${esc(msg || (exp ? `For safety, offline access expires after ${CFG.ACCESS_DAYS} days. Connect to the internet and log in again.` : 'Enter your password to continue.'))}<br><b>${esc(L.user && L.user.email || '')}</b></p>
      <form data-form="unlock">${fld('Password', '<input type="password" name="pw" autocomplete="current-password" required>', '', 'pw')}<button class="btn primary block" type="submit">Unlock</button></form><button class="btn ghost block mt" data-act="logout">Log out</button></div>`;
    const i = $('input', el); i && i.focus();
  };
  FORM.unlock = async f => {
    const pw = new FormData(f).get('pw'), er = $('.err', f); er.textContent = ''; let ok = false;
    if (Sync.online() && Sync.sb) { const { data, error } = await Sync.sb.auth.signInWithPassword({ email: L.user.email, password: pw }); ok = !error; if (ok) { localStorage.setItem('ft_verified', nowIso()); localStorage.setItem('ft_pw_' + L.user.id, JSON.stringify(await hashPw(pw))); } else if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) { er.textContent = 'That password is not right.'; return; } }
    if (!ok) { if (accessExpired()) { er.textContent = 'Offline access has expired. Connect to the internet to unlock.'; return; } ok = await checkPw(L.user.id, pw); if (!ok) { er.textContent = 'That password is not right.'; return; } }
    $('#lock').hidden = true; $('#lock').innerHTML = ''; App.armLock(); Sync.syncNow();
  };

  /* ---------- start ---------- */
  App.start = async () => {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });
    Sync.init(); paintLanding();
    try {
      if (localStorage.getItem('ft_demo')) return await App.startDemo();
      const last = JSON.parse(localStorage.getItem('ft_last') || 'null');
      if (Sync.sb) {
        let session = null; try { const r = await Promise.race([Sync.sb.auth.getSession(), sleep(4000).then(() => ({ data: {} }))]); session = r.data && r.data.session; } catch (e) { }
        if (session) return await App.enter(session.user, !Sync.online());
        if (last && !Sync.online()) { if (accessExpired()) return App.showLanding('Offline access expired. Connect to the internet and log in.'); L.user = { id: last.userId, email: last.email }; await App.enter({ id: last.userId, email: last.email }, true); return App.lock(); }
      }
      App.showLanding();
    } catch (e) { console.error(e); App.showLanding(); }
  };
  window.App = App;
  document.addEventListener('DOMContentLoaded', App.start);
  if (document.readyState !== 'loading') App.start();
})();
