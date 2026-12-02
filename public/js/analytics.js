/* Analytics: dashboard calculations and charts, reports (PDF / Excel / CSV), backup export, herd import.
   Every number is calculated from real records. Overall counts each animal once, active animals only. */
(function () {
  const { ST } = D;
  const A = { charts: {} };
  const modeLabel = m => m === 'overall' ? 'animals' : CFG.species[m].label.toLowerCase();
  const months = n => Array.from({ length: n }, (_, i) => addMonths(today(), -(n - 1 - i)).slice(0, 7));
  const inMode = (a, m) => m === 'overall' || a.species === m;

  /* ---------- dashboard numbers ---------- */
  A.stats = mode => {
    const act = D.active(mode), t = today();
    const female = act.filter(a => a.sex === 'female').length;
    const overdueActs = ST.acts.filter(a => a.status === 'planned' && a.date < t && D.actAnimals(a.id).some(x => inMode(x, mode)));
    const classes = {};
    act.forEach(a => { const c = D.cls(a); const k = a.species + ':' + c.key; classes[k] = (classes[k] || 0) + 1; });
    const breeds = {}; act.forEach(a => { const k = mode === 'overall' ? `${a.breed} (${a.species === 'cattle' ? 'cattle' : 'goat'})` : a.breed; breeds[k] = (breeds[k] || 0) + 1; });
    const recent = act.filter(a => D.vaccinatedRecently(a.id)).length;
    const never = act.filter(a => !D.eventsFor(a.id, 'vaccination').some(e => e.act.status === 'completed')).length;
    const pregnant = ST.br.filter(b => b.kind === 'pregnancy' && b.status === 'active' && ST.byId.get(b.mother_id) && inMode(ST.byId.get(b.mother_id), mode)).length;
    return { total: act.length, female, male: act.length - female, overdue: overdueActs.length, classes, breeds, vaccinated: recent, never, notRecent: act.length - recent - never > 0 ? act.length - recent - never : 0, pregnant,
      recentRecords: [...ST.animals].filter(a => inMode(a, mode)).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || '')).slice(0, 5) };
  };
  A.insight = (mode, s) => {
    const parts = [`${s.total} active ${modeLabel(mode)}.`];
    parts.push(s.overdue ? `${s.overdue} task${s.overdue > 1 ? 's are' : ' is'} overdue.` : 'Nothing is overdue.');
    if (s.pregnant) parts.push(`${s.pregnant} pregnan${s.pregnant > 1 ? 'cies' : 'cy'} in progress.`);
    return parts.join(' ');
  };
  A.trend = mode => {
    const ms = months(12), z = () => ms.map(() => 0), born = z(), bought = z(), sold = z(), lost = z(), ix = d => (d ? ms.indexOf(d.slice(0, 7)) : -1);
    ST.animals.filter(a => inMode(a, mode)).forEach(a => {
      if (a.origin === 'born_on_farm' && ix(a.date_of_birth) >= 0) born[ix(a.date_of_birth)]++;
      if (a.origin === 'purchased' && ix(a.acquired_date) >= 0) bought[ix(a.acquired_date)]++;
      if (a.status === 'sold' && ix(a.status_date) >= 0) sold[ix(a.status_date)]++;
      if (a.status === 'deceased' && ix(a.status_date) >= 0) lost[ix(a.status_date)]++;
    });
    return { ms, born, bought, sold, lost };
  };
  A.actsPerMonth = mode => { const ms = months(6), c = ms.map(() => 0); ST.acts.filter(a => a.status === 'completed' && D.actAnimals(a.id).some(x => inMode(x, mode))).forEach(a => { const i = ms.indexOf(a.date.slice(0, 7)); if (i >= 0) c[i]++; }); return { ms, c }; };

  /* ---------- charts: built-in SVG/HTML (no library, no download, works offline on every phone) ---------- */
  A.destroy = () => { A.charts = {}; };
  const nice = max => { const step = Math.max(1, Math.ceil(max / 4)); return { step, top: step * Math.ceil(max / step) }; };
  const legendRow = items => `<div class="lg-row">${items.map(([l, c]) => `<span><i class="dotc" style="background:${c}"></i>${esc(l)}</span>`).join('')}</div>`;
  const place = (root, id, html, label) => {
    const old = $('#' + id, root); if (!old) return;
    const box = old.closest('.chart'); if (box) box.style.height = 'auto';
    const d = document.createElement('div'); d.id = id; d.className = 'svgchart'; d.setAttribute('role', 'img'); d.setAttribute('aria-label', label); d.innerHTML = html; old.replaceWith(d);
  };
  const donut = (labels, data, colors) => {
    const total = data.reduce((a, b) => a + b, 0), R = 50, C = 2 * Math.PI * R; let off = 0, arcs = '';
    if (total > 0) data.forEach((v, i) => { if (!v) return; const len = v / total * C; arcs += `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${colors[i]}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"><title>${esc(labels[i])}: ${v}</title></circle>`; off += len; });
    else arcs = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="#E6DECC" stroke-width="22"/>`;
    return `<div class="dn"><svg viewBox="0 0 140 140" class="dn-svg" aria-hidden="true">${arcs}<text x="70" y="72" text-anchor="middle" class="dn-n">${total}</text><text x="70" y="90" text-anchor="middle" class="dn-s">total</text></svg>
      <ul class="dn-lg">${labels.map((l, i) => `<li><i class="dotc" style="background:${colors[i]}"></i><span class="lg-l">${esc(l)}</span><b>${data[i]}</b></li>`).join('')}</ul></div>`;
  };
  /* vertical bars; stacked when several series. series: [{label,color,data}] */
  const bars = (labels, series, h = 190) => {
    const W = 340, L = 28, R = 6, T = 16, B = 24, n = labels.length, tot = labels.map((_, i) => series.reduce((a, x) => a + (x.data[i] || 0), 0));
    const max = Math.max(...tot, 0); if (!max) return '<p class="muted nodata">No records to show yet</p>';
    const { step, top } = nice(max), ih = h - T - B, band = (W - L - R) / n, bw = Math.min(26, band * .66), y = v => T + ih - (v / top) * ih;
    let g = '', k = 0; for (let v = 0; v <= top; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L - 5}" y="${y(v) + 3}" text-anchor="end" class="ax">${v}</text>`;
    const skip = n > 8 ? 2 : 1;
    labels.forEach((lb, i) => {
      const cx = L + band * i + band / 2; let acc = 0;
      series.forEach(sr => { const v = sr.data[i] || 0; if (!v) return; const y1 = y(acc + v), y0 = y(acc); g += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, y0 - y1).toFixed(1)}" rx="3" fill="${sr.color}"><title>${esc(lb)} - ${esc(sr.label)}: ${v}</title></rect>`; acc += v; });
      if (tot[i]) g += `<text x="${cx.toFixed(1)}" y="${(y(tot[i]) - 4).toFixed(1)}" text-anchor="middle" class="ax val">${tot[i]}</text>`;
      if (i % skip === (n - 1) % skip) g += `<text x="${cx.toFixed(1)}" y="${h - 7}" text-anchor="middle" class="ax">${esc(lb)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${h}" class="bar-svg" aria-hidden="true">${g}</svg>` + (series.length > 1 ? legendRow(series.map(x => [x.label, x.color])) : '');
  };
  /* horizontal bars for age classes (long names read better sideways) */
  const hbars = (labels, series) => {
    const tot = labels.map((_, i) => series.reduce((a, x) => a + (x.data[i] || 0), 0)), max = Math.max(...tot, 0); if (!max) return '<p class="muted nodata">No records to show yet</p>';
    return `<div class="hb">${labels.map((l, i) => `<div class="hb-r"><span class="hb-l">${esc(l)}</span><span class="hb-t">${series.map(sr => sr.data[i] ? `<i style="width:${(sr.data[i] / max * 100).toFixed(1)}%;background:${sr.color}" title="${esc(sr.label)}: ${sr.data[i]}"></i>` : '').join('')}</span><b>${tot[i]}</b></div>`).join('')}</div>` + (series.length > 1 ? legendRow(series.map(x => [x.label, x.color])) : '');
  };
  A.draw = (mode, root) => {
    A.destroy(); const s = A.stats(mode), P = CFG.palette;
    const safe = (id, label, f) => { try { place(root, id, f(), label); } catch (e) { console.error('Chart ' + id + ' failed', e); place(root, id, '<p class="muted nodata">This chart could not be drawn.</p>', label); } };
    safe('ch-sex', 'Sex split', () => donut(['Female', 'Male'], [s.female, s.male], [P[1], P[0]]));
    const sps = mode === 'overall' ? ['cattle', 'goat'] : [mode], keys = [];
    sps.forEach(sp => ORDER[sp].forEach(k => { if (s.classes[sp + ':' + k]) keys.push(sp + ':' + k); }));
    const cl = [...new Set(keys.map(k => k.split(':')[1]))];
    safe('ch-age', 'Age classes', () => hbars(cl.map(k => LABEL[k]), sps.map(sp => ({ label: CFG.species[sp].label, color: CFG.species[sp].color, data: cl.map(k => s.classes[sp + ':' + k] || 0) }))));
    const bl = Object.keys(s.breeds); safe('ch-breed', 'Breeds', () => donut(bl, bl.map(b => s.breeds[b]), bl.map((_, i) => P[(i + 1) % P.length])));
    const tr = A.trend(mode);
    safe('ch-trend', 'Births, purchases, sales and losses', () => bars(tr.ms.map(monthLabel), [{ label: 'Born', color: P[6], data: tr.born }, { label: 'Purchased', color: P[1], data: tr.bought }, { label: 'Sold', color: P[4], data: tr.sold }, { label: 'Lost', color: P[5], data: tr.lost }], 210));
    safe('ch-vax', 'Vaccination coverage', () => donut(['Vaccinated (12 mo)', 'Not recent', 'Never'], [s.vaccinated, s.notRecent, s.never], [P[6], P[4], P[5]]));
    const ap = A.actsPerMonth(mode); safe('ch-acts', 'Activities per month', () => bars(ap.ms.map(monthLabel), [{ label: 'Completed activities', color: P[1], data: ap.c }], 190));
  };

  /* ---------- reports ---------- */
  const ts = a => a.tag_number;
  const exitWord = { sold: 'Sold', deceased: 'Died', transferred: 'Transferred' };
  A.REPORTS = {
    herd: { title: 'Herd register', ic: 'bi-journal-text', desc: 'All animals with class, age and status.', build: () => ({ cols: ['Tag', 'Species', 'Sex', 'Breed', 'Class', 'Age', 'Date of birth', 'Castrated', 'Status', 'Origin', 'Mother'], rows: ST.animals.slice().sort((a, b) => a.tag_normalised.localeCompare(b.tag_normalised, undefined, { numeric: true })).map(a => [ts(a), CFG.species[a.species].one, cap(a.sex), a.breed, D.cls(a).label, D.age(a), a.date_of_birth ? fmtDate(a.date_of_birth) + (a.age_is_estimated ? ' (est.)' : '') : '', a.castrated ? 'Yes' : '', cap(a.status), a.origin === 'purchased' ? 'Purchased' : 'Born on farm', a.mother_id ? D.tagLabel(a.mother_id) : '']) }) },
    vacc: { title: 'Vaccination register', ic: 'bi-shield-plus', desc: 'Done and planned vaccinations per animal.', build: () => ({ cols: ['Tag', 'Vaccine', 'Disease', 'Date', 'Status', 'Given by'], rows: ST.aa.map(x => ({ x, a: ST.actById.get(x.activity_id), an: ST.byId.get(x.animal_id) })).filter(r => r.a && r.an && r.a.type === 'vaccination' && r.a.status !== 'cancelled').sort((p, q) => q.a.date.localeCompare(p.a.date)).map(r => [ts(r.an), (r.a.details || {}).vaccine || '', (r.a.details || {}).disease || '', fmtDate(r.a.date), D.actState(r.a) === 'overdue' ? 'Overdue' : cap(r.a.status), r.a.performed_by || '']) }) },
    treat: { title: 'Treatment and withdrawal', ic: 'bi-bandaid', desc: 'Treatments and when meat or milk is safe again.', build: () => ({ cols: ['Tag', 'Date', 'Condition', 'Medicine', 'Withdrawal ends', 'Status'], rows: ST.aa.map(x => ({ x, a: ST.actById.get(x.activity_id), an: ST.byId.get(x.animal_id) })).filter(r => r.a && r.an && (r.a.type === 'treatment' || r.x.withdrawal_end) && r.a.status === 'completed').sort((p, q) => q.a.date.localeCompare(p.a.date)).map(r => [ts(r.an), fmtDate(r.a.date), (r.a.details || {}).condition || (r.a.details || {}).disease || '', (r.a.details || {}).medicine || (r.a.details || {}).vaccine || '', r.x.withdrawal_end ? fmtDate(r.x.withdrawal_end) : '', r.x.withdrawal_end && r.x.withdrawal_end >= today() ? 'Under withdrawal' : 'Clear']) }) },
    breed: { title: 'Breeding and births', ic: 'bi-heart-pulse', desc: 'Matings, pregnancies and births.', build: () => ({ cols: ['Date', 'Event', 'Mother', 'Sire', 'Expected', 'Status', 'Offspring'], rows: ST.br.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(b => [fmtDate(b.date), cap(b.kind), D.tagLabel(b.mother_id), b.father_id ? D.tagLabel(b.father_id) : 'Unknown', b.expected_date ? fmtDate(b.expected_date) : '', cap(b.status), ((b.details || {}).offspring || []).map(o => `${o.tag} (${o.outcome === 'stillborn' ? 'stillborn' : o.sex})`).join(', ')]) }), range: false },
    move: { title: 'Population movement', ic: 'bi-arrow-left-right', desc: 'Births, purchases, sales and losses in a period.', range: true, build: o => {
      const from = o.from, to = o.to, ev = [];
      ST.animals.forEach(a => {
        if (a.origin === 'born_on_farm' && a.date_of_birth) ev.push([a.date_of_birth, ts(a), 'Born', a.mother_id ? 'Mother ' + D.tagLabel(a.mother_id) : '']);
        if (a.origin === 'purchased' && a.acquired_date) ev.push([a.acquired_date, ts(a), 'Purchased', '']);
        if (a.status !== 'active' && a.status_date) ev.push([a.status_date, ts(a), exitWord[a.status] || cap(a.status), a.status_reason || '']);
      });
      return { cols: ['Date', 'Tag', 'Event', 'Detail'], rows: ev.filter(e => e[0] >= from && e[0] <= to).sort((a, b) => b[0].localeCompare(a[0])).map(e => [fmtDate(e[0]), e[1], e[2], e[3]]) };
    } },
    growth: { title: 'Growth report', ic: 'bi-graph-up-arrow', desc: 'Weights and average daily gain.', build: () => ({ cols: ['Tag', 'Class', 'Weighings', 'First weight (kg)', 'Latest weight (kg)', 'Latest date', 'Daily gain (kg/day)'], rows: D.active('overall').map(a => ({ a, w: D.weights(a.id) })).filter(r => r.w.length).map(r => { const g = D.adg(r.a.id); return [ts(r.a), D.cls(r.a).label, r.w.length, r.w[0].kg, r.w[r.w.length - 1].kg, fmtDate(r.w[r.w.length - 1].date), g === null ? '' : g.toFixed(2)]; }) }) },
    acts: { title: 'Activity report', ic: 'bi-calendar-check', desc: 'Completed, planned and overdue work.', range: true, build: o => ({ cols: ['Date', 'Activity', 'Detail', 'Animals', 'Status'], rows: ST.acts.filter(a => a.date >= o.from && a.date <= o.to).sort((a, b) => b.date.localeCompare(a.date)).map(a => [fmtDate(a.date), CFG.activityTypes[a.type].label, (a.details || {}).vaccine || (a.details || {}).medicine || (a.details || {}).product || (a.details || {}).reason || '', (ST.aaByAct.get(a.id) || []).length, D.actState(a) === 'overdue' ? 'Overdue' : cap(a.status)]) }) }
  };
  const rangeDefault = () => ({ from: addMonths(today(), -12), to: addDays(today(), 60) });
  A.openReport = (id, o) => {
    const R = A.REPORTS[id]; o = o || rangeDefault(); const r = R.build(o); A.cur = { id, title: R.title, r };
    const rng = R.range ? `<div class="row gap wrap"><label class="fld sm"><span class="lb">From</span><input type="date" id="rp-from" value="${o.from}" data-chg="repRange"></label><label class="fld sm"><span class="lb">To</span><input type="date" id="rp-to" value="${o.to}" data-chg="repRange"></label></div>` : '';
    const html = `${rng}<div id="repdoc"><div class="rep-h"><b>${esc(D.farmName())}</b><span>${esc(R.title)}. Created ${fmtDate(today())}</span></div>
      <div class="tblwrap"><table class="tbl"><thead><tr>${r.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.rows.length ? r.rows.map(x => `<tr>${x.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${r.cols.length}" class="muted">No records for this report yet.</td></tr>`}</tbody></table></div></div>
      <p class="muted sm">${r.rows.length} row${r.rows.length === 1 ? '' : 's'}. Reports are built from the records on this device, so they work offline.</p>
      <div class="row gap wrap"><button class="btn primary" data-act="repPdf"><i class="bi bi-file-earmark-pdf"></i>PDF</button><button class="btn ghost" data-act="repXlsx"><i class="bi bi-file-earmark-excel"></i>Excel</button><button class="btn ghost" data-act="repCsv"><i class="bi bi-filetype-csv"></i>CSV</button></div>`;
    if (A.repSheet && document.body.contains(A.repSheet)) $('.sh-body', A.repSheet).innerHTML = html; else A.repSheet = sheet(html, { title: R.title, wide: true, onclose: () => { A.repSheet = null; } });
  };
  CHG.repRange = () => A.openReport(A.cur.id, { from: $('#rp-from').value, to: $('#rp-to').value });
  const fname = ext => `${A.cur.title.replace(/\W+/g, '_')}_${today()}.${ext}`;
  ACT.repPdf = async () => {
    if (typeof html2pdf === 'undefined') return toast('PDF export needs the PDF library. Connect once to load it, then retry.', 'warn');
    const target = $('#repdoc'); if (!target) return toast('The report is no longer open. Reopen it and retry.', 'warn');
    try {
      toast('Preparing PDF', 'ok');
      await html2pdf().set({
        margin: 8, filename: fname('pdf'),
        jsPDF: { unit: 'mm', format: 'a4', orientation: A.cur.r.cols.length > 6 ? 'landscape' : 'portrait' },
        html2canvas: { scale: Math.min(2, (window.devicePixelRatio || 1) * 0.75), useCORS: true, scrollY: 0 },
        pagebreak: { mode: ['css', 'legacy'] }
      }).from(target).save();
    } catch (e) {
      console.error('PDF export failed', e);
      toast('PDF could not be created on this device. Try CSV, or use a desktop browser.', 'err');
    }
  };
  ACT.repCsv = () => download(fname('csv'), new Blob(['\ufeff' + csvText([A.cur.r.cols, ...A.cur.r.rows])], { type: 'text/csv' }));
  ACT.repXlsx = () => {
    if (typeof XLSX === 'undefined') return toast('Excel export needs the spreadsheet library. Connect once to load it, then retry.', 'warn');
    try {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([A.cur.r.cols, ...A.cur.r.rows]), A.cur.title.slice(0, 30));
      const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      download(fname('xlsx'), new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    } catch (e) {
      console.error('Excel export failed', e);
      toast('Excel export failed on this device. Try CSV instead.', 'err');
    }
  };

  A.animalReport = id => {
    const a = ST.byId.get(id); if (!a) return; const c = D.cls(a), w = D.weights(id), v = D.eventsFor(id).filter(e => e.act.status === 'completed');
    A.cur = { id: 'animal', title: 'Animal report ' + a.tag_number, r: { cols: [], rows: [] } };
    sheet(`<div id="repdoc"><div class="rep-h"><b>${esc(D.farmName())}</b><span>Animal report. Created ${fmtDate(today())}</span></div>
      <h2>${esc(a.tag_number)}</h2><table class="tbl kv"><tbody>
      <tr><th>Species</th><td>${CFG.species[a.species].one}</td><th>Sex</th><td>${cap(a.sex)}</td></tr>
      <tr><th>Breed</th><td>${esc(a.breed)}</td><th>Class</th><td>${c.label}</td></tr>
      <tr><th>Date of birth</th><td>${fmtDate(a.date_of_birth)}${a.age_is_estimated ? ' (estimated)' : ''}</td><th>Age</th><td>${D.age(a)}</td></tr>
      <tr><th>Status</th><td>${cap(a.status)}${a.status_date ? ' on ' + fmtDate(a.status_date) : ''}</td><th>Castrated</th><td>${a.castrated ? 'Yes, ' + fmtDate(a.castration_date) : 'No'}</td></tr>
      <tr><th>Mother</th><td>${a.mother_id ? esc(D.tagLabel(a.mother_id)) : '-'}</td><th>Father</th><td>${a.father_id ? esc(D.tagLabel(a.father_id)) : '-'}</td></tr></tbody></table>
      <h3>Health and activity history</h3><table class="tbl"><thead><tr><th>Date</th><th>Activity</th><th>Detail</th><th>Withdrawal ends</th></tr></thead><tbody>
      ${v.length ? v.map(e => `<tr><td>${fmtDate(e.act.date)}</td><td>${CFG.activityTypes[e.act.type].label}</td><td>${esc((e.act.details || {}).vaccine || (e.act.details || {}).medicine || (e.act.details || {}).disease || (e.act.details || {}).reason || (e.aa.weight_kg ? e.aa.weight_kg + ' kg' : ''))}</td><td>${e.aa.withdrawal_end ? fmtDate(e.aa.withdrawal_end) : ''}</td></tr>`).join('') : '<tr><td colspan="4" class="muted">No activities recorded.</td></tr>'}</tbody></table>
      ${w.length ? `<h3>Weights</h3><p>${w.map(x => `${fmtDate(x.date)}: ${x.kg} kg`).join('; ')}</p>` : ''}</div>
      <div class="row gap"><button class="btn primary" data-act="repPdf"><i class="bi bi-file-earmark-pdf"></i>Save as PDF</button></div>`, { title: 'Animal report', wide: true });
    A.cur.r = { cols: ['x'], rows: [] };
  };

  /* ---------- backup (works offline) ---------- */
  A.exportAll = async () => {
    const out = { app: 'farm-tracker', version: CFG.VERSION, exported: nowIso(), farm_id: L.farmId };
    for (const t of L.SYNCED) out[t] = await L.db[t].toArray();
    out.pending_changes = await L.db.outbox.count();
    download(`farm-tracker-backup-${today()}.json`, new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })); toast('Backup file saved');
  };

  /* ---------- herd import (CSV / Excel) with preview and duplicate-tag check ---------- */
  const H = { tag: ['tag', 'eartag', 'tagnumber', 'tagno', 'id'], species: ['species', 'type', 'animal'], sex: ['sex', 'gender'], breed: ['breed'], dob: ['dob', 'dateofbirth', 'birthdate', 'born'], months: ['agemonths', 'age', 'estimatedmonths', 'months'], origin: ['origin', 'source'], mother: ['mother', 'mothertag', 'dam'], notes: ['notes', 'note', 'comments'] };
  const key = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  const pick = (row, name) => { for (const k of Object.keys(row)) if (H[name].includes(key(k))) return row[k]; return ''; };
  const toDate = v => {
    if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
    v = String(v || '').trim(); if (!v) return ''; let m;
    if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    if ((m = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return 'bad';
  };
  A.importSheet = () => {
    if (!D.need('edit_animals')) return;
    sheet(`<p class="muted">Upload a CSV or Excel file with one animal per row. Columns: tag, species (cattle or goat), sex, breed, date of birth (YYYY-MM-DD) or age in months, origin, mother tag, notes.</p>
      <div class="row gap wrap"><input type="file" id="imp-file" accept=".csv,.xlsx,.xls" data-chg="impFile" class="file"><button class="btn ghost" data-act="impTemplate"><i class="bi bi-download"></i>Template</button></div><div id="imp-out"></div>`, { title: 'Import herd', wide: true });
  };
  ACT.impTemplate = () => download('farm-tracker-import-template.csv', new Blob([csvText([['tag', 'species', 'sex', 'breed', 'date of birth', 'age in months', 'origin', 'mother tag', 'notes'], ['COW-101', 'cattle', 'female', 'Ankole', '2024-03-15', '', 'born on farm', '', ''], ['GOAT-101', 'goat', 'male', 'Boer', '', '14', 'purchased', '', 'Bought at market']])], { type: 'text/csv' }));
  CHG.impFile = async el => {
    const f = el.files[0]; if (!f) return; if (typeof XLSX === 'undefined') return toast('Import needs the SheetJS library. Connect once to load it.', 'warn');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true }), rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    const seen = new Set(), list = rows.map((r, i) => {
      const tag = String(pick(r, 'tag')).trim(), sp0 = key(pick(r, 'species')), sx0 = key(pick(r, 'sex')), errs = [], warn = [];
      const sp = /^(cow|cattle|cow|bull|heifer|calf)/.test(sp0) ? 'cattle' : /^goat/.test(sp0) ? 'goat' : ''; const sex = /^(f|female)/.test(sx0) ? 'female' : /^(m|male)/.test(sx0) ? 'male' : '';
      const breedIn = String(pick(r, 'breed')).trim(), breed = sp ? D.breeds(sp).find(b => b.toLowerCase() === breedIn.toLowerCase()) : '';
      let dob = toDate(pick(r, 'dob')), est = false; const mo = parseInt(pick(r, 'months'), 10);
      if (dob === 'bad') { errs.push('Date not recognised'); dob = ''; }
      if (!dob && mo >= 0) { dob = addMonths(today(), -mo); est = true; }
      if (!tag) errs.push('Tag missing'); if (!sp) errs.push('Species must be cattle or goat'); if (!sex) errs.push('Sex must be male or female'); if (sp && !breed) errs.push('Breed not in the ' + sp + ' list');
      if (!dob && !errs.length) errs.push('Needs a date of birth or age in months'); if (dob && dob > today()) errs.push('Date of birth is in the future');
      const n = normTag(tag); if (n && seen.has(n)) errs.push('Duplicate tag in this file'); seen.add(n); if (n && D.tagTaken(tag)) errs.push('Tag already used by an active animal');
      const mt = String(pick(r, 'mother')).trim(); if (mt && !D.tagTaken(mt) && !rows.some((x, j) => j < i && normTag(String(pick(x, 'tag'))) === normTag(mt))) warn.push('Mother tag not found');
      return { i: i + 2, tag, sp, sex, breed, dob, est, origin: /purch|bought/i.test(String(pick(r, 'origin'))) ? 'purchased' : 'born_on_farm', mother: mt, notes: String(pick(r, 'notes')), errs, warn };
    });
    A.imp = list; const ok = list.filter(x => !x.errs.length).length;
    $('#imp-out').innerHTML = `<p><b>${ok}</b> of ${list.length} rows are ready to import. ${list.length - ok ? `<span class="red">${list.length - ok} need fixing and will be skipped.</span>` : ''}</p>
      <div class="tblwrap short"><table class="tbl"><thead><tr><th>Row</th><th>Tag</th><th>Species</th><th>Sex</th><th>Breed</th><th>Born</th><th>Check</th></tr></thead><tbody>${list.slice(0, 200).map(x => `<tr class="${x.errs.length ? 'bad' : ''}"><td>${x.i}</td><td>${esc(x.tag)}</td><td>${x.sp}</td><td>${x.sex}</td><td>${esc(x.breed)}</td><td>${x.dob ? fmtDate(x.dob) + (x.est ? ' (est.)' : '') : ''}</td><td>${x.errs.length ? pill(x.errs.join('. '), 'red', 'bi-x-circle') : x.warn.length ? pill(x.warn.join('. '), 'amber', 'bi-exclamation-triangle') : pill('Ready', 'green', 'bi-check-circle')}</td></tr>`).join('')}</tbody></table></div>
      <div class="row end gap"><button class="btn primary" data-act="impGo" ${ok ? '' : 'disabled'}>Import ${ok} animal${ok === 1 ? '' : 's'}</button></div>`;
  };
  ACT.impGo = async el => {
    el.disabled = true; const good = A.imp.filter(x => !x.errs.length); let n = 0;
    for (const x of good) {
      const m = x.mother ? ST.animals.find(a => a.tag_normalised === normTag(x.mother) && a.sex === 'female') : null;
      await D.addAnimal({ tag: x.tag, species: x.sp, sex: x.sex, breed: x.breed, dob: x.dob, estimated: x.est, origin: x.origin, mother: m ? m.id : null, notes: x.notes }); n++;
    }
    closeSheet(); toast(`${n} animal${n === 1 ? '' : 's'} imported`); L.emit();
  };

  /* ---------- local notifications (never relied on alone) ---------- */
  A.notify = async () => {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !D.settings().notify) return;
    const k = 'notified_' + today(); if (await L.meta(k, false)) return;
    const al = D.alerts().filter(a => a.lvl === 'red' || a.lvl === 'amber'); if (!al.length) return;
    const reg = await navigator.serviceWorker.getRegistration(); const body = al.slice(0, 3).map(a => a.txt).join('. ');
    if (reg) reg.showNotification('Farm Tracker', { body, tag: 'ft-daily', icon: 'assets/icon.svg' }); else new Notification('Farm Tracker', { body });
    await L.setMeta(k, true);
  };

  const { LABEL, ORDER } = window;
  window.A = A;
})();
