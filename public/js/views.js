/* Views: Home (dashboard), Animals (list/grid + profile), Add Animal, Activities (list + calendar).
   Screens read the snapshot D.ST and write through the D services only. */
(function () {
  const { ST } = D;
  const V = { render: {} };
  const S = window.S = { view: 'home', mode: 'overall', animalId: null, tab: 'overview', page: 1, fview: 'grid', q: '', f: { sex: '', breed: '', cls: '', status: 'active', health: '' }, actView: 'list', actFilter: '', calMode: 'month', calDate: today(), selDay: null, addCtx: null };
  const spColor = sp => CFG.species[sp].color;

  /* ---------- shared builders ---------- */
  const seg = (items, cur, act) => `<div class="seg" role="tablist">${items.map(([v, l, c]) => `<button role="tab" aria-selected="${v === cur}" class="${v === cur ? 'on' : ''}" data-act="${act}" data-v="${v}">${c ? `<span class="dotc" style="background:${c}"></span>` : ''}${esc(l)}</button>`).join('')}</div>`;
  const modeSeg = () => seg([['overall', T('overall'), '#272727'], ['cattle', 'Cattle', spColor('cattle')], ['goat', 'Goats', spColor('goat')]], S.mode, 'mode');
  const pendBadge = id => L.demo ? '' : D.isPending(id) ? '<span class="pend"><i class="bi bi-clock"></i>Pending</span>' : (Sync.justSynced.has(id) ? '<span class="tick pop" title="Saved to cloud"><i class="bi bi-cloud-check-fill"></i></span>' : '');
  const thumb = (a, lg) => lg
    ? `<button type="button" class="thumb lg zoomable" data-act="viewPhoto" data-id="${a.id}" aria-label="View photo of ${esc(a.tag_number)} full screen"><i class="bi bi-tag-fill"></i><img data-photo="${a.id}" data-kind="full" alt="Photo of ${esc(a.tag_number)}"><span class="zoom-ic"><i class="bi bi-arrows-fullscreen"></i></span></button>`
    : `<div class="thumb"><i class="bi bi-tag-fill"></i><img data-photo="${a.id}" data-kind="thumb" alt=""></div>`;
  const statusPill = a => a.status === 'active' ? '' : pill(cap(a.status), 'red', 'bi-archive');
  const clsPill = a => { const c = D.cls(a); return pill(c.label, a.species); };
  const naturalSort = (a, b) => a.tag_normalised.localeCompare(b.tag_normalised, undefined, { numeric: true });
  const animalCard = a => {
    const w = D.withdrawalEnd(a.id);
    return `<button class="prow" data-act="open" data-id="${a.id}">${thumb(a)}<div class="tx"><b>${esc(a.tag_number)} ${pendBadge(a.id)}</b><span>${esc(a.breed)}, ${cap(a.sex)}, ${D.age(a)}</span></div><div class="col" style="align-items:flex-end;gap:.25rem">${clsPill(a)}${statusPill(a)}${w ? pill('Withdrawal', 'amber', 'bi-hourglass-split') : ''}</div></button>`;
  };
  const evIcon = t => CFG.activityTypes[t].icon;
  const stPill = a => { const s = D.actState(a); return pill(cap(s), { overdue: 'red', planned: 'amber', completed: 'green', cancelled: '' }[s], { overdue: 'bi-exclamation-circle', planned: 'bi-clock', completed: 'bi-check-circle', cancelled: 'bi-x-circle' }[s]); };
  const actDetail = a => { const d = a.details || {}; return d.vaccine || d.medicine || d.product || d.condition || d.reason || ''; };
  const actRow = a => { const n = (ST.aaByAct.get(a.id) || []).length, d = a.details || {};
    return `<button class="item" data-act="actOpen" data-id="${a.id}"><span class="ico ${{ overdue: 'red', planned: 'amber', completed: 'green', cancelled: 'ink' }[D.actState(a)]}"><i class="bi ${evIcon(a.type)}"></i></span><span class="tx"><b>${esc(CFG.activityTypes[a.type].label)}${actDetail(a) ? ': ' + esc(actDetail(a)) : ''} ${pendBadge(a.id)}</b><span>${fmtDate(a.date)}, ${n} animal${n === 1 ? '' : 's'}${d.disease ? ', ' + esc(d.disease) : ''}</span></span>${stPill(a)}</button>`; };
  V.helpers = { seg, thumb, animalCard, actRow, stPill, pendBadge, clsPill, naturalSort };

  /* ---------- HOME ---------- */
  V.render.home = () => {
    const root = $('#v-home'), m = S.mode, s = A.stats(m), al = D.alerts();
    if (!ST.animals.length) { root.innerHTML = `<div class="rise">${modeSeg()}</div>${empty('bi-tag', T('emptyAnimals'), `<button class="btn accent" data-act="nav" data-v="add"><i class="bi bi-plus-lg"></i>Add animal</button>`)}`; return; }
    root.innerHTML = `<div class="rise" style="--i:0">${modeSeg()}</div>
      <div class="insight rise" style="--i:1"><i class="bi bi-check-circle-fill"></i><p>${esc(A.insight(m, s))}</p></div>
      <div class="kpis">
        <div class="kpi rise" style="--i:2"><div class="n" data-n="${s.total}">0</div><div class="l">Active animals</div></div>
        <div class="kpi rise" style="--i:3"><div class="n" data-n="${s.female}">0</div><div class="l">Female</div></div>
        <div class="kpi rise" style="--i:4"><div class="n" data-n="${s.male}">0</div><div class="l">Male</div></div>
        <div class="kpi rise" style="--i:5"><div class="n ${s.overdue ? 'red' : ''}" data-n="${s.overdue}">0</div><div class="l">Overdue tasks</div></div>
      </div>
      <div class="card rise" style="--i:6"><h3>Needs attention</h3>${al.length ? al.slice(0, 7).map(x => `<button class="item" data-act="alertGo" data-go="${x.go[0]}" ${x.act ? `data-aid="${x.act}"` : ''}><span class="ico ${x.lvl}"><i class="bi ${x.ic}"></i></span><span class="tx"><b>${esc(x.txt)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}</span><i class="bi bi-chevron-right"></i></button>`).join('') : `<div class="item" style="cursor:default"><span class="ico green"><i class="bi bi-check-lg"></i></span><span class="tx"><b>All clear</b><span>No overdue or upcoming work right now.</span></span></div>`}</div>
      <div class="cols">
        <div class="card"><h3>Sex split</h3><div class="chart"><canvas id="ch-sex" role="img" aria-label="Sex split"></canvas></div></div>
        <div class="card"><h3>Age classes</h3><div class="chart"><canvas id="ch-age" role="img" aria-label="Age classes"></canvas></div></div>
        <div class="card"><h3>Breeds</h3><div class="chart"><canvas id="ch-breed" role="img" aria-label="Breeds"></canvas></div></div>
        <div class="card"><h3>Vaccination coverage</h3><div class="chart"><canvas id="ch-vax" role="img" aria-label="Vaccination coverage"></canvas></div></div>
      </div>
      <div class="card"><h3>Population movement, last 12 months</h3><div class="chart tall"><canvas id="ch-trend" role="img" aria-label="Births, purchases, sales and losses"></canvas></div></div>
      <div class="card"><h3>Completed activities per month</h3><div class="chart"><canvas id="ch-acts" role="img" aria-label="Activities per month"></canvas></div></div>
      <div class="card"><h3>Recently updated</h3>${s.recentRecords.map(a => `<button class="item" data-act="open" data-id="${a.id}"><span class="ico ink"><i class="bi bi-tag"></i></span><span class="tx"><b>${esc(a.tag_number)} ${pendBadge(a.id)}</b><span>${esc(a.breed)}, ${D.cls(a).label}, updated ${fmtDT(a.updated_at)}</span></span><i class="bi bi-chevron-right"></i></button>`).join('')}</div>`;
    countUp(root);
    // Wait until the visible view has completed layout before inserting SVGs.
    // This avoids blank/zero-sized chart paints on slower Android devices.
    requestAnimationFrame(() => {
      if (root.classList.contains('on') && root.isConnected) A.draw(m, root);
    });
  };
  ACT.mode = el => { S.mode = el.dataset.v; S.page = 1; S.f.cls = ''; S.f.breed = ''; V.render[S.view] && V.render[S.view](); };
  ACT.alertGo = el => { const g = el.dataset.go; if (el.dataset.aid) { S.actView = 'list'; } App.go(g); };

  /* ---------- ANIMALS ---------- */
  const inactiveFilter = () => S.f.status;
  V.filtered = () => {
    const q = normTag(S.q), f = S.f, t = today();
    const overdueIds = new Set(); if (f.health === 'overdue') ST.acts.filter(a => a.status === 'planned' && a.date < t).forEach(a => D.actAnimals(a.id).forEach(x => overdueIds.add(x.id)));
    const preg = new Set(ST.br.filter(b => b.kind === 'pregnancy' && b.status === 'active').map(b => b.mother_id));
    return ST.animals.filter(a => (S.mode === 'overall' || a.species === S.mode) && (f.status === 'all' || a.status === f.status) && (!f.sex || a.sex === f.sex) && (!f.breed || a.breed === f.breed) && (!f.cls || D.cls(a).key === f.cls)
      && (!q || a.tag_normalised.includes(q) || (a.breed || '').toUpperCase().includes(q))
      && (!f.health || (f.health === 'overdue' && overdueIds.has(a.id)) || (f.health === 'novacc' && !D.eventsFor(a.id, 'vaccination').some(e => e.act.status === 'completed')) || (f.health === 'withdrawal' && D.withdrawalEnd(a.id)) || (f.health === 'pregnant' && preg.has(a.id)))).sort(naturalSort);
  };
  V.render.animals = () => {
    const root = $('#v-animals'), sps = S.mode === 'overall' ? ['cattle', 'goat'] : [S.mode];
    const breeds = [...new Set(sps.flatMap(sp => D.breeds(sp)))], cls = sps.flatMap(sp => ORDER[sp]).filter((k, i, ar) => ar.indexOf(k) === i);
    root.innerHTML = `<div class="head rise"><div>${modeSeg()}</div>${D.can('edit_animals') ? `<div class="row gap"><button class="btn ghost small" data-act="impOpen"><i class="bi bi-upload"></i>Import</button><button class="btn accent small" data-act="nav" data-v="add"><i class="bi bi-plus-lg"></i>Add</button></div>` : ''}</div>
      <div class="toolbar rise" style="--i:1"><div class="search"><i class="bi bi-search"></i><input type="search" id="aq" placeholder="Search by ear tag or breed" value="${esc(S.q)}" data-inp="aq" aria-label="Search animals"></div>
        <div class="seg"><button class="${S.fview === 'grid' ? 'on' : ''}" data-act="fview" data-v="grid" aria-label="Grid"><i class="bi bi-grid"></i></button><button class="${S.fview === 'list' ? 'on' : ''}" data-act="fview" data-v="list" aria-label="List"><i class="bi bi-list-ul"></i></button></div></div>
      <details class="card rise" style="--i:2"><summary><i class="bi bi-funnel"></i> Filters</summary><div class="filters mt">
        ${fld('Sex', `<select data-chg="afilt" data-k="sex">${opts([['', 'Any'], ['female', 'Female'], ['male', 'Male']], S.f.sex)}</select>`)}
        ${fld('Breed', `<select data-chg="afilt" data-k="breed">${opts(breeds, S.f.breed, 'Any')}</select>`)}
        ${fld('Class', `<select data-chg="afilt" data-k="cls">${opts(cls.map(k => [k, LABEL[k]]), S.f.cls, 'Any')}</select>`)}
        ${fld('Status', `<select data-chg="afilt" data-k="status">${opts([['active', 'Active'], ['all', 'All'], ['sold', 'Sold'], ['deceased', 'Deceased'], ['transferred', 'Transferred']], S.f.status)}</select>`)}
        ${fld('Health', `<select data-chg="afilt" data-k="health">${opts([['', 'Any'], ['overdue', 'Has overdue task'], ['novacc', 'Never vaccinated'], ['withdrawal', 'Under withdrawal'], ['pregnant', 'Pregnant']], S.f.health)}</select>`)}
      </div></details><div id="alist"></div>`;
    V.animalsList();
  };
  V.animalsList = () => {
    const list = V.filtered(), pages = Math.max(1, Math.ceil(list.length / CFG.PAGE)); S.page = Math.min(S.page, pages);
    const slice = list.slice((S.page - 1) * CFG.PAGE, S.page * CFG.PAGE), el = $('#alist'); if (!el) return;
    el.innerHTML = !list.length ? (ST.animals.length ? empty('bi-search', 'No animals match these filters.') : empty('bi-tag', T('emptyAnimals'), `<button class="btn accent" data-act="nav" data-v="add"><i class="bi bi-plus-lg"></i>Add animal</button>`))
      : `<p class="muted sm">${list.length} animal${list.length === 1 ? '' : 's'}</p>` + (S.fview === 'grid' ? `<div class="grid">${slice.map(animalCard).join('')}</div>`
        : `<div class="tblwrap"><table class="tbl"><thead><tr><th>Tag</th><th>Species</th><th>Sex</th><th>Breed</th><th>Class</th><th>Age</th><th>Status</th></tr></thead><tbody>${slice.map(a => `<tr data-act="open" data-id="${a.id}" style="cursor:pointer"><td><b>${esc(a.tag_number)}</b> ${pendBadge(a.id)}</td><td>${CFG.species[a.species].one}</td><td>${cap(a.sex)}</td><td>${esc(a.breed)}</td><td>${D.cls(a).label}</td><td>${D.age(a)}</td><td>${cap(a.status)}</td></tr>`).join('')}</tbody></table></div>`)
      + (pages > 1 ? `<div class="pager"><button class="btn ghost small" data-act="page" data-d="-1" ${S.page <= 1 ? 'disabled' : ''}>Prev</button><span class="muted">Page ${S.page} of ${pages}</span><button class="btn ghost small" data-act="page" data-d="1" ${S.page >= pages ? 'disabled' : ''}>Next</button></div>` : '');
    Photos.hydrate(el);
  };
  INP.aq = debounce(el => { S.q = el.value; S.page = 1; V.animalsList(); }, 150);
  CHG.afilt = el => { S.f[el.dataset.k] = el.value; S.page = 1; V.animalsList(); };
  ACT.fview = el => { S.fview = el.dataset.v; V.render.animals(); };
  ACT.page = el => { S.page += +el.dataset.d; V.animalsList(); scrollTo({ top: 0 }); };
  ACT.open = el => App.go('animal', { id: el.dataset.id });
  ACT.impOpen = () => A.importSheet();

  /* ---------- ANIMAL PROFILE ---------- */
  const link = id => id ? `<a href="#" data-act="open" data-id="${id}">${esc(D.tagLabel(id))}</a>` : '-';
  const TABS = [['overview', 'Overview'], ['health', 'Health'], ['activities', 'Activities'], ['breeding', 'Breeding and offspring'], ['history', 'History']];
  V.render.animal = () => {
    const root = $('#v-animal'), a = ST.byId.get(S.animalId); if (!a) { return App.go('animals'); }
    const c = D.cls(a), w = D.withdrawalEnd(a.id), wts = D.weights(a.id), adg = D.adg(a.id);
    root.innerHTML = `<button class="back" data-act="nav" data-v="animals"><i class="bi bi-arrow-left"></i>Animals</button>
      <div class="prof rise">${thumb(a, true)}<div><h2>${esc(a.tag_number)} ${pendBadge(a.id)}</h2><div class="row gap wrap">${pill(c.label, a.species)}${statusPill(a)}${a.castrated ? pill('Castrated', '') : ''}</div><p class="muted" style="margin:.3rem 0 0">${esc(a.breed)}, ${cap(a.sex)}, ${D.age(a)}</p></div></div>
      <div class="row gap wrap mb rise acts" style="--i:1">
        ${D.can('edit_animals') ? `<button class="btn ghost small" data-act="edit" data-id="${a.id}"><i class="bi bi-pencil"></i>Edit</button>` : ''}
        ${a.status === 'active' && a.sex === 'female' && D.can('edit_animals') ? `<button class="btn accent small" data-act="addChild" data-id="${a.id}"><i class="bi bi-plus-lg"></i>Add offspring</button>` : ''}
        ${a.status === 'active' && D.can('record_health') ? `<button class="btn ghost small" data-act="actFor" data-id="${a.id}"><i class="bi bi-shield-plus"></i>Record activity</button>` : ''}
        ${D.can('archive') ? (a.status === 'active' ? `<button class="btn danger small" data-act="status" data-id="${a.id}"><i class="bi bi-archive"></i>Change status</button>` : `<button class="btn ghost small" data-act="reactivate" data-id="${a.id}"><i class="bi bi-arrow-counterclockwise"></i>Make active again</button>`) : ''}
        <button class="btn ghost small" data-act="animalReport" data-id="${a.id}"><i class="bi bi-file-earmark-text"></i>Report</button></div>
      ${w ? `<div class="warnbar"><i class="bi bi-hourglass-split"></i><span>Under withdrawal until ${fmtDate(w.date)} (${esc(w.what)}). Do not sell, slaughter or use milk before then.</span></div>` : ''}
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${S.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${l}</button>`).join('')}</div><div id="tabbody"></div>`;
    V.tabBody(a, c, wts, adg); Photos.hydrate(root);
  };
  ACT.tab = el => { S.tab = el.dataset.v; V.render.animal(); };
  V.tabBody = (a, c, wts, adg) => {
    const el = $('#tabbody'), id = a.id;
    if (S.tab === 'overview') {
      el.innerHTML = `<div class="card"><div class="kv">
        <div><small>Species</small>${CFG.species[a.species].one}</div><div><small>Sex</small>${cap(a.sex)}</div><div><small>Breed</small>${esc(a.breed)}</div>
        <div><small>Date of birth</small>${fmtDate(a.date_of_birth)}${a.age_is_estimated ? ' (estimated)' : ''}</div><div><small>Age</small>${D.age(a)}</div><div><small>Class</small>${c.label}</div>
        <div><small>Castrated</small>${a.castrated ? 'Yes, ' + fmtDate(a.castration_date) : 'No'}</div><div><small>Origin</small>${a.origin === 'purchased' ? 'Purchased' : 'Born on farm'}</div><div><small>Registered</small>${fmtDate(a.acquired_date)}</div>
        <div><small>Mother</small>${link(a.mother_id)}</div><div><small>Father</small>${link(a.father_id)}</div><div><small>Status</small>${cap(a.status)}${a.status_date ? ' on ' + fmtDate(a.status_date) : ''}${a.status_reason ? '<br><span class="muted sm">' + esc(a.status_reason) + '</span>' : ''}</div>
        <div><small>Latest weight</small>${wts.length ? wts[wts.length - 1].kg + ' kg' : '-'}</div><div><small>Daily gain</small>${adg === null ? '-' : adg.toFixed(2) + ' kg/day'}</div><div><small>Birth weight</small>${a.birth_weight ? a.birth_weight + ' kg' : '-'}</div></div>
        ${a.notes ? `<p class="mt"><b>Notes</b><br>${esc(a.notes)}</p>` : ''}</div>`;
    } else if (S.tab === 'health') {
      const ev = D.eventsFor(id).filter(e => ['vaccination', 'deworming', 'treatment'].includes(e.act.type)), up = ev.filter(e => e.act.status === 'planned').reverse(), done = ev.filter(e => e.act.status !== 'planned');
      el.innerHTML = `<div class="card"><h3>Upcoming and overdue</h3>${up.length ? up.map(e => actRow(e.act)).join('') : '<p class="muted">Nothing planned for this animal.</p>'}</div>
        <div class="card"><h3>Health history</h3>${done.length ? done.map(e => `<button class="item" data-act="actOpen" data-id="${e.act.id}"><span class="ico green"><i class="bi ${evIcon(e.act.type)}"></i></span><span class="tx"><b>${esc(CFG.activityTypes[e.act.type].label)}${actDetail(e.act) ? ': ' + esc(actDetail(e.act)) : ''}</b><span>${fmtDate(e.act.date)}${(e.act.details || {}).disease ? ', ' + esc(e.act.details.disease) : ''}${e.aa.withdrawal_end ? ', withdrawal to ' + fmtDate(e.aa.withdrawal_end) : ''}</span></span>${stPill(e.act)}</button>`).join('') : '<p class="muted">No health records yet.</p>'}</div>
        ${wts.length ? `<div class="card"><h3>Weights</h3><p>${wts.map(x => `${fmtDate(x.date)}: <b>${x.kg} kg</b>`).join('<br>')}</p></div>` : ''}`;
    } else if (S.tab === 'activities') {
      const ev = D.eventsFor(id); el.innerHTML = `<div class="card">${ev.length ? ev.map(e => actRow(e.act)).join('') : '<p class="muted">No activities yet.</p>'}</div>`;
    } else if (S.tab === 'breeding') {
      const kids = D.offspring(id), br = ST.br.filter(b => b.mother_id === id || b.father_id === id).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
      el.innerHTML = `<div class="card"><h3>Parents</h3><div class="kv"><div><small>Mother</small>${link(a.mother_id)}</div><div><small>Father</small>${link(a.father_id)}</div></div></div>
        <div class="card"><div class="row between"><h3>Offspring (${kids.length})</h3>${a.sex === 'female' && a.status === 'active' && D.can('edit_animals') ? `<button class="btn accent small" data-act="addChild" data-id="${id}"><i class="bi bi-plus-lg"></i>Add offspring</button>` : ''}</div>
          ${kids.length ? kids.map(k => `<button class="item" data-act="open" data-id="${k.id}"><span class="ico ink"><i class="bi bi-tag"></i></span><span class="tx"><b>${esc(k.tag_number)}</b><span>${cap(k.sex)}, ${esc(k.breed)}, born ${fmtDate(k.date_of_birth)}</span></span>${pill(D.cls(k).label, k.species)}</button>`).join('') : '<p class="muted">No offspring recorded.</p>'}</div>
        ${br.length ? `<div class="card"><h3>Breeding records</h3>${br.map(b => `<div class="item" style="cursor:default"><span class="ico ink"><i class="bi bi-heart-pulse"></i></span><span class="tx"><b>${cap(b.kind)}, ${fmtDate(b.date)}</b><span>${b.expected_date ? 'Expected ' + fmtDate(b.expected_date) + ', ' : ''}${cap(b.status)}</span></span></div>`).join('')}</div>` : ''}`;
    } else {
      el.innerHTML = '<div class="skel"></div>'; V.history(a);
    }
  };
  V.history = async a => {
    const ev = []; (await L.db.audit.where('row_id').equals(a.id).toArray()).forEach(x => ev.push({ ts: x.ts, op: x.op_id, who: x.user, txt: x.action === 'insert' ? 'Record created' : 'Changed ' + Object.keys((x.changes && x.changes.new) || {}).map(k => k.replace(/_/g, ' ')).join(', ') }));
    if (Sync.sb && Sync.online() && !L.demo) { try { const { data } = await Sync.sb.from('audit_log').select('*').eq('row_id', a.id).order('created_at', { ascending: false }).limit(40); (data || []).forEach(x => { if (!ev.some(e => e.op && e.op === x.op_id)) ev.push({ ts: x.created_at, op: x.op_id, who: x.user_email || 'Team member', txt: (x.action === 'insert' ? 'Record created' : 'Changed ' + Object.keys(x.new_values || {}).map(k => k.replace(/_/g, ' ')).join(', ')) }); }); } catch (e) { } }
    D.eventsFor(a.id).forEach(e => ev.push({ ts: e.act.date + 'T12:00:00', who: e.act.performed_by, txt: `${CFG.activityTypes[e.act.type].label}${actDetail(e.act) ? ': ' + actDetail(e.act) : ''} (${D.actState(e.act)})` }));
    ST.th.filter(t => t.animal_id === a.id).forEach(t => ev.push({ ts: t.changed_on + 'T12:00:00', who: '', txt: 'Previous ear tag was ' + t.tag_number }));
    ev.sort((x, y) => y.ts.localeCompare(x.ts));
    const el = $('#tabbody'); if (el && S.tab === 'history') el.innerHTML = `<div class="card"><div class="tl">${ev.length ? ev.map(e => `<div><b>${esc(e.txt)}</b><br><small>${fmtDT(e.ts)}${e.who ? ', ' + esc(e.who) : ''}</small></div>`).join('') : '<p class="muted">No history yet.</p>'}</div></div>`;
  };
  ACT.animalReport = el => A.animalReport(el.dataset.id);
  ACT.addChild = el => { S.addCtx = { mother: el.dataset.id }; App.go('add'); };
  ACT.actFor = el => V.activityChooser([el.dataset.id]);
  ACT.reactivate = async el => { if (await confirmBox({ title: 'Make active again?', text: 'The animal will count in the active herd again.', ok: 'Make active' })) { await D.reactivate(el.dataset.id); toast(T('saved')); } };
  ACT.status = el => {
    const a = ST.byId.get(el.dataset.id), w = D.withdrawalEnd(a.id);
    const sh = sheet(`${w ? `<div class="warnbar"><i class="bi bi-hourglass-split"></i><span>Under withdrawal until ${fmtDate(w.date)}. Selling or slaughtering now is unsafe.</span></div>` : ''}
      <form data-form="status" data-id="${a.id}">
      ${fld('What happened?', `<select name="type" required data-chg="stType">${opts([['sale', 'Sold'], ['death', 'Died or lost'], ['transfer', 'Transferred to another farm']], 'sale')}</select>`)}
      ${fld('Date', `<input type="date" name="date" value="${today()}" max="${today()}" required>`)}
      ${fld('Reason', `<input type="text" name="reason" required placeholder="For example: sold at market, illness" data-err="Give a reason so the record stays clear.">`)}
      <div id="st-sale">${fld('Buyer (optional)', '<input type="text" name="buyer">')}${fld('Price in UGX (optional)', '<input type="number" name="price" min="0" inputmode="numeric">')}</div>
      <p class="muted sm">The animal leaves the active herd. Its full history stays on record.</p>
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn danger solid" type="submit">Confirm change</button></div></form>`, { title: `Change status of ${a.tag_number}` });
  };
  CHG.stType = el => { const s = $('#st-sale'); if (s) s.hidden = el.value !== 'sale'; };
  FORM.status = async f => {
    const fd = new FormData(f), id = f.dataset.id; if (!fd.get('reason').trim()) { toast('Give a reason for this change', 'warn'); return; }
    await D.createActivity({ type: fd.get('type'), date: fd.get('date'), status: 'completed', details: { reason: fd.get('reason').trim(), buyer: fd.get('buyer') || '', price: +fd.get('price') || 0 }, animalIds: [id] });
    closeSheet(); toast(T('saved')); App.go('animals');
  };

  /* ---------- FULL-SCREEN PHOTO VIEWER ---------- */
  let pvOpen = false, pvSwallow = false;
  addEventListener('popstate', e => {                  // Android Back closes the photo instead of leaving the screen (registered before app.js, so it runs first)
    if (pvSwallow) { pvSwallow = false; e.stopImmediatePropagation(); return; }
    if (pvOpen) { e.stopImmediatePropagation(); const el = $('#photoview'); if (el) el._close(true); }
  });
  V.lightbox = (url, caption) => {
    const old = $('#photoview'); if (old) old.remove();
    const el = document.createElement('div'); el.id = 'photoview'; el.className = 'pv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', caption || 'Photo');
    el.innerHTML = `<button class="pv-x" type="button" aria-label="Close photo"><i class="bi bi-x-lg"></i></button><div class="pv-stage"><img alt="${esc(caption || 'Animal photo')}" draggable="false"></div><div class="pv-cap">${esc(caption || '')}<small>Tap the photo to zoom in. Tap outside to close.</small></div>`;
    document.body.appendChild(el); document.body.classList.add('pv-open');
    const stage = $('.pv-stage', el), img = $('img', el); img.src = url; let zoomed = false;
    history.pushState({ pv: 1 }, '', location.href); pvOpen = true;
    const key = e => { if (e.key === 'Escape') close(false); };
    function close(fromPop) {
      if (!pvOpen) return; pvOpen = false; document.removeEventListener('keydown', key); document.body.classList.remove('pv-open'); el.classList.add('out'); setTimeout(() => el.remove(), 200);
      if (!fromPop) { pvSwallow = true; history.back(); }
    }
    el._close = close; document.addEventListener('keydown', key);
    const zoom = (cx, cy) => {
      const r = img.getBoundingClientRect(), fx = (cx - r.left) / r.width, fy = (cy - r.top) / r.height;
      zoomed = !zoomed; stage.classList.toggle('zoomed', zoomed);
      if (zoomed) {
        const w = Math.min(r.width * 2.4, 4000); img.style.width = w + 'px'; img.style.height = 'auto'; img.style.maxWidth = 'none'; img.style.maxHeight = 'none';
        const nr = img.getBoundingClientRect(), sr = stage.getBoundingClientRect();
        stage.scrollLeft = Math.max(0, fx * nr.width - sr.width / 2); stage.scrollTop = Math.max(0, fy * nr.height - sr.height / 2);
      } else { img.removeAttribute('style'); stage.scrollLeft = stage.scrollTop = 0; }
    };
    el.addEventListener('click', e => {
      if (e.target.closest('.pv-x')) return close(false);
      if (e.target === img) return zoom(e.clientX, e.clientY);
      if (!zoomed) close(false);                       // tap on the dark area closes; while zoomed it only pans
    });
    $('.pv-x', el).focus();
  };
  ACT.viewPhoto = async el => {
    const id = el.dataset.id, a = ST.byId.get(id); if (!a) return;
    const url = await Photos.url(id, 'full');
    if (url) return V.lightbox(url, `${a.tag_number}, ${a.breed}`);
    if (D.can('edit_animals')) { toast('No photo yet. Add one to see it full screen.', 'ok'); return ACT.edit({ dataset: { id } }); }
    toast('This animal has no photo yet', 'warn');
  };

  window.V = V;

  /* ---------- EDIT ANIMAL ---------- */
  let editImgs = null, editBusy = null;
  ACT.edit = el => {
    const a = ST.byId.get(el.dataset.id); editImgs = null; if (!a) return;
    const moms = ST.animals.filter(x => x.species === a.species && x.sex === 'female' && x.id !== a.id), dads = ST.animals.filter(x => x.species === a.species && x.sex === 'male' && x.id !== a.id);
    sheet(`<form data-form="edit" data-id="${a.id}">
      ${fld('Ear tag', `<input type="text" name="tag" value="${esc(a.tag_number)}" required>`, '', 'tag')}
      <div class="two">${fld('Sex', `<select name="sex">${opts([['female', 'Female'], ['male', 'Male']], a.sex)}</select>`)}${fld('Breed', `<select name="breed">${opts(D.breeds(a.species), a.breed)}</select>`)}</div>
      <div class="two">${fld('Date of birth', `<input type="date" name="dob" value="${a.date_of_birth || ''}" max="${today()}">`)}<label class="switch"><input type="checkbox" name="est" ${a.age_is_estimated ? 'checked' : ''}>Date is an estimate</label></div>
      <div class="two">${fld('Mother', `<select name="mother">${opts(moms.map(m => [m.id, m.tag_number]), a.mother_id, 'Unknown')}</select>`)}${fld('Father', `<select name="father">${opts(dads.map(m => [m.id, m.tag_number]), a.father_id, 'Unknown')}</select>`)}</div>
      ${fld('Notes', `<textarea name="notes">${esc(a.notes || '')}</textarea>`)}
      <div class="photo-pick"><div class="thumb lg" id="edthumb"><i class="bi bi-camera"></i><img id="edimg" data-photo="${a.id}" data-kind="thumb" alt=""></div><div class="col" style="gap:.4rem;align-items:flex-start">
        <label class="btn ghost small file-trigger"><i class="bi bi-camera"></i>Take photo<input type="file" accept="image/*" capture="environment" data-chg="editPhoto" aria-label="Take animal photo"></label>
        <label class="btn ghost small file-trigger"><i class="bi bi-images"></i>Choose from gallery<input type="file" accept="image/*" data-chg="editPhoto" aria-label="Choose animal photo from gallery"></label>
        <span id="ed-ph" class="muted sm"></span></div></div>
      <p class="muted sm mt">Changing sex, date of birth, tag or parents affects the animal's class and history. Other devices will ask for a deliberate choice if they changed the same field.</p>
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Save changes</button></div></form>`, { title: `Edit ${a.tag_number}` });
    editBusy = null; Photos.hydrate($('#sheets'));
  };
  CHG.editPhoto = el => {
    const f = el.files[0]; if (!f) return; const say = t => { const n = $('#ed-ph'); if (n) n.textContent = t; };
    editImgs = null; say('Preparing photo...');
    editBusy = makeImages(f).then(imgs => {
      editImgs = imgs; const im = $('#edimg'); if (im) { im.src = URL.createObjectURL(imgs.thumb); im.classList.add('on'); } say('Photo ready. Tap Save changes.');
    }).catch(() => { say('That photo could not be read. Try another.'); toast('That photo could not be read', 'err'); }).finally(() => { editBusy = null; });
    el.value = '';
  };
  FORM.edit = async f => {
    if (editBusy) { const b = $('button[type=submit]', f); if (b) b.disabled = true; await editBusy; if (b) b.disabled = false; }   // never save before the chosen photo is ready
    const a = ST.byId.get(f.dataset.id), fd = new FormData(f), tag = fd.get('tag').trim();
    if (!tag) return toast(T('tagReq'), 'warn'); if (D.tagTaken(tag, a.id)) return toast(T('tagDup'), 'warn');
    const dob = fd.get('dob') || null; if (dob && dob > today()) return toast(T('dobFuture'), 'warn');
    const patch = { tag_number: tag, sex: fd.get('sex'), breed: fd.get('breed'), date_of_birth: dob, age_is_estimated: !!fd.get('est'), mother_id: fd.get('mother') || null, father_id: fd.get('father') || null, notes: fd.get('notes') };
    if (patch.sex !== a.sex && a.castrated && patch.sex === 'female') return toast('A castrated animal cannot be female', 'warn');
    await D.updateAnimal(a.id, patch, editImgs); closeSheet(); toast(T('saved'));
  };

  /* ---------- ADD ANIMAL ---------- */
  const DRAFT = 'ft_add_draft'; V.add = { imgs: null, keep: null, touched: new Set(), restored: false };
  V.render.add = () => {
    const ctx = S.addCtx; S.addCtx = null; let d; V.add.restored = false;
    if (ctx && ctx.mother) { const m = ST.byId.get(ctx.mother); d = { species: m.species, sex: '', breed: m.breed, origin: 'born_on_farm', mother: m.id, mode: 'dob', dob: today(), tag: '' }; V.add.imgs = null; V.add.touched = new Set(); }
    else if (V.add.keep) d = V.add.keep; else { try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { } if (d) V.add.restored = true; else { d = { species: S.mode === 'goat' ? 'goat' : 'cattle', sex: '', breed: '', origin: 'born_on_farm', mother: '', mode: 'dob', dob: '', months: '', tag: '' }; V.add.imgs = null; } }
    V.add.keep = null; V.addForm(d);
  };
  V.capture = () => { const f = $('#addf'); if (!f) return {}; const d = {}; new FormData(f).forEach((v, k) => { d[k] = v; }); d.species = f.dataset.sp; d.mode = d.mode || 'dob'; d.origin = d.origin || 'born_on_farm'; return d; };
  V.addForm = d => {
    const sp = d.species, dobMode = d.mode !== 'months';
    const moms = ST.animals.filter(x => x.species === sp && x.sex === 'female' && x.status === 'active'), dads = ST.animals.filter(x => x.species === sp && x.sex === 'male' && x.status === 'active');
    const radio = (n, v, l, cur) => `<label><input type="radio" name="${n}" value="${v}" ${cur === v ? 'checked' : ''}>${l}</label>`;
    $('#v-add').innerHTML = `<div class="head rise"><h2 style="margin:0">Add ${sp === 'cattle' ? 'a cow' : 'a goat'}</h2>${seg([['cattle', 'Cow', spColor('cattle')], ['goat', 'Goat', spColor('goat')]], sp, 'addSp')}</div>
      ${V.add.restored ? `<div class="notice">Your unfinished entry was restored. <a href="#" data-act="addClear">Start fresh</a></div>` : ''}
      <form id="addf" class="card rise" data-sp="${sp}" data-form="add" data-inp="addIn" data-chg="addChg" novalidate style="--i:1">
        <div class="photo-pick"><div class="thumb lg" id="addthumb"><i class="bi bi-camera"></i><img alt="" id="addimg"></div><div class="col" style="gap:.4rem;align-items:flex-start"><label class="btn ghost small file-trigger"><i class="bi bi-camera"></i>Take photo<input type="file" accept="image/*" capture="environment" data-chg="addPhoto" aria-label="Take animal photo"></label><label class="btn ghost small file-trigger"><i class="bi bi-images"></i>Choose from gallery<input type="file" accept="image/*" data-chg="addPhoto" aria-label="Choose animal photo from gallery"></label><span class="muted sm" id="add-ph">Optional. Photos are resized and tidied on this device.</span></div></div>
        ${fld('Ear tag number', `<input type="text" name="tag" value="${esc(d.tag || '')}" autocapitalize="characters" autocomplete="off" placeholder="${sp === 'cattle' ? 'COW-001' : 'GOAT-001'}" required>`, '', 'tag')}
        ${fld('Sex', `<div class="choice">${radio('sex', 'female', 'Female', d.sex)}${radio('sex', 'male', 'Male', d.sex)}</div>`, '', 'sex')}
        ${fld('Breed', `<select name="breed" required>${opts(D.breeds(sp), d.breed, 'Choose a breed')}</select>`, '', 'breed')}
        <div class="fld"><span class="lb">Age</span><div class="choice">${radio('mode', 'dob', 'I know the date of birth', d.mode || 'dob')}${radio('mode', 'months', 'Estimate from age in months', d.mode)}</div>
          ${dobMode ? `<input type="date" name="dob" value="${d.dob || ''}" max="${today()}" aria-label="Date of birth">` : `<input type="number" name="months" value="${esc(d.months || '')}" min="0" max="400" inputmode="numeric" placeholder="Age in months" aria-label="Age in months">`}<span class="err" data-fld="dob"></span></div>
        <div class="classprev" id="clsprev"><i class="bi bi-diagram-3"></i><div>Choose sex and age to see the class.</div></div>
        <div class="fld"><span class="lb">Where did this animal come from?</span><div class="choice">${radio('origin', 'born_on_farm', 'Born on the farm', d.origin || 'born_on_farm')}${radio('origin', 'purchased', 'Purchased', d.origin)}</div></div>
        ${d.origin === 'purchased' ? `<div class="two">${fld('Date acquired', `<input type="date" name="acquired" value="${d.acquired || today()}" max="${today()}">`, '', 'acquired')}${fld('Price paid (UGX, optional)', `<input type="number" name="price" min="0" inputmode="numeric" value="${esc(d.price || '')}">`)}</div>${fld('Seller (optional)', `<input type="text" name="seller" value="${esc(d.seller || '')}">`)}`
          : `<div class="two">${fld('Mother (optional)', `<select name="mother">${opts(moms.map(m => [m.id, m.tag_number]), d.mother, 'Not recorded')}</select>`, '', 'mother')}${fld('Father (optional)', `<select name="father">${opts(dads.map(m => [m.id, m.tag_number]), d.father, 'Not recorded')}</select>`)}</div>${fld('Birth weight in kg (optional)', `<input type="number" name="birthWeight" min="0" step="0.1" inputmode="decimal" value="${esc(d.birthWeight || '')}">`)}`}
        ${fld('Notes (optional)', `<textarea name="notes">${esc(d.notes || '')}</textarea>`)}
        <div class="row gap wrap end"><button class="btn ghost" type="submit" data-more="1">Save and add another</button><button class="btn accent" type="submit">Save animal</button></div>
      </form>`;
    if (V.add.imgs) { const im = $('#addimg'); im.src = V.add.url; im.classList.add('on'); }
    V.addCheck(false);
  };
  V.addCheck = showAll => {
    const d = V.capture(), e = {}; const t = V.add.touched; const all = !!showAll;
    if (!(d.tag || '').trim()) e.tag = T('tagReq'); else if (D.tagTaken(d.tag)) e.tag = T('tagDup');
    if (!d.sex) e.sex = T('sexReq'); if (!d.breed) e.breed = T('breedReq');
    let dob = '';
    if (d.mode === 'months') { const m = parseInt(d.months, 10); if (!(m >= 0 && m <= 400)) e.dob = 'Enter the age in months, from 0 to 400.'; else dob = addMonths(today(), -m); }
    else { if (!d.dob) e.dob = T('dobReq'); else if (d.dob > today()) e.dob = T('dobFuture'); else dob = d.dob; }
    if (d.origin === 'purchased' && d.acquired && d.acquired > today()) e.acquired = 'The purchase date cannot be in the future.';
    if (d.origin !== 'purchased' && d.mother && dob) { const m = ST.byId.get(d.mother); if (m && m.date_of_birth && m.date_of_birth >= dob) e.mother = 'The mother must be born before the offspring.'; }
    const key = k => ({ dob: 'dob', months: 'dob' }[k] || k);
    $$('[data-fld]', $('#addf')).forEach(el => { const k = el.dataset.fld, show = e[k] && (all || t.has(k)); el.classList.toggle('bad', !!show); const er = el.matches('.err') ? el : $('.err', el); if (er) er.textContent = show ? e[k] : ''; });
    const cp = $('#clsprev'); if (cp) { if (d.sex && dob) { const c = classify({ species: d.species, sex: d.sex, date_of_birth: dob, castrated: false, status: 'active' }, D.settings().thresholds, today(), {}); cp.innerHTML = `<i class="bi bi-diagram-3"></i><div>${c.label}<small>${ageText(dob, today())}${d.mode === 'months' ? ', estimated' : ''}. Updates automatically as the animal grows.</small></div>`; } else cp.innerHTML = '<i class="bi bi-diagram-3"></i><div>Choose sex and age to see the class.</div>'; }
    return { e, d, dob };
  };
  INP.addIn = debounce((el, ev) => {
    const n = ev.target.name; if (n) V.add.touched.add(n === 'months' ? 'dob' : n); V.addCheck(false);
    const d = V.capture(); if ((d.tag || d.notes)) localStorage.setItem(DRAFT, JSON.stringify(d));
  }, 150);
  CHG.addChg = (el, ev) => {
    const n = ev.target.name; if (!n) return; V.add.touched.add(n === 'months' ? 'dob' : n);
    if (['mode', 'origin'].includes(n)) { V.add.keep = V.capture(); return V.addForm(V.add.keep); }
    V.addCheck(false); const d = V.capture(); if (d.tag || d.notes) localStorage.setItem(DRAFT, JSON.stringify(d));
  };
  ACT.addSp = el => { const d = V.capture(); if (d.species === el.dataset.v) return; d.species = el.dataset.v; d.breed = ''; d.mother = ''; d.father = ''; V.add.keep = d; V.addForm(d); };
  ACT.addClear = () => { localStorage.removeItem(DRAFT); V.add.keep = null; V.add.imgs = null; V.add.restored = false; V.add.touched = new Set(); V.addForm({ species: 'cattle', sex: '', breed: '', origin: 'born_on_farm', mode: 'dob', tag: '' }); };
  CHG.addPhoto = el => {
    const f = el.files[0]; if (!f) return; const say = t => { const n = $('#add-ph'); if (n) n.textContent = t; };
    say('Preparing photo...'); V.add.imgs = null;
    V.add.busy = makeImages(f).then(imgs => {
      V.add.imgs = imgs; V.add.url = URL.createObjectURL(imgs.thumb); const im = $('#addimg'); if (im) { im.src = V.add.url; im.classList.add('on'); } say('Photo ready.');
    }).catch(() => { say('That photo could not be read. Try another.'); toast('That photo could not be read', 'err'); }).finally(() => { V.add.busy = null; });
    el.value = '';
  };
  FORM.add = async (f, ev) => {
    const more = ev.submitter && ev.submitter.dataset.more === '1';
    if (V.add.busy) await V.add.busy;                       // wait for the chosen photo to finish processing
    ['tag', 'sex', 'breed', 'dob', 'acquired', 'mother'].forEach(k => V.add.touched.add(k));
    const { e, d, dob } = V.addCheck(true); const first = Object.keys(e)[0]; if (first) { const el = $(`[data-fld="${first}"]`, f); el && el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); return toast(e[first], 'warn'); }
    const btn = $('button[type=submit]:not([data-more])', f); btn.disabled = true;
    try {
      const row = await D.addAnimal({ tag: d.tag, species: d.species, sex: d.sex, breed: d.breed, dob, estimated: d.mode === 'months', origin: d.origin, mother: d.mother || null, father: d.father || null, acquired: d.acquired, seller: d.seller, price: +d.price || 0, notes: d.notes, birthWeight: +d.birthWeight || null }, V.add.imgs);
      if (!row) { btn.disabled = false; return; }
      localStorage.removeItem(DRAFT); V.add.imgs = null; V.add.touched = new Set();
      toast(L.demo || Sync.online() ? `${row.tag_number} saved` : T('savedPending'), 'ok');
      if (more) { V.add.keep = { species: d.species, sex: '', breed: d.breed, origin: d.origin, mode: d.mode, dob: d.mode === 'dob' ? d.dob : '', months: d.months, mother: d.mother, tag: '' }; V.addForm(V.add.keep); V.add.keep = null; $('input[name=tag]').focus(); }
      else App.go('animal', { id: row.id });
    } catch (err) { btn.disabled = false; toast('Could not save: ' + err.message, 'err'); }
  };

  /* ---------- ACTIVITIES ---------- */
  V.render.activities = () => {
    const can = D.can('record_health') || D.can('edit_animals');
    $('#v-activities').innerHTML = `<div class="head rise">${seg([['list', 'List'], ['cal', 'Calendar']], S.actView, 'actView')}${can ? `<button class="btn accent small" data-act="newAct"><i class="bi bi-plus-lg"></i>New activity</button>` : ''}</div><div id="actbody"></div>`;
    V.actBody();
  };
  ACT.actView = el => { S.actView = el.dataset.v; V.render.activities(); };
  const actsOn = d => ST.acts.filter(a => a.date === d).sort((a, b) => a.type.localeCompare(b.type));
  V.actBody = () => {
    const el = $('#actbody'); if (!el) return;
    if (S.actView === 'list') {
      const fl = S.actFilter, rank = a => ({ overdue: 0, planned: 1, completed: 2, cancelled: 3 }[D.actState(a)]);
      const list = ST.acts.filter(a => !fl || D.actState(a) === fl).sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
      el.innerHTML = `<div class="row gap wrap mb">${[['', 'All'], ['overdue', 'Overdue'], ['planned', 'Planned'], ['completed', 'Completed'], ['cancelled', 'Cancelled']].map(([v, l]) => `<button class="chipbtn ${fl === v ? 'on' : ''}" data-act="actFilt" data-v="${v}">${l}</button>`).join('')}</div>
        <div class="card">${list.length ? list.slice(0, 120).map(actRow).join('') : empty('bi-calendar2-check', T('emptyActs'))}</div>`;
    } else {
      const m = S.calMode, c = S.calDate; let body = '', label = '';
      if (m === 'month') {
        const [y, mo] = c.split('-'), first = `${y}-${mo}-01`, dow = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, start = addDays(first, -dow); label = `${MONTHS[+mo - 1]} ${y}`;
        body = `<div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="dh">${x}</div>`).join('')}${Array.from({ length: 42 }, (_, i) => { const d = addDays(start, i), list = actsOn(d); return `<button class="dc ${d.slice(0, 7) !== `${y}-${mo}` ? 'dim' : ''} ${d === today() ? 'today' : ''} ${d === S.selDay ? 'sel' : ''}" data-act="calDay" data-d="${d}" aria-label="${fmtDate(d)}, ${list.length} activities"><b>${+d.slice(8)}</b><span class="dots">${list.slice(0, 6).map(a => `<i class="${D.actState(a)}"></i>`).join('')}</span></button>`; }).join('')}</div>
          ${S.selDay ? `<div class="card mt"><h3>${fmtDate(S.selDay)}</h3>${actsOn(S.selDay).map(actRow).join('') || '<p class="muted">Nothing on this day.</p>'}</div>` : ''}`;
      } else if (m === 'week') {
        const dow = (new Date(c + 'T00:00:00Z').getUTCDay() + 6) % 7, ws = addDays(c, -dow); label = `Week of ${fmtDate(ws)}`;
        body = `<div class="weekcols">${Array.from({ length: 7 }, (_, i) => { const d = addDays(ws, i); return `<div><b class="${d === today() ? 'green' : ''}">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]} ${+d.slice(8)}</b>${actsOn(d).map(a => `<button class="item" style="padding:.3rem 0" data-act="actOpen" data-id="${a.id}"><span class="ico ${{ overdue: 'red', planned: 'amber', completed: 'green', cancelled: 'ink' }[D.actState(a)]}" style="width:26px;height:26px;border-radius:8px"><i class="bi ${evIcon(a.type)}"></i></span></button>`).join('')}</div>`; }).join('')}</div>`;
      } else { label = fmtDate(c); body = `<div class="card">${actsOn(c).map(actRow).join('') || empty('bi-calendar2', 'Nothing on this day.')}</div>`; }
      el.innerHTML = `<div class="row between mb"><div class="row"><button class="ib" data-act="calNav" data-d="-1" aria-label="Previous"><i class="bi bi-chevron-left"></i></button><b style="min-width:150px;text-align:center">${label}</b><button class="ib" data-act="calNav" data-d="1" aria-label="Next"><i class="bi bi-chevron-right"></i></button></div>
        <div class="row gap"><button class="btn ghost small" data-act="calToday">Today</button>${seg([['month', 'Month'], ['week', 'Week'], ['day', 'Day']], m, 'calMode')}</div></div>${body}`;
    }
  };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  ACT.actFilt = el => { S.actFilter = el.dataset.v; V.actBody(); };
  ACT.calDay = el => { S.selDay = el.dataset.d; S.calDate = el.dataset.d; V.actBody(); };
  ACT.calMode = el => { S.calMode = el.dataset.v; V.actBody(); };
  ACT.calToday = () => { S.calDate = today(); S.selDay = today(); V.actBody(); };
  ACT.calNav = el => { const n = +el.dataset.d; S.calDate = S.calMode === 'month' ? addMonths(S.calDate.slice(0, 8) + '01', n) : addDays(S.calDate, n * (S.calMode === 'week' ? 7 : 1)); V.actBody(); };

  /* new activity: choose a type, then fill the form */
  ACT.newAct = () => V.activityChooser([]);
  V.activityChooser = pre => {
    const types = Object.keys(CFG.activityTypes).filter(t => t !== 'purchase' && (['sale', 'death', 'transfer'].includes(t) ? D.can('archive') : (D.can('record_health') || D.can('edit_animals'))));
    V.pre = pre; sheet(`<div class="typegrid">${types.map(t => `<button data-act="pickType" data-t="${t}"><i class="bi ${CFG.activityTypes[t].icon}"></i>${CFG.activityTypes[t].label}</button>`).join('')}</div>`, { title: 'What are you recording?' });
  };
  ACT.pickType = el => { closeSheet(); V.activityForm(el.dataset.t, V.pre || []); };

  V.pk = { sel: new Set(), q: '', sp: '', sex: '', notvax: false, type: '' };
  V.pool = type => ST.animals.filter(a => a.status === 'active' && (type !== 'castration' || (a.sex === 'male' && !a.castrated)));
  V.activityForm = (type, pre) => {
    V.pk = { sel: new Set(pre), q: '', sp: '', sex: '', notvax: false, type };
    const lab = CFG.activityTypes[type].label, planOk = !['sale', 'death', 'transfer'].includes(type);
    const spec = {
      vaccination: `<datalist id="vacs">${CFG.vaccines.map(v => `<option value="${esc(v.name)}">`).join('')}</datalist>
        <div class="two">${fld('Vaccine', `<input type="text" name="vaccine" list="vacs" required data-inp="vacPick" autocomplete="off">`)}${fld('Disease it protects against', '<input type="text" name="disease" required data-inp="pkRefresh">')}</div>
        <div class="two">${fld('Next vaccination date (optional)', '<input type="date" name="next_date">')}${fld('Withdrawal period in days (optional)', '<input type="number" name="withdrawal_days" min="0" inputmode="numeric">')}</div><label class="switch"><input type="checkbox" name="autonext" checked>Schedule the next dose automatically</label>`,
      deworming: `<div class="two">${fld('Product', '<input type="text" name="product" required>')}${fld('Dose', '<input type="text" name="dose">')}</div><div class="two">${fld('Next date (optional)', '<input type="date" name="next_date">')}${fld('Withdrawal period in days (optional)', '<input type="number" name="withdrawal_days" min="0">')}</div>`,
      treatment: `<div class="two">${fld('Condition treated', '<input type="text" name="condition" required>')}${fld('Medicine', '<input type="text" name="medicine" required>')}</div><div class="two">${fld('Dose', '<input type="text" name="dose">')}${fld('Withdrawal period in days', '<input type="number" name="withdrawal_days" min="0" inputmode="numeric">')}</div><p class="muted sm">The app warns before an animal under withdrawal is sold.</p>`,
      castration: `${fld('Method or notes', '<input type="text" name="method">')}<p class="muted sm">Only males that are not yet castrated are listed. Castration is recorded once.</p>`,
      weighing: '<p class="muted sm">Select the animals, then type each weight in kilograms.</p>',
      inspection: '', sale: `${fld('Reason', '<input type="text" name="reason" required value="Sold">')}<div class="two">${fld('Buyer', '<input type="text" name="buyer">')}${fld('Total price in UGX', '<input type="number" name="price" min="0" inputmode="numeric">')}</div>`,
      death: fld('Cause or reason', '<input type="text" name="reason" required>'), transfer: `${fld('Moved to', '<input type="text" name="buyer">')}${fld('Reason', '<input type="text" name="reason" required>')}`
    }[type] || '';
    sheet(`<form data-form="act" data-type="${type}" novalidate>
      ${planOk ? `<div class="choice"><label><input type="radio" name="status" value="completed" checked>Done</label><label><input type="radio" name="status" value="planned">Planned for later</label></div>` : '<input type="hidden" name="status" value="completed">'}
      ${fld('Date', `<input type="date" name="date" value="${today()}" required>`)}${spec}
      <div class="card"><div class="row between"><h3 style="margin:0">Animals <span class="muted sm" id="pk-count"></span></h3><div class="row gap"><button type="button" class="btn ghost small" data-act="pkAll">Select all shown</button><button type="button" class="btn ghost small" data-act="pkNone">Clear</button></div></div>
        <div class="toolbar"><div class="search"><i class="bi bi-search"></i><input type="search" placeholder="Search tag" data-inp="pkq"></div></div>
        <div class="row gap wrap mb">${[['', 'All'], ['cattle', 'Cattle'], ['goat', 'Goats']].map(([v, l]) => `<button type="button" class="chipbtn ${v === '' ? 'on' : ''}" data-act="pkSp" data-v="${v}">${l}</button>`).join('')}${[['female', 'Female'], ['male', 'Male']].map(([v, l]) => `<button type="button" class="chipbtn" data-act="pkSex" data-v="${v}">${l}</button>`).join('')}${type === 'vaccination' ? `<button type="button" class="chipbtn" data-act="pkVax">Not vaccinated against this disease</button>` : ''}</div>
        <div class="picker" id="pk-list"></div><div id="pk-weights" class="mt"></div></div>
      ${type !== 'sale' && type !== 'death' ? fld('Done by', `<input type="text" name="by" value="${esc(L.user && L.user.email || '')}">`) : ''}
      ${fld('Notes (optional)', '<textarea name="notes"></textarea>')}
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Save ${lab.toLowerCase()}</button></div></form>`, { title: lab, wide: true });
    V.pkList();
  };
  INP.vacPick = el => { const v = CFG.vaccines.find(x => x.name.toLowerCase() === el.value.trim().toLowerCase()); if (v) { const d = $('input[name=disease]', el.closest('form')); if (d && !d.value) d.value = v.disease; V.pkList(); } };
  INP.pkRefresh = debounce(() => V.pkList(), 200);
  INP.pkq = debounce(el => { V.pk.q = el.value; V.pkList(); }, 120);
  const chipSet = (el, sel) => { $$(sel, el.parentElement).forEach(b => b.classList.toggle('on', b === el && !b.classList.contains('on') ? true : (sel === '[data-act=pkSp]' && b === el))); };
  ACT.pkSp = el => { V.pk.sp = el.dataset.v; $$('[data-act=pkSp]', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); V.pkList(); };
  ACT.pkSex = el => { const on = !el.classList.contains('on'); $$('[data-act=pkSex]', el.parentElement).forEach(b => b.classList.remove('on')); el.classList.toggle('on', on); V.pk.sex = on ? el.dataset.v : ''; V.pkList(); };
  ACT.pkVax = el => { V.pk.notvax = !V.pk.notvax; el.classList.toggle('on', V.pk.notvax); V.pkList(); };
  ACT.pkAll = () => { V.pk.shown.forEach(a => V.pk.sel.add(a.id)); V.pkList(); };
  ACT.pkNone = () => { V.pk.sel.clear(); V.pkList(); };
  CHG.pkTog = el => { el.checked ? V.pk.sel.add(el.value) : V.pk.sel.delete(el.value); V.pkCount(); };
  V.pkCount = () => {
    const c = $('#pk-count'); if (c) c.textContent = `${V.pk.sel.size} selected`;
    const w = $('#pk-weights'); if (w && V.pk.type === 'weighing') {
      const keep = {}; $$('input[data-w]', w).forEach(i => { keep[i.dataset.w] = i.value; });
      w.innerHTML = V.pk.sel.size ? `<h3>Weights (kg)</h3>${[...V.pk.sel].map(id => { const a = ST.byId.get(id), last = D.weights(id).slice(-1)[0]; return `<label class="row between gap" style="padding:.3rem 0"><span><b>${esc(a.tag_number)}</b> <span class="muted sm">${last ? 'last ' + last.kg + ' kg' : ''}</span></span><input type="number" step="0.1" min="0" inputmode="decimal" style="max-width:130px" data-w="${id}" value="${esc(keep[id] || '')}" aria-label="Weight of ${esc(a.tag_number)}"></label>`; }).join('')}` : '';
    }
  };
  V.pkList = () => {
    const el = $('#pk-list'); if (!el) return; const p = V.pk, q = normTag(p.q), form = el.closest('form'), dis = form && $('input[name=disease]', form) ? $('input[name=disease]', form).value.trim() : '';
    p.shown = V.pool(p.type).filter(a => (!p.sp || a.species === p.sp) && (!p.sex || a.sex === p.sex) && (!q || a.tag_normalised.includes(q)) && (!p.notvax || !dis || !D.vaccinatedAgainst(a.id, dis))).sort(naturalSort);
    el.innerHTML = p.shown.length ? p.shown.slice(0, 300).map(a => `<label class="pk"><input type="checkbox" value="${a.id}" data-chg="pkTog" ${p.sel.has(a.id) ? 'checked' : ''}><b>${esc(a.tag_number)}</b><span class="s">${esc(a.breed)}, ${D.cls(a).label}</span></label>`).join('') + (p.shown.length > 300 ? '<p class="muted sm" style="padding:.5rem .8rem">Showing the first 300. Use search to narrow the list.</p>' : '') : '<p class="muted" style="padding:.8rem">No matching animals.</p>';
    V.pkCount();
  };
  FORM.act = async f => {
    const type = f.dataset.type, fd = new FormData(f), status = fd.get('status') || 'completed', date = fd.get('date'), ids = [...V.pk.sel], det = {}, per = {};
    const g = k => (fd.get(k) || '').toString().trim(), need = (k, msg) => { if (!g(k)) { toast(msg, 'warn'); return true; } };
    if (!date) return toast('Choose a date', 'warn'); if (status === 'completed' && date > today()) return toast('A completed activity cannot be in the future. Choose "Planned for later".', 'warn');
    if (type === 'vaccination') { if (need('vaccine', 'Enter the vaccine name') || need('disease', 'Enter the disease')) return; Object.assign(det, { vaccine: g('vaccine'), disease: g('disease'), next_date: g('next_date'), withdrawal_days: +g('withdrawal_days') || 0 }); }
    if (type === 'deworming') { if (need('product', 'Enter the product')) return; Object.assign(det, { product: g('product'), dose: g('dose'), next_date: g('next_date'), withdrawal_days: +g('withdrawal_days') || 0 }); }
    if (type === 'treatment') { if (need('condition', 'Enter the condition') || need('medicine', 'Enter the medicine')) return; Object.assign(det, { condition: g('condition'), medicine: g('medicine'), dose: g('dose'), withdrawal_days: +g('withdrawal_days') || 0 }); }
    if (type === 'castration') det.method = g('method');
    if (['sale', 'death', 'transfer'].includes(type)) { if (need('reason', 'Give a reason')) return; Object.assign(det, { reason: g('reason'), buyer: g('buyer'), price: +g('price') || 0 }); }
    let list = ids;
    if (type === 'weighing') { list = []; $$('input[data-w]', f).forEach(i => { const w = parseFloat(i.value); if (w > 0) { per[i.dataset.w] = { weight: w }; list.push(i.dataset.w); } }); if (!list.length) return toast('Enter at least one weight', 'warn'); }
    if (!list.length) return toast('Select at least one animal', 'warn');
    if (status === 'completed' && (type === 'sale' || type === 'transfer')) { const bad = list.map(id => ({ id, w: D.withdrawalEnd(id) })).filter(x => x.w); if (bad.length && !(await confirmBox({ title: 'Withdrawal period still running', text: `${bad.map(x => esc(D.tagLabel(x.id))).join(', ')} ${bad.length > 1 ? 'are' : 'is'} still within a withdrawal period after treatment. Selling now may be unsafe.`, ok: 'Continue anyway', danger: true }))) return; }
    if (type === 'sale' || type === 'death' || type === 'transfer') { if (!(await confirmBox({ title: `Record ${CFG.activityTypes[type].label.toLowerCase()} for ${list.length} animal${list.length > 1 ? 's' : ''}?`, text: 'They will leave the active herd. Their full history stays on record.', ok: 'Confirm', danger: true }))) return; }
    const btn = $('button[type=submit]', f); btn.disabled = true;
    try { await D.createActivity({ type, date, status, details: det, animalIds: list, per, notes: g('notes'), by: g('by'), autoNext: !!fd.get('autonext') }); closeSheet(); toast(`${CFG.activityTypes[type].label} saved`); } catch (e) { btn.disabled = false; toast(e.message, 'err'); }
  };

  /* activity detail */
  ACT.actOpen = el => V.actDetail(el.dataset.id);
  V.actDetail = id => {
    const a = ST.actById.get(id); if (!a) return; const d = a.details || {}, aas = ST.aaByAct.get(id) || [], st = D.actState(a), can = D.can('record_health') || D.can('edit_animals');
    const rows = Object.entries({ Vaccine: d.vaccine, Disease: d.disease, 'Next due': d.next_date && fmtDate(d.next_date), Product: d.product, Condition: d.condition, Medicine: d.medicine, Dose: d.dose, 'Withdrawal days': d.withdrawal_days, Reason: d.reason, Buyer: d.buyer, Price: d.price && money(d.price), Method: d.method, Seller: d.seller }).filter(([, v]) => v);
    sheet(`<div class="row gap wrap mb">${stPill(a)}<b>${fmtDate(a.date)}</b></div>${rows.length ? `<div class="kv mb">${rows.map(([k, v]) => `<div><small>${k}</small>${esc(v)}</div>`).join('')}</div>` : ''}
      ${a.performed_by ? `<p class="muted sm">By ${esc(a.performed_by)}</p>` : ''}${a.notes ? `<p>${esc(a.notes)}</p>` : ''}
      <h3>Animals (${aas.length})</h3><div class="picker">${aas.map(x => { const an = ST.byId.get(x.animal_id); return an ? `<div class="pk" data-act="open" data-id="${an.id}"><b>${esc(an.tag_number)}</b><span class="s">${x.weight_kg ? x.weight_kg + ' kg' : ''}${x.withdrawal_end ? ' withdrawal to ' + fmtDate(x.withdrawal_end) : ''}</span></div>` : ''; }).join('')}</div>
      <div class="row end gap wrap mt">${can && a.status === 'planned' ? `<button class="btn danger" data-act="actCancel" data-id="${id}">Cancel activity</button><button class="btn primary" data-act="actDone" data-id="${id}"><i class="bi bi-check-lg"></i>Mark as done</button>` : `<button class="btn ghost" data-act="closeSheet">Close</button>`}</div>`, { title: `${CFG.activityTypes[a.type].label}${actDetail(a) ? ': ' + actDetail(a) : ''}`, wide: true });
  };
  ACT.actCancel = async el => { if (await confirmBox({ title: 'Cancel this activity?', text: 'It stays on record as cancelled.', ok: 'Cancel activity', danger: true })) { await D.cancelActivity(el.dataset.id); closeAllSheets(); toast('Activity cancelled'); } };
  ACT.actDone = el => {
    const a = ST.actById.get(el.dataset.id), d = a.details || {}, animals = D.actAnimals(a.id); closeSheet();
    sheet(`<form data-form="done" data-id="${a.id}">${fld('Date done', `<input type="date" name="date" value="${today()}" max="${today()}" required>`)}
      ${a.type === 'vaccination' ? fld('Next vaccination date (optional)', `<input type="date" name="next" value="">`) : ''}
      ${a.type === 'weighing' ? `<h3>Weights (kg)</h3>${animals.map(x => `<label class="row between gap" style="padding:.3rem 0"><b>${esc(x.tag_number)}</b><input type="number" step="0.1" min="0" style="max-width:130px" data-w="${x.id}"></label>`).join('')}` : ''}
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Mark as done</button></div></form>`, { title: 'Mark as done' });
  };
  FORM.done = async f => {
    const fd = new FormData(f), per = {}; $$('input[data-w]', f).forEach(i => { if (parseFloat(i.value) > 0) per[i.dataset.w] = { weight: parseFloat(i.value) }; });
    await D.completeActivity(f.dataset.id, fd.get('date'), per, fd.get('next') === null ? undefined : fd.get('next')); closeAllSheets(); toast(T('saved'));
  };

  /* global search (top bar) */
  ACT.search = () => { sheet(`<div class="search toolbar"><input type="search" id="gs" placeholder="Type an ear tag" data-inp="gsearch" autocomplete="off" aria-label="Find an animal by ear tag"></div><div id="gs-out"></div>`, { title: 'Find an animal' }); };
  INP.gsearch = el => { const r = D.find(el.value); $('#gs-out').innerHTML = el.value.trim() ? (r.length ? r.map(a => `<button class="item" data-act="gsOpen" data-id="${a.id}"><span class="ico ink"><i class="bi bi-tag"></i></span><span class="tx"><b>${esc(a.tag_number)}</b><span>${esc(a.breed)}, ${cap(a.sex)}, ${D.age(a)}${a.status !== 'active' ? ', ' + a.status : ''}</span></span>${pill(D.cls(a).label, a.species)}</button>`).join('') : '<p class="muted">No animal with that tag.</p>') : ''; };
  ACT.gsOpen = el => { closeAllSheets(); App.go('animal', { id: el.dataset.id }); };

  window.V = V;
})();
