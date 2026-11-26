/* Service layer. Screens never touch the database directly: they read the in-memory snapshot D.ST
   (refreshed after every write or sync) and call the services below. */
(function () {
  const ST = { farm: null, animals: [], acts: [], aa: [], br: [], th: [], byId: new Map(), actById: new Map(), aaByAnimal: new Map(), aaByAct: new Map(), calved: new Set(), set: null, syncInfo: { oldest: null, conflicts: 0, errors: 0 } };
  const VET = ['view', 'edit_animals', 'record_health', 'register_births', 'view_reports', 'export'];
  const D = { ST, role: 'owner', perms: {} };
  const live = r => !r.deleted_at;
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };

  /* ---------- permissions (the database enforces the same rules with RLS) ---------- */
  D.setAccess = (role, perms) => { D.role = role; D.perms = perms || {}; };
  D.can = p => L.demo || D.role === 'owner' || (D.role === 'vet' && VET.includes(p)) || (D.role === 'worker' && (p === 'view' || !!D.perms[p]));
  D.need = p => { if (D.can(p)) return true; toast(T('noPerm'), 'warn'); return false; };

  /* ---------- snapshot ---------- */
  D.refresh = async () => {
    const db = L.db; if (!db) return;
    const [farms, an, ac, aa, br, th, ops, cf] = await Promise.all([db.farms.toArray(), db.animals.toArray(), db.activities.toArray(), db.activity_animals.toArray(), db.breeding_records.toArray(), db.tag_history.toArray(), db.outbox.toArray(), db.conflicts.count()]);
    ST.farm = farms.find(f => f.id === L.farmId) || farms[0] || null;
    ST.animals = an.filter(live); ST.acts = ac.filter(live); ST.aa = aa.filter(live); ST.br = br.filter(live); ST.th = th.filter(live);
    ST.byId = new Map(ST.animals.map(a => [a.id, a])); ST.actById = new Map(ST.acts.map(a => [a.id, a]));
    ST.aaByAnimal = new Map(); ST.aaByAct = new Map(); ST.aa.forEach(x => { push(ST.aaByAnimal, x.animal_id, x); push(ST.aaByAct, x.activity_id, x); });
    ST.calved = new Set(); ST.animals.forEach(a => { if (a.mother_id) ST.calved.add(a.mother_id); });
    ST.br.forEach(b => { if (b.kind === 'birth' && b.mother_id) ST.calved.add(b.mother_id); });
    const s = (ST.farm && ST.farm.settings) || {}, mm = (o, k, d) => Object.assign({}, d, o && o[k]);
    ST.set = {
      thresholds: { cattle: mm(s.thresholds, 'cattle', CFG.thresholds.cattle), goat: mm(s.thresholds, 'goat', CFG.thresholds.goat) },
      breeds: { cattle: (s.breeds && s.breeds.cattle) || CFG.species.cattle.breeds, goat: (s.breeds && s.breeds.goat) || CFG.species.goat.breeds },
      gestation: { cattle: (s.gestation && s.gestation.cattle) || CFG.species.cattle.gestation, goat: (s.gestation && s.gestation.goat) || CFG.species.goat.gestation },
      reminders: Object.assign({}, CFG.reminders, s.reminders), lockMinutes: s.lockMinutes || CFG.LOCK_MINUTES, notify: !!s.notify
    };
    const pend = ops.filter(o => o.status !== 'sending' || true);
    ST.syncInfo = { oldest: pend.length ? pend.map(o => o.ts).sort()[0] : null, conflicts: cf, errors: ops.filter(o => o.status === 'error' || o.status === 'held').length, pending: pend.length };
  };
  D.settings = () => ST.set || { thresholds: CFG.thresholds, breeds: { cattle: CFG.species.cattle.breeds, goat: CFG.species.goat.breeds }, gestation: { cattle: 283, goat: 150 }, reminders: CFG.reminders, lockMinutes: CFG.LOCK_MINUTES };
  D.breeds = sp => D.settings().breeds[sp] || [];

  /* ---------- classification and lookups ---------- */
  D.cls = a => classify(a, D.settings().thresholds, today(), { calved: ST.calved.has(a.id) });
  D.age = a => ageText(a.date_of_birth, a.status !== 'active' && a.status_date ? a.status_date : today());
  D.active = (mode = 'overall') => ST.animals.filter(a => a.status === 'active' && (mode === 'overall' || a.species === mode));
  D.tagTaken = (tag, except) => { const n = normTag(tag); return n ? ST.animals.find(a => a.tag_normalised === n && a.status === 'active' && a.id !== except) : null; };
  D.find = q => { const n = normTag(q); if (!n) return []; return ST.animals.filter(a => a.tag_normalised.includes(n) || (a.breed || '').toUpperCase().includes(n)).sort((a, b) => (a.tag_normalised === n ? -1 : 0) - (b.tag_normalised === n ? -1 : 0)).slice(0, 12); };
  D.tagLabel = id => { const a = ST.byId.get(id); return a ? a.tag_number : 'Unknown'; };
  D.offspring = id => ST.animals.filter(a => a.mother_id === id || a.father_id === id).sort((a, b) => (b.date_of_birth || '').localeCompare(a.date_of_birth || ''));
  D.isPending = id => L.pending.has(id);
  D.farmName = () => (ST.farm && ST.farm.name) || 'My farm';

  /* ---------- animals ---------- */
  D.addAnimal = async (f, imgs) => {
    if (!D.need('edit_animals')) return null;
    const id = uuid(), path = imgs ? `${L.farmId}/${id}-${Date.now()}.jpg` : null;
    if (imgs) await L.savePhoto(id, imgs.full, imgs.thumb);
    const row = await L.insert('animals', {
      id, tag_number: f.tag.trim(), tag_normalised: normTag(f.tag), species: f.species, sex: f.sex, breed: f.breed,
      date_of_birth: f.dob || null, age_is_estimated: !!f.estimated, mother_id: f.mother || null, father_id: f.father || null,
      castrated: false, castration_date: null, status: 'active', status_date: null, status_reason: null,
      origin: f.origin, acquired_date: f.acquired || today(), image_path: path, notes: f.notes || '', birth_weight: f.birthWeight || null
    });
    await D.refresh();
    if (f.origin === 'purchased') await D.createActivity({ type: 'purchase', date: f.acquired || today(), status: 'completed', details: { seller: f.seller || '', price: f.price || 0 }, animalIds: [row.id], skipEffects: true });
    if (f.mother && window.B && f.origin === 'born_on_farm' && !f.skipBirth) await B.attachBirth(row);
    await D.refresh(); L.emit(); return row;
  };
  D.updateAnimal = async (id, p, imgs) => {
    if (!D.need('edit_animals')) return;
    const a = ST.byId.get(id); const patch = Object.assign({}, p);
    if (patch.tag_number !== undefined) {
      patch.tag_number = patch.tag_number.trim(); patch.tag_normalised = normTag(patch.tag_number);
      if (patch.tag_normalised !== a.tag_normalised) await L.insert('tag_history', { animal_id: id, tag_number: a.tag_number, changed_on: today() });
    }
    if (imgs) { patch.image_path = `${L.farmId}/${id}-${Date.now()}.jpg`; await L.savePhoto(id, imgs.full, imgs.thumb); Photos.forget(id); }
    await L.update('animals', id, patch); await D.refresh(); L.emit();
  };
  D.setStatus = async (id, status, date, reason, extra = {}) => {
    const a = ST.byId.get(id); if (!a) return;
    await L.update('animals', id, Object.assign({ status, status_date: date, status_reason: reason || null }, extra));
  };
  D.reactivate = async id => { if (!D.need('archive')) return; await L.update('animals', id, { status: 'active', status_date: null, status_reason: null }); await D.refresh(); };

  /* ---------- health helpers ---------- */
  D.withdrawalEnd = id => {
    const t = today(); let m = null;
    (ST.aaByAnimal.get(id) || []).forEach(x => { const act = ST.actById.get(x.activity_id); if (act && act.status === 'completed' && x.withdrawal_end && x.withdrawal_end >= t && (!m || x.withdrawal_end > m.date)) m = { date: x.withdrawal_end, what: (act.details && (act.details.medicine || act.details.vaccine)) || act.type }; });
    return m;
  };
  D.eventsFor = (id, type) => (ST.aaByAnimal.get(id) || []).map(x => ({ aa: x, act: ST.actById.get(x.activity_id) })).filter(e => e.act && (!type || e.act.type === type)).sort((a, b) => b.act.date.localeCompare(a.act.date));
  D.vaccinatedAgainst = (id, disease) => D.eventsFor(id, 'vaccination').some(e => e.act.status === 'completed' && e.act.details && e.act.details.disease === disease);
  D.vaccinatedRecently = id => { const lim = addMonths(today(), -12); return D.eventsFor(id, 'vaccination').some(e => e.act.status === 'completed' && e.act.date >= lim); };
  D.weights = id => {
    const a = ST.byId.get(id), w = [];
    if (a && a.birth_weight && a.date_of_birth) w.push({ date: a.date_of_birth, kg: +a.birth_weight });
    D.eventsFor(id, 'weighing').forEach(e => { if (e.act.status === 'completed' && e.aa.weight_kg) w.push({ date: e.act.date, kg: +e.aa.weight_kg }); });
    return w.sort((x, y) => x.date.localeCompare(y.date));
  };
  D.adg = id => { const w = D.weights(id); if (w.length < 2) return null; const a = w[w.length - 2], b = w[w.length - 1], d = diffDays(a.date, b.date); return d > 0 ? (b.kg - a.kg) / d : null; };   // kg per day

  /* ---------- activities ---------- */
  const STATUS_OF = { sale: 'sold', death: 'deceased', transfer: 'transferred' };
  async function effects(act, ids) {
    if (act.type === 'castration') for (const id of ids) { const a = ST.byId.get(id); if (a && a.sex === 'male' && !a.castrated) await L.update('animals', id, { castrated: true, castration_date: act.date }); }
    if (STATUS_OF[act.type]) for (const id of ids) await D.setStatus(id, STATUS_OF[act.type], act.date, (act.details && act.details.reason) || null);
  }
  D.createActivity = async o => {
    const need = { sale: 'archive', death: 'archive', transfer: 'archive', purchase: 'edit_animals' }[o.type] || 'record_health';
    if (!(D.can(need) || (need === 'record_health' && D.can('edit_animals')))) { toast(T('noPerm'), 'warn'); return null; }
    const d = o.details || {}, n = +d.withdrawal_days || 0;
    const act = await L.insert('activities', { type: o.type, date: o.date, status: o.status, title: o.title || CFG.activityTypes[o.type].label, details: d, notes: o.notes || '', performed_by: o.by || (L.user && L.user.email) || '' });
    for (const id of o.animalIds) {
      const per = (o.per && o.per[id]) || {};
      await L.insert('activity_animals', { activity_id: act.id, animal_id: id, weight_kg: per.weight || null, dose: per.dose || d.dose || null, withdrawal_end: o.status === 'completed' && n ? addDays(o.date, n) : null, outcome: per.outcome || null, notes: per.notes || null });
    }
    await D.refresh();
    if (o.status === 'completed' && !o.skipEffects) await effects(act, o.animalIds);
    if (o.status === 'completed' && o.type === 'vaccination' && d.next_date && o.autoNext !== false)
      await D.createActivity({ type: 'vaccination', date: d.next_date, status: 'planned', details: Object.assign({}, d, { next_date: '', withdrawal_days: d.withdrawal_days }), animalIds: o.animalIds.filter(id => ST.byId.get(id) && ST.byId.get(id).status === 'active'), autoNext: false });
    await D.refresh(); L.emit(); return act;
  };
  D.completeActivity = async (id, date, per = {}, nextDate) => {
    const act = ST.actById.get(id); if (!act) return; const ids = (ST.aaByAct.get(id) || []).map(x => x.animal_id);
    const d = Object.assign({}, act.details || {}); if (nextDate !== undefined) d.next_date = nextDate;
    await L.update('activities', id, { status: 'completed', date, details: d });
    const n = +d.withdrawal_days || 0;
    for (const x of ST.aaByAct.get(id) || []) { const p = per[x.animal_id] || {}; await L.update('activity_animals', x.id, { weight_kg: p.weight || x.weight_kg || null, withdrawal_end: n ? addDays(date, n) : x.withdrawal_end || null }); }
    await D.refresh(); await effects(Object.assign({}, act, { date }), ids);
    if (act.type === 'vaccination' && d.next_date) await D.createActivity({ type: 'vaccination', date: d.next_date, status: 'planned', details: Object.assign({}, d, { next_date: '' }), animalIds: ids.filter(i => ST.byId.get(i) && ST.byId.get(i).status === 'active'), autoNext: false });
    await D.refresh(); L.emit();
  };
  D.cancelActivity = async id => { await L.update('activities', id, { status: 'cancelled' }); await D.refresh(); L.emit(); };
  D.actState = a => (a.status === 'planned' && a.date < today() ? 'overdue' : a.status);
  D.actAnimals = id => (ST.aaByAct.get(id) || []).map(x => ST.byId.get(x.animal_id)).filter(Boolean);

  /* ---------- attention panel (calculated locally from real records) ---------- */
  D.alerts = () => {
    const t = today(), R = D.settings().reminders, out = [];
    ST.acts.filter(a => a.status === 'planned').forEach(a => {
      const n = (ST.aaByAct.get(a.id) || []).length, lab = CFG.activityTypes[a.type].label.toLowerCase(), dd = diffDays(a.date, t);
      if (a.date < t) out.push({ lvl: 'red', ic: 'bi-exclamation-circle-fill', txt: `${cap(lab)} overdue by ${dd} day${dd === 1 ? '' : 's'} (${n} animals)`, sub: (a.details && a.details.disease) || '', go: ['activities'], act: a.id });
      else if (diffDays(t, a.date) <= R.vaccDays) out.push({ lvl: 'amber', ic: 'bi-clock-fill', txt: `${cap(lab)} due ${fmtDate(a.date)} (${n} animals)`, sub: (a.details && a.details.disease) || '', go: ['activities'], act: a.id });
    });
    ST.br.filter(b => b.kind === 'pregnancy' && b.status === 'active' && b.expected_date).forEach(b => {
      const left = diffDays(t, b.expected_date); if (left <= R.deliveryDays) out.push({ lvl: left < 0 ? 'red' : 'amber', ic: 'bi-heart-pulse-fill', txt: `${D.tagLabel(b.mother_id)} ${left < 0 ? 'was due ' + fmtDate(b.expected_date) : 'due to deliver ' + (left === 0 ? 'today' : 'in ' + left + ' days')}`, sub: fmtDate(b.expected_date), go: ['breeding'] });
    });
    const w = new Map(); ST.animals.filter(a => a.status === 'active').forEach(a => { const e = D.withdrawalEnd(a.id); if (e && diffDays(t, e.date) <= R.withdrawalDays) w.set(a.id, e); });
    if (w.size) out.push({ lvl: 'amber', ic: 'bi-hourglass-split', txt: `${w.size} animal${w.size > 1 ? 's' : ''} under withdrawal period ending within ${R.withdrawalDays} days`, sub: [...w.keys()].slice(0, 4).map(D.tagLabel).join(', '), go: ['animals'] });
    const si = ST.syncInfo;
    if (!L.demo) {
      if (si.conflicts || si.errors) out.push({ lvl: 'red', ic: 'bi-arrow-repeat', txt: `${si.conflicts + si.errors} sync item${si.conflicts + si.errors > 1 ? 's' : ''} need attention`, sub: 'Open the Sync Centre', go: ['sync'] });
      if (si.oldest && (Date.now() - new Date(si.oldest).getTime()) > R.pendingSyncHours * 36e5) out.push({ lvl: 'amber', ic: 'bi-cloud-slash-fill', txt: `Changes have been waiting to sync for over ${R.pendingSyncHours} hours`, sub: 'Connect to the internet', go: ['sync'] });
    }
    return out.sort((a, b) => (a.lvl === 'red' ? 0 : 1) - (b.lvl === 'red' ? 0 : 1));
  };

  /* ---------- farm profile and settings ---------- */
  D.saveFarm = async patch => { if (!D.need('settings')) return; await L.update('farms', L.farmId, patch); await D.refresh(); L.emit(); };
  D.saveSettings = async patch => { const cur = (ST.farm && ST.farm.settings) || {}; await D.saveFarm({ settings: Object.assign({}, cur, patch) }); };

  /* ---------- demo data (local only) ---------- */
  D.seedDemo = async () => {
    const t = today(), mk = (tbl, o) => Object.assign(L.stamp(), { id: uuid() }, o);
    const farm = Object.assign(mk('farms', {}), { id: L.farmId, name: 'Sample Farm (demo)', location: 'Central Region, Uganda', contact: '+256 700 000000', description: 'Sample data so you can explore Farm Tracker. Nothing here is real.', goals: 'Grow a healthy mixed herd and keep complete health records.', achievements: 'All animals tagged and recorded.', established: '2019-03-01', owner: { name: 'Sample Owner', occupation: 'Farmer', phone: '+256 700 000001', email: 'owner@example.com' }, vet: { name: 'Dr. Sample Vet', qualification: 'BVM', phone: '+256 700 000002', email: 'vet@example.com' }, settings: {} });
    const rows = [], mon = (sp, n, tag, sex, breed, m, x = {}) => { const a = mk('animals', Object.assign({ tag_number: tag, tag_normalised: normTag(tag), species: sp, sex, breed, date_of_birth: addMonths(t, -m), age_is_estimated: false, mother_id: null, father_id: null, castrated: false, castration_date: null, status: 'active', status_date: null, status_reason: null, origin: 'born_on_farm', acquired_date: addMonths(t, -m), image_path: null, notes: '', birth_weight: null }, x)); rows.push(a); return a; };
    const C = {}, G = {};
    C[1] = mon('cattle', 1, 'COW-001', 'female', 'Ankole', 48, { birth_weight: 28 }); C[2] = mon('cattle', 2, 'COW-002', 'female', 'Boran', 40); C[3] = mon('cattle', 3, 'COW-003', 'female', 'Local', 30);
    C[4] = mon('cattle', 4, 'COW-004', 'female', 'Ankole', 22); C[5] = mon('cattle', 5, 'COW-005', 'female', 'Boran', 14); C[6] = mon('cattle', 6, 'COW-006', 'female', 'Ankole', 5, { mother_id: C[1].id });
    C[7] = mon('cattle', 7, 'COW-007', 'male', 'Ankole', 3, { mother_id: C[1].id, birth_weight: 26 }); C[8] = mon('cattle', 8, 'COW-008', 'male', 'Boran', 30); C[9] = mon('cattle', 9, 'COW-009', 'male', 'Local', 20);
    C[10] = mon('cattle', 10, 'COW-010', 'male', 'Boran', 26, { castrated: true, castration_date: addDays(t, -400) }); C[11] = mon('cattle', 11, 'COW-011', 'female', 'Local', 60);
    C[12] = mon('cattle', 12, 'COW-012', 'female', 'Ankole', 9, { mother_id: C[2].id }); C[13] = mon('cattle', 13, 'COW-013', 'male', 'Local', 8, { origin: 'purchased', acquired_date: addDays(t, -90) });
    C[14] = mon('cattle', 14, 'COW-014', 'female', 'Boran', 34, { status: 'sold', status_date: addDays(t, -40), status_reason: 'Sold at market' });
    const gs = [['GOAT-001', 'female', 'Mubende', 30], ['GOAT-002', 'female', 'Boer', 24], ['GOAT-003', 'female', 'Local', 18], ['GOAT-004', 'female', 'Mubende', 15], ['GOAT-005', 'female', 'Local', 9], ['GOAT-006', 'female', 'Boer', 8],
      ['GOAT-007', 'female', 'Mubende', 3], ['GOAT-008', 'male', 'Mubende', 2], ['GOAT-009', 'male', 'Boer', 24], ['GOAT-010', 'male', 'Local', 16], ['GOAT-011', 'male', 'Mubende', 10], ['GOAT-012', 'male', 'Local', 4]];
    gs.forEach((g, i) => { G[i + 1] = mon('goat', i + 1, g[0], g[1], g[2], g[3], i === 6 || i === 7 ? { mother_id: G[1].id } : {}); });
    G[13] = mon('goat', 13, 'GOAT-013', 'male', 'Boer', 14, { castrated: true, castration_date: addDays(t, -200) });
    G[14] = mon('goat', 14, 'GOAT-014', 'female', 'Local', 20, { status: 'deceased', status_date: addDays(t, -25), status_reason: 'Illness' });
    const acts = [], aas = [], act = (type, date, status, details, animals, per = {}) => {
      const a = mk('activities', { type, date, status, title: CFG.activityTypes[type].label, details, notes: '', performed_by: 'Dr. Sample Vet' }); acts.push(a);
      animals.forEach(x => aas.push(mk('activity_animals', { activity_id: a.id, animal_id: x.id, weight_kg: (per[x.id] || {}).kg || null, dose: null, withdrawal_end: details.withdrawal_days && status === 'completed' ? addDays(date, +details.withdrawal_days) : null, outcome: null, notes: null })));
    };
    const cAct = Object.values(C).filter(a => a.status === 'active'), gAct = Object.values(G).filter(a => a.status === 'active');
    act('vaccination', addDays(t, -150), 'completed', { vaccine: 'FMD vaccine', disease: 'Foot and mouth disease', next_date: '' }, cAct);
    act('vaccination', addDays(t, -30), 'planned', { vaccine: 'FMD vaccine', disease: 'Foot and mouth disease' }, cAct);               // overdue
    act('vaccination', addDays(t, -60), 'completed', { vaccine: 'PPR vaccine', disease: 'Peste des petits ruminants', next_date: '' }, gAct);
    act('vaccination', addDays(t, 9), 'planned', { vaccine: 'PPR vaccine', disease: 'Peste des petits ruminants' }, gAct);             // due soon
    act('deworming', addDays(t, -20), 'completed', { product: 'Albendazole' }, gAct);
    act('treatment', addDays(t, -5), 'completed', { condition: 'Mastitis', medicine: 'Oxytetracycline', withdrawal_days: 10 }, [C[5]]);
    act('weighing', addDays(t, -60), 'completed', {}, [C[4], C[5], C[9]], { [C[4].id]: { kg: 300 }, [C[5].id]: { kg: 220 }, [C[9].id]: { kg: 280 } });
    act('weighing', addDays(t, -2), 'completed', {}, [C[4], C[5], C[9]], { [C[4].id]: { kg: 321 }, [C[5].id]: { kg: 241 }, [C[9].id]: { kg: 303 } });
    act('castration', addDays(t, -200), 'completed', {}, [G[13]]);
    act('sale', addDays(t, -40), 'completed', { reason: 'Sold at market', buyer: 'Local trader', price: 2400000 }, [C[14]]);
    act('death', addDays(t, -25), 'completed', { reason: 'Illness' }, [G[14]]);
    act('purchase', addDays(t, -90), 'completed', { seller: 'Neighbour farm', price: 900000 }, [C[13]]);
    const br = [];
    const mate = (m, f, days, exp) => br.push(mk('breeding_records', { kind: 'mating', mother_id: m.id, father_id: f.id, date: addDays(t, -days), method: 'natural', expected_date: null, status: 'closed', details: {}, notes: '' }));
    const preg = (m, f, days, sp) => br.push(mk('breeding_records', { kind: 'pregnancy', mother_id: m.id, father_id: f.id, date: addDays(t, -days), method: 'natural', expected_date: addDays(t, -days + CFG.species[sp].gestation), status: 'active', details: {}, notes: '' }));
    mate(C[11], C[8], 270); preg(C[11], C[8], 270, 'cattle'); preg(C[2], C[8], 190, 'cattle'); mate(G[1], G[9], 140); preg(G[1], G[9], 140, 'goat');
    br.push(mk('breeding_records', { kind: 'birth', mother_id: C[1].id, father_id: C[8].id, date: C[7].date_of_birth, method: null, expected_date: null, status: 'closed', details: { offspring: [{ animal_id: C[7].id, tag: 'COW-007', sex: 'male', weight: 26, outcome: 'alive' }] }, notes: '' }));
    await L.db.transaction('rw', L.db.farms, L.db.animals, L.db.activities, L.db.activity_animals, L.db.breeding_records, async () => {
      await L.db.farms.put(farm); await L.db.animals.bulkPut(rows); await L.db.activities.bulkPut(acts); await L.db.activity_animals.bulkPut(aas); await L.db.breeding_records.bulkPut(br);
    });
    await L.setMeta('seeded', true);
  };

  window.D = D;
})();
