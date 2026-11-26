/* Manager: Management profile (farm, owner, vet, staff), Settings, Reports hub, Sync Centre, More sheet. */
(function () {
  const { ST } = D, V = window.V;
  const PERMS = [['edit_animals', 'Register and edit animals'], ['record_health', 'Record vaccinations, treatments and activities'], ['register_births', 'Register births and breeding'], ['view_reports', 'View reports'], ['export', 'Export farm data']];
  const initials = n => (n || '?').split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const tel = p => p ? `<a href="tel:${esc(p.replace(/\s+/g, ''))}">${esc(p)}</a>` : '-';
  const mail = e => e ? `<a href="mailto:${esc(e)}">${esc(e)}</a>` : '-';
  const M = { staff: [] };

  /* ---------- MANAGEMENT PROFILE ---------- */
  V.render.management = async () => {
    const root = $('#v-management'), f = ST.farm || {}, o = f.owner || {}, v = f.vet || {}, owner = D.can('settings');
    if (owner && !L.demo && Sync.sb && Sync.online()) await M.loadStaff(); else if (L.demo) M.staff = [{ display_name: 'Sample Worker', email: 'worker@example.com', role: 'worker', is_active: true, perms: { edit_animals: true, record_health: true } }, { display_name: 'Dr. Sample Vet', email: 'vet@example.com', role: 'vet', is_active: true, perms: {} }]; else M.staff = await L.meta('staff', []);
    root.innerHTML = `<div class="head rise"><h2 style="margin:0">Management profile</h2>${owner ? `<button class="btn ghost small" data-act="farmEdit"><i class="bi bi-pencil"></i>Edit</button>` : ''}</div>
      <div class="card rise" style="--i:1"><h3>${esc(f.name || 'Your farm')}</h3>
        <p class="muted"><i class="bi bi-geo-alt"></i> ${esc(f.location || 'Location not set')}${f.contact ? '&nbsp;&nbsp;' + tel(f.contact) : ''}${f.established ? `&nbsp;&nbsp;Established ${fmtDate(f.established)}` : ''}</p>
        ${f.description ? `<p>${esc(f.description)}</p>` : ''}
        <div class="cols"><div><b>Goals</b><p>${esc(f.goals || 'Not set')}</p></div><div><b>Achievements</b><p>${esc(f.achievements || 'Not set')}</p></div></div></div>
      <details class="card rise" style="--i:2"><summary><span class="row gap" style="display:inline-flex"><span class="avatar" style="width:40px;height:40px">${esc(initials(o.name))}</span><b>Farm owner</b></span></summary><div class="kv mt"><div><small>Name</small>${esc(o.name || '-')}</div><div><small>Occupation</small>${esc(o.occupation || '-')}</div><div><small>Contact</small>${tel(o.phone)}</div><div><small>Email</small>${mail(o.email)}</div></div></details>
      <details class="card rise" style="--i:3"><summary><span class="row gap" style="display:inline-flex"><span class="avatar" style="width:40px;height:40px;background:var(--purple)">${esc(initials(v.name))}</span><b>Veterinary officer</b></span></summary><div class="kv mt"><div><small>Name</small>${esc(v.name || '-')}</div><div><small>Qualification</small>${esc(v.qualification || '-')}</div><div><small>Contact</small>${tel(v.phone)}</div><div><small>Email</small>${mail(v.email)}</div></div></details>
      <div class="card rise" style="--i:4"><div class="row between"><h3 style="margin:0">Staff and permissions</h3>${owner ? `<button class="btn accent small" data-act="staffInvite"><i class="bi bi-person-plus"></i>Invite</button>` : ''}</div>
        ${L.demo ? '<p class="muted sm">Demo staff shown. Real staff accounts need a Supabase project.</p>' : ''}
        ${M.staff.length ? M.staff.map((s, i) => `<div class="item" ${owner && s.role !== 'owner' ? `data-act="staffEdit" data-i="${i}"` : 'style="cursor:default"'}><span class="avatar" style="width:38px;height:38px;font-size:.85rem">${esc(initials(s.display_name || s.email))}</span><span class="tx"><b>${esc(s.display_name || s.email)}</b><span>${esc(s.email || '')}</span></span>${pill(cap(s.role), s.role === 'owner' ? 'purple' : '')}${s.is_active ? '' : pill('Deactivated', 'red')}</div>`).join('') : '<p class="muted">No staff yet. You are the owner. Invite workers or your veterinary officer by email.</p>'}</div>
      <div class="card"><h3>Your access</h3><p class="muted">Signed in as <b>${esc(L.user && L.user.email || 'demo user')}</b>, role <b>${cap(D.role)}</b>.${D.role === 'worker' ? ' You can ' + PERMS.filter(p => D.perms[p[0]]).map(p => p[1].toLowerCase()).join(', ') + '.' : ''}</p></div>`;
  };
  M.loadStaff = async () => { try { const { data, error } = await Sync.sb.from('farm_members').select('*').eq('farm_id', L.farmId).order('created_at'); if (error) throw error; M.staff = data; await L.setMeta('staff', data); } catch (e) { M.staff = await L.meta('staff', []); } };
  ACT.farmEdit = () => {
    const f = ST.farm || {}, o = f.owner || {}, v = f.vet || {}, i = (n, val, t = 'text') => `<input type="${t}" name="${n}" value="${esc(val || '')}">`;
    sheet(`<form data-form="farm">${fld('Farm name', `<input type="text" name="name" value="${esc(f.name || '')}" required>`)}
      <div class="two">${fld('Place', i('location', f.location))}${fld('Contact phone', i('contact', f.contact, 'tel'))}</div>
      ${fld('Established', i('established', f.established, 'date'))}${fld('Description', `<textarea name="description">${esc(f.description || '')}</textarea>`)}
      ${fld('Goals', `<textarea name="goals">${esc(f.goals || '')}</textarea>`)}${fld('Achievements', `<textarea name="achievements">${esc(f.achievements || '')}</textarea>`)}
      <h3>Owner</h3><div class="two">${fld('Name', i('o_name', o.name))}${fld('Occupation', i('o_occ', o.occupation))}</div><div class="two">${fld('Phone', i('o_phone', o.phone, 'tel'))}${fld('Email', i('o_email', o.email, 'email'))}</div>
      <h3>Veterinary officer</h3><div class="two">${fld('Name', i('v_name', v.name))}${fld('Qualification', i('v_qual', v.qualification))}</div><div class="two">${fld('Phone', i('v_phone', v.phone, 'tel'))}${fld('Email', i('v_email', v.email, 'email'))}</div>
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`, { title: 'Edit farm profile', wide: true });
  };
  FORM.farm = async f => {
    const g = k => new FormData(f).get(k).trim();
    await D.saveFarm({ name: g('name'), location: g('location'), contact: g('contact'), established: g('established') || null, description: g('description'), goals: g('goals'), achievements: g('achievements'), owner: { name: g('o_name'), occupation: g('o_occ'), phone: g('o_phone'), email: g('o_email') }, vet: { name: g('v_name'), qualification: g('v_qual'), phone: g('v_phone'), email: g('v_email') } });
    closeSheet(); toast(T('saved'));
  };

  /* staff: online only, enforced by RLS and an Edge Function */
  const permSwitches = p => PERMS.map(([k, l]) => `<label class="switch"><input type="checkbox" name="p_${k}" ${p && p[k] ? 'checked' : ''}>${l}</label>`).join('');
  ACT.staffInvite = () => {
    if (L.demo || !Sync.sb) return toast('Staff accounts need a Supabase project. See the README.', 'warn'); if (!Sync.online()) return toast('Go online to invite staff', 'warn');
    sheet(`<form data-form="invite">${fld('Email', '<input type="email" name="email" required>')}${fld('Name', '<input type="text" name="name" required>')}
      ${fld('Role', `<select name="role" data-chg="roleSel">${opts([['worker', 'Worker (choose permissions)'], ['vet', 'Veterinary officer']], 'worker')}</select>`)}
      <div id="perm-box"><b>What can this worker do?</b><div class="mb">${permSwitches({ record_health: true })}</div></div>
      <p class="muted sm">They receive an email to set a password. Owner-only actions (archiving animals, staff, settings) are never available to workers.</p>
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Send invitation</button></div></form>`, { title: 'Invite a team member' });
  };
  CHG.roleSel = el => { $('#perm-box').hidden = el.value === 'vet'; };
  FORM.invite = async f => {
    const fd = new FormData(f), perms = {}; PERMS.forEach(([k]) => { perms[k] = !!fd.get('p_' + k); }); const btn = $('button[type=submit]', f); btn.disabled = true;
    const { data, error } = await Sync.sb.functions.invoke('invite-staff', { body: { farm_id: L.farmId, email: fd.get('email').trim(), name: fd.get('name').trim(), role: fd.get('role'), perms, redirectTo: location.origin + location.pathname } });
    btn.disabled = false; if (error || (data && data.error)) return toast('Could not invite: ' + ((data && data.error) || error.message), 'err');
    closeSheet(); toast('Invitation sent'); V.render.management();
  };
  ACT.staffEdit = el => {
    const s = M.staff[+el.dataset.i]; if (!s || L.demo) return toast('Demo staff cannot be edited', 'warn');
    sheet(`<form data-form="staff" data-id="${s.id}"><p><b>${esc(s.display_name || s.email)}</b><br><span class="muted">${esc(s.email)}</span></p>
      ${fld('Role', `<select name="role" data-chg="roleSel">${opts([['worker', 'Worker'], ['vet', 'Veterinary officer']], s.role)}</select>`)}
      <div id="perm-box" ${s.role === 'vet' ? 'hidden' : ''}>${permSwitches(s.perms)}</div><label class="switch"><input type="checkbox" name="active" ${s.is_active ? 'checked' : ''}>Account active</label>
      <p class="muted sm">Changes reach a worker's phone when it next connects. A deactivated worker loses access at their next sync, or when cached access expires after ${CFG.ACCESS_DAYS} days.</p>
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`, { title: 'Team member' });
  };
  FORM.staff = async f => {
    const fd = new FormData(f), perms = {}; PERMS.forEach(([k]) => { perms[k] = !!fd.get('p_' + k); });
    const { error } = await Sync.sb.from('farm_members').update({ role: fd.get('role'), perms, is_active: !!fd.get('active') }).eq('id', f.dataset.id);
    if (error) return toast('Could not save: ' + error.message, 'err'); closeSheet(); toast(T('saved')); V.render.management();
  };

  /* ---------- SETTINGS ---------- */
  V.render.settings = () => {
    const s = D.settings(), root = $('#v-settings'), own = D.can('settings'), dis = own ? '' : 'disabled', n = (k, v, mn = 0) => `<input type="number" name="${k}" min="${mn}" value="${v}" ${dis}>`;
    root.innerHTML = `<div class="head rise"><h2 style="margin:0">Settings</h2></div>${own ? '' : '<div class="notice">Only the farm owner can change these settings.</div>'}
      <form data-form="settings" class="rise" style="--i:1">
      <div class="card"><h3>Age classes (months)</h3><p class="muted sm">Classes are calculated from date of birth using these thresholds.</p>
        <div class="two">${fld('Cattle: calf until', n('c_calf', s.thresholds.cattle.calf, 1))}${fld('Cattle: heifer until (or first calving)', n('c_heifer', s.thresholds.cattle.heiferUntil, 12))}</div>
        <div class="two">${fld('Goats: kid until', n('g_kid', s.thresholds.goat.kid, 1))}${fld('Goats: doeling/buckling until', n('g_doe', s.thresholds.goat.doeling, 6))}</div></div>
      <div class="card"><h3>Gestation (days)</h3><div class="two">${fld('Cattle', n('gs_c', s.gestation.cattle, 100))}${fld('Goats', n('gs_g', s.gestation.goat, 100))}</div></div>
      <div class="card"><h3>Reminders (days)</h3><div class="two">${fld('Show vaccinations due within', n('r_vacc', s.reminders.vaccDays))}${fld('Show deliveries due within', n('r_del', s.reminders.deliveryDays))}</div><div class="two">${fld('Show withdrawals ending within', n('r_wd', s.reminders.withdrawalDays))}${fld('Warn if unsynced for (hours)', n('r_sync', s.reminders.pendingSyncHours, 1))}</div>
        <label class="switch"><input type="checkbox" name="notify" ${s.notify ? 'checked' : ''} ${dis} data-chg="notifyAsk">Also show a daily phone notification where supported</label><p class="muted sm">In-app reminders always work. Notifications are a bonus and are not available on every device.</p></div>
      <div class="card"><h3>Breeds</h3>${['cattle', 'goat'].map(sp => `<p><b>${CFG.species[sp].label}:</b> ${s.breeds[sp].map(esc).join(', ')}</p>${own ? `<div class="row gap mb"><input type="text" name="nb_${sp}" placeholder="Add a ${CFG.species[sp].one.toLowerCase()} breed"></div>` : ''}`).join('')}</div>
      <div class="card"><h3>Security</h3>${fld('Auto-lock after (minutes of no use)', n('lock', s.lockMinutes, 1))}</div>
      ${own ? '<div class="row end mb"><button class="btn primary" type="submit">Save settings</button></div>' : ''}</form>
      <div class="card"><h3>Data on this device</h3><p class="muted sm">Everything works from this device's own database, so these work offline.</p>
        <div class="row gap wrap"><button class="btn ghost small" data-act="backup"><i class="bi bi-download"></i>Download backup</button><button class="btn ghost small" data-act="impOpen"><i class="bi bi-upload"></i>Import herd</button>${own && !L.demo ? '<button class="btn danger small" data-act="wipe"><i class="bi bi-trash"></i>Remove local data</button>' : ''}${L.demo ? '<button class="btn danger small" data-act="demoReset"><i class="bi bi-arrow-counterclockwise"></i>Reset demo data</button>' : ''}</div></div>
      <p class="muted sm">Farm Tracker ${CFG.VERSION}. Language: English. Currency: ${CFG.CURRENCY}. Time zone: East Africa Time.</p>`;
  };
  CHG.notifyAsk = async el => { if (el.checked && 'Notification' in window && Notification.permission === 'default') { const r = await Notification.requestPermission(); if (r !== 'granted') { el.checked = false; toast('Notifications were not allowed on this device', 'warn'); } } };
  FORM.settings = async f => {
    if (!D.need('settings')) return; const fd = new FormData(f), v = k => +fd.get(k), s = D.settings();
    const nb = { cattle: [...s.breeds.cattle], goat: [...s.breeds.goat] };
    ['cattle', 'goat'].forEach(sp => { const x = (fd.get('nb_' + sp) || '').trim(); if (x && !nb[sp].some(b => b.toLowerCase() === x.toLowerCase())) nb[sp].push(x); });
    if (v('c_heifer') <= v('c_calf') || v('g_doe') <= v('g_kid')) return toast('The later threshold must be bigger than the earlier one', 'warn');
    await D.saveSettings({ thresholds: { cattle: { calf: v('c_calf'), heiferUntil: v('c_heifer') }, goat: { kid: v('g_kid'), doeling: v('g_doe') } }, gestation: { cattle: v('gs_c'), goat: v('gs_g') }, reminders: { vaccDays: v('r_vacc'), deliveryDays: v('r_del'), withdrawalDays: v('r_wd'), pendingSyncHours: v('r_sync') }, breeds: nb, lockMinutes: v('lock'), notify: !!fd.get('notify') });
    toast(T('saved')); V.render.settings(); App.armLock();
  };
  ACT.backup = () => A.exportAll();
  ACT.wipe = async () => {
    const c = await Sync.counts(); if (c.pending || c.held || c.error || c.conflicts) return toast('Some changes are not synced yet. Sync them first so nothing is lost.', 'warn');
    if (await confirmBox({ title: 'Remove local data?', text: 'This deletes the copy stored on this device and logs you out. Your cloud data is not affected. You can download a backup first.', ok: 'Remove', danger: true })) { await L.wipe(); await App.logout(true); }
  };
  ACT.demoReset = async () => { if (await confirmBox({ title: 'Reset demo data?', text: 'Your demo changes are removed and the sample herd is restored.', ok: 'Reset', danger: true })) { await L.wipe(); await App.startDemo(); } };

  /* ---------- REPORTS hub ---------- */
  V.render.reports = () => {
    const ok = D.can('view_reports');
    $('#v-reports').innerHTML = `<div class="head rise"><h2 style="margin:0">Reports</h2></div>${ok ? '' : `<div class="notice">${T('noPerm')}</div>`}
      <div class="grid rise" style="--i:1">${Object.entries(A.REPORTS).map(([id, r]) => `<button class="prow" data-act="report" data-id="${id}" ${ok ? '' : 'disabled'}><span class="thumb" style="color:var(--purple)"><i class="bi ${r.ic}"></i></span><div class="tx"><b>${r.title}</b><span style="white-space:normal">${r.desc}</span></div></button>`).join('')}
        <button class="prow" data-act="reportAnimal" ${ok ? '' : 'disabled'}><span class="thumb" style="color:var(--purple)"><i class="bi bi-file-earmark-person"></i></span><div class="tx"><b>Individual animal report</b><span style="white-space:normal">Complete profile and history of one animal.</span></div></button></div>
      <p class="muted sm mt">Reports are built from the records on this device, so they work offline. Export as PDF, Excel or CSV.</p>`;
  };
  ACT.report = el => { if (D.need('view_reports')) A.openReport(el.dataset.id); };
  ACT.reportAnimal = () => sheet(`<div class="search toolbar"><input type="search" placeholder="Type an ear tag" data-inp="repFind" autocomplete="off" aria-label="Ear tag"></div><div id="rf-out"></div>`, { title: 'Choose an animal' });
  INP.repFind = el => { const r = D.find(el.value); $('#rf-out').innerHTML = r.map(a => `<button class="item" data-act="repPick" data-id="${a.id}"><span class="ico ink"><i class="bi bi-tag"></i></span><span class="tx"><b>${esc(a.tag_number)}</b><span>${esc(a.breed)}, ${cap(a.sex)}</span></span></button>`).join(''); };
  ACT.repPick = el => { closeSheet(); A.animalReport(el.dataset.id); };

  /* ---------- SYNC CENTRE ---------- */
  const fv = (k, v) => v === null || v === undefined || v === '' ? 'empty' : (k === 'mother_id' || k === 'father_id') ? D.tagLabel(v) : (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v));
  V.render.sync = async () => {
    const root = $('#v-sync'), c = await Sync.counts(), ops = await L.db.outbox.orderBy('seq').toArray(), cfs = await L.db.conflicts.toArray(), last = await L.meta('last_sync', null);
    const label = { online: ['All changes saved', 'green'], syncing: ['Synchronising', 'amber'], offline: ['Offline. Working on this device', 'amber'], error: ['Needs attention', 'red'] }[Sync.state] || ['Local mode', 'amber'];
    root.innerHTML = `<div class="head rise"><h2 style="margin:0">Sync Centre</h2><button class="btn accent small" data-act="forceSync" ${L.demo ? 'disabled' : ''}><i class="bi bi-arrow-repeat"></i>Force sync</button></div>
      ${L.demo ? `<div class="notice">${T('demoNote')} Nothing syncs in demo mode.</div>` : ''}
      <div class="kpis"><div class="kpi rise" style="--i:1"><div class="l">Status</div>${pill(label[0], label[1])}<div class="l mt">Last sync: ${last ? fmtDT(last) : 'never'}</div></div>
        <div class="kpi rise" style="--i:2"><div class="n">${c.pending}</div><div class="l">Waiting to upload</div></div>
        <div class="kpi rise" style="--i:3"><div class="n ${c.conflicts ? 'red' : ''}">${c.conflicts}</div><div class="l">Conflicts</div></div>
        <div class="kpi rise" style="--i:4"><div class="n ${c.error ? 'red' : ''}">${c.error}</div><div class="l">Rejected changes</div></div></div>
      ${c.photos ? `<p class="muted sm">${c.photos} photo${c.photos > 1 ? 's' : ''} waiting to upload. Photos never block records.</p>` : ''}
      ${cfs.length ? `<div class="card"><h3>Conflicts to resolve</h3>${cfs.map(cf => M.conflictHtml(cf)).join('')}</div>` : ''}
      <div class="card"><h3>Pending and rejected changes</h3>${ops.length ? ops.map(o => `<div class="item" style="cursor:default"><span class="ico ${o.status === 'error' ? 'red' : o.status === 'held' ? 'amber' : 'ink'}"><i class="bi ${o.status === 'error' ? 'bi-x-circle' : o.status === 'held' ? 'bi-pause-circle' : 'bi-cloud-arrow-up'}"></i></span><span class="tx"><b>${o.kind === 'insert' ? 'New' : 'Edit'} ${o.tbl.replace(/_/g, ' ')}</b><span>${fmtDT(o.ts)}${o.error ? ', ' + esc(o.error) : ''}</span></span>${o.status === 'error' ? `<button class="btn small ghost" data-act="opRetry" data-seq="${o.seq}">Retry</button><button class="btn small danger" data-act="opDiscard" data-seq="${o.seq}">Discard</button>` : pill(o.status === 'held' ? 'Held' : 'Pending', o.status === 'held' ? 'amber' : '')}</div>`).join('') : '<p class="muted">Nothing is waiting. All changes are saved.</p>'}</div>
      <div class="card"><h3>History</h3>${Sync.log.length ? Sync.log.slice(0, 25).map(x => `<div class="item" style="cursor:default"><span class="tx"><b style="font-weight:600">${esc(x.msg)}</b><span>${fmtDT(x.ts)}</span></span></div>`).join('') : '<p class="muted">No sync activity yet.</p>'}</div>`;
  };
  M.conflictHtml = c => {
    if (c.kind === 'dup_tag') { const ex = c.theirs || {}; return `<div class="conf" data-cf="${c.id}"><b>Duplicate ear tag ${esc(c.mine.tag_number)}</b><p class="muted sm">Another device already registered an active animal with this tag (${esc(ex.breed || '')}, ${esc(ex.sex || '')}). Your record is held back.</p>
      <div class="row gap wrap"><input type="text" id="rt-${c.id}" placeholder="New ear tag" style="max-width:180px"><button class="btn small primary" data-act="cfRetag" data-id="${c.id}">Use this tag instead</button><button class="btn small danger" data-act="cfDiscard" data-id="${c.id}">Same animal, discard mine</button></div></div>`; }
    return `<div class="conf" data-cf="${c.id}"><b>${cap(c.tbl.replace(/_/g, ' ').replace(/s$/, ''))} changed on two devices</b>
      ${c.fields.map(k => { const sens = CFG.sensitive.includes(k); return `<div class="mt"><b>${esc(k.replace(/_/g, ' '))}</b> ${sens ? pill('Sensitive. Choose deliberately', 'amber', 'bi-shield-exclamation') : ''}<div class="choice"><label><input type="radio" name="cf_${c.id}_${k}" value="mine">Mine: ${esc(fv(k, c.mine[k] !== undefined ? c.mine[k] : null))}</label><label><input type="radio" name="cf_${c.id}_${k}" value="theirs">Theirs: ${esc(fv(k, c.theirs[k]))}</label></div></div>`; }).join('')}
      <button class="btn small primary mt" data-act="cfApply" data-id="${c.id}">Apply my choices</button></div>`;
  };
  ACT.forceSync = async () => { toast('Synchronising'); await Sync.syncNow(true); V.render.sync(); };
  ACT.opRetry = async el => { const o = await L.db.outbox.get(+el.dataset.seq); if (o) { await Sync.retry(o); setTimeout(() => V.render.sync(), 600); } };
  ACT.opDiscard = async el => { const o = await L.db.outbox.get(+el.dataset.seq); if (o && await confirmBox({ title: 'Discard this change?', text: 'Your local copy goes back to what the cloud has. This cannot be undone.', ok: 'Discard', danger: true })) { await Sync.discard(o); await D.refresh(); V.render.sync(); } };
  ACT.cfRetag = async el => { await Sync.resolve(el.dataset.id, { action: 'retag', tag: $('#rt-' + el.dataset.id).value }); await D.refresh(); V.render.sync(); };
  ACT.cfDiscard = async el => { if (await confirmBox({ title: 'Discard your record?', text: 'The animal you registered on this device is removed, together with its activities. Use this only if it is the same animal as the one already in the cloud.', ok: 'Discard mine', danger: true })) { await Sync.resolve(el.dataset.id, { action: 'discard' }); await D.refresh(); V.render.sync(); } };
  ACT.cfApply = async el => {
    const id = el.dataset.id, c = await L.db.conflicts.get(id), choice = {};
    for (const k of c.fields) { const r = $(`input[name="cf_${id}_${k}"]:checked`); if (!r) return toast(`Choose a version for "${k.replace(/_/g, ' ')}"`, 'warn'); choice[k] = r.value; }
    await Sync.resolve(id, choice); await D.refresh(); V.render.sync(); toast('Conflict resolved');
  };

  /* ---------- MORE sheet ---------- */
  ACT.more = async () => {
    const c = L.demo ? { conflicts: 0, error: 0 } : await Sync.counts(), items = [['breeding', 'bi-heart-pulse', T('breeding')], ['reports', 'bi-file-earmark-bar-graph', T('reports')], ['management', 'bi-person-badge', T('management')], ['settings', 'bi-gear', T('settings')], ['sync', 'bi-arrow-repeat', T('sync')]];
    sheet(`<div class="typegrid">${items.map(([v, ic, l]) => `<button data-act="nav" data-v="${v}" data-close="1"><i class="bi ${ic}"></i>${l}${v === 'sync' && (c.conflicts || c.error) ? pill(String(c.conflicts + c.error), 'red') : ''}</button>`).join('')}<button data-act="lockNow"><i class="bi bi-lock"></i>Lock now</button></div>`, { title: 'More' });
  };

  window.M = M;
})();
