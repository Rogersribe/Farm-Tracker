/* Breeding and offspring: mating, pregnancy (expected delivery), birth (twins, stillborn), automatic offspring records. */
(function () {
  const { ST } = D, V = window.V;
  const B = {};
  const gest = sp => D.settings().gestation[sp];
  const can = () => D.can('register_births');

  /* a single offspring registered from "Add offspring": close the pregnancy and write the birth record */
  B.attachBirth = async a => {
    const preg = ST.br.filter(b => b.kind === 'pregnancy' && b.status === 'active' && b.mother_id === a.mother_id).sort((x, y) => y.date.localeCompare(x.date))[0];
    const same = ST.br.find(b => b.kind === 'birth' && b.mother_id === a.mother_id && b.date === a.date_of_birth);
    const off = { animal_id: a.id, tag: a.tag_number, sex: a.sex, weight: a.birth_weight, outcome: 'alive' };
    if (same) await L.update('breeding_records', same.id, { details: Object.assign({}, same.details, { offspring: [...((same.details || {}).offspring || []), off] }) });
    else await L.insert('breeding_records', { kind: 'birth', mother_id: a.mother_id, father_id: (preg && preg.father_id) || a.father_id || null, date: a.date_of_birth, method: null, expected_date: null, status: 'closed', details: { offspring: [off], pregnancy_id: preg ? preg.id : null }, notes: '' });
    if (preg) { await L.update('breeding_records', preg.id, { status: 'closed' }); if (!a.father_id && preg.father_id) await L.update('animals', a.id, { father_id: preg.father_id }); }
    await D.refresh();
  };

  /* ---------- view ---------- */
  V.render.breeding = () => {
    const root = $('#v-breeding'), t = today(), yr = t.slice(0, 4), mo = t.slice(0, 7);
    const births = ST.br.filter(b => b.kind === 'birth'), offs = b => ((b.details || {}).offspring || []);
    const count = (list, f) => list.reduce((n, b) => n + offs(b).filter(f).length, 0);
    const preg = ST.br.filter(b => b.kind === 'pregnancy' && b.status === 'active').sort((a, b) => a.expected_date.localeCompare(b.expected_date));
    const open = ST.br.filter(b => b.kind === 'mating' && b.status === 'open').sort((a, b) => b.date.localeCompare(a.date));
    const recent = ST.br.filter(b => b.kind !== 'pregnancy' || b.status !== 'active').sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12);
    root.innerHTML = `<div class="head rise"><h2 style="margin:0">Breeding and offspring</h2>${can() ? `<div class="row gap wrap"><button class="btn ghost small" data-act="mateNew"><i class="bi bi-heart"></i>Record mating</button><button class="btn accent small" data-act="birthNew"><i class="bi bi-plus-lg"></i>Register birth</button></div>` : ''}</div>
      <div class="kpis"><div class="kpi rise" style="--i:1"><div class="n" data-n="${preg.length}">0</div><div class="l">Pregnant</div></div>
        <div class="kpi rise" style="--i:2"><div class="n" data-n="${count(births.filter(b => (b.date || '').startsWith(mo)), o => o.outcome !== 'stillborn')}">0</div><div class="l">Born this month</div></div>
        <div class="kpi rise" style="--i:3"><div class="n" data-n="${count(births.filter(b => (b.date || '').startsWith(yr)), o => o.outcome !== 'stillborn')}">0</div><div class="l">Born this year</div></div>
        <div class="kpi rise" style="--i:4"><div class="n">${count(births.filter(b => (b.date || '').startsWith(yr)), o => o.sex === 'female' && o.outcome !== 'stillborn')} F / ${count(births.filter(b => (b.date || '').startsWith(yr)), o => o.sex === 'male' && o.outcome !== 'stillborn')} M</div><div class="l">Offspring this year</div></div></div>
      <div class="card"><h3>Expected deliveries</h3>${preg.length ? preg.map(b => { const left = diffDays(t, b.expected_date); return `<button class="item" data-act="pregOpen" data-id="${b.id}"><span class="ico ${left < 0 ? 'red' : left <= 14 ? 'amber' : 'green'}"><i class="bi bi-heart-pulse"></i></span><span class="tx"><b>${esc(D.tagLabel(b.mother_id))}</b><span>Due ${fmtDate(b.expected_date)}${b.father_id ? ', sire ' + esc(D.tagLabel(b.father_id)) : ''}</span></span>${pill(left < 0 ? `${-left} days late` : left === 0 ? 'Today' : `in ${left} days`, left < 0 ? 'red' : left <= 14 ? 'amber' : 'green')}</button>`; }).join('') : '<p class="muted">No pregnancies recorded. Record a mating, then confirm the pregnancy to get an expected delivery date.</p>'}</div>
      ${open.length ? `<div class="card"><h3>Matings waiting for confirmation</h3>${open.map(b => `<div class="item" style="cursor:default"><span class="ico ink"><i class="bi bi-heart"></i></span><span class="tx"><b>${esc(D.tagLabel(b.mother_id))}</b><span>Mated ${fmtDate(b.date)}${b.father_id ? ' with ' + esc(D.tagLabel(b.father_id)) : ''}</span></span>${can() ? `<button class="btn small primary" data-act="mateYes" data-id="${b.id}">Pregnant</button><button class="btn small ghost" data-act="mateNo" data-id="${b.id}">Not pregnant</button>` : ''}</div>`).join('')}</div>` : ''}
      <div class="card"><h3>Recent breeding records</h3>${recent.length ? recent.map(b => `<div class="item" style="cursor:default"><span class="ico ink"><i class="bi bi-${b.kind === 'birth' ? 'stars' : 'heart'}"></i></span><span class="tx"><b>${cap(b.kind)}, ${esc(D.tagLabel(b.mother_id))}</b><span>${fmtDate(b.date)}${b.kind === 'birth' ? ', ' + offs(b).map(o => `${esc(o.tag)}${o.outcome === 'stillborn' ? ' (stillborn)' : ''}`).join(', ') : ''}</span></span>${pill(cap(b.status), b.status === 'failed' ? 'red' : '')}</div>`).join('') : '<p class="muted">Nothing yet.</p>'}</div>`;
    countUp(root);
  };

  /* ---------- mating ---------- */
  ACT.mateNew = () => {
    if (!D.need('register_births')) return;
    const fem = ST.animals.filter(a => a.status === 'active' && a.sex === 'female' && D.cls(a).key !== 'calf' && D.cls(a).key !== 'doekid').sort(V.helpers.naturalSort);
    if (!fem.length) return toast('Add a breeding-age female first', 'warn');
    sheet(`<form data-form="mate">${fld('Female', `<select name="mother" required data-chg="mateMom">${opts(fem.map(a => [a.id, `${a.tag_number} (${a.breed})`]), '', 'Choose a female')}</select>`)}
      <div id="mate-sire">${fld('Sire', '<select name="father" disabled><option>Choose a female first</option></select>')}</div>
      <div class="two">${fld('Date of mating', `<input type="date" name="date" value="${today()}" max="${today()}" required>`)}${fld('Method', `<select name="method">${opts([['natural', 'Natural'], ['ai', 'Artificial insemination']], 'natural')}</select>`)}</div>
      <label class="switch"><input type="checkbox" name="confirmed">Pregnancy already confirmed</label>
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Save mating</button></div></form>`, { title: 'Record mating' });
  };
  CHG.mateMom = el => { const m = ST.byId.get(el.value), sires = m ? ST.animals.filter(a => a.status === 'active' && a.sex === 'male' && a.species === m.species) : []; $('#mate-sire').innerHTML = fld('Sire', `<select name="father">${opts(sires.map(a => [a.id, `${a.tag_number} (${a.breed})`]), '', 'Unknown or outside sire')}</select>`); };
  FORM.mate = async f => {
    const fd = new FormData(f), m = ST.byId.get(fd.get('mother')); if (!m) return toast('Choose the female', 'warn');
    const base = { mother_id: m.id, father_id: fd.get('father') || null, date: fd.get('date'), method: fd.get('method'), details: {}, notes: '' };
    if (fd.get('confirmed')) { await L.insert('breeding_records', Object.assign({ kind: 'mating', status: 'confirmed', expected_date: null }, base)); await B.makePreg(base, m.species); }
    else await L.insert('breeding_records', Object.assign({ kind: 'mating', status: 'open', expected_date: null }, base));
    await D.refresh(); closeSheet(); toast(T('saved')); L.emit();
  };
  B.makePreg = (b, sp) => L.insert('breeding_records', { kind: 'pregnancy', mother_id: b.mother_id, father_id: b.father_id, date: b.date, method: b.method, expected_date: addDays(b.date, gest(sp)), status: 'active', details: {}, notes: '' });
  ACT.mateYes = async el => { const b = ST.br.find(x => x.id === el.dataset.id), m = ST.byId.get(b.mother_id); await L.update('breeding_records', b.id, { status: 'confirmed' }); await B.makePreg(b, m.species); await D.refresh(); L.emit(); toast('Pregnancy recorded. Expected delivery added.'); };
  ACT.mateNo = async el => { await L.update('breeding_records', el.dataset.id, { status: 'failed' }); await D.refresh(); L.emit(); };

  /* ---------- pregnancy actions ---------- */
  ACT.pregOpen = el => {
    const b = ST.br.find(x => x.id === el.dataset.id); if (!b) return;
    sheet(`<p><b>${esc(D.tagLabel(b.mother_id))}</b> is expected to deliver on <b>${fmtDate(b.expected_date)}</b>.</p>${can() ? `<div class="row end gap wrap"><button class="btn danger" data-act="pregLost" data-id="${b.id}">Not pregnant or lost</button><button class="btn accent" data-act="birthFor" data-id="${b.id}"><i class="bi bi-stars"></i>Register birth</button></div>` : ''}`, { title: 'Pregnancy' });
  };
  ACT.pregLost = async el => { if (await confirmBox({ title: 'Close this pregnancy?', text: 'It will stay on record as ended without a birth.', ok: 'Close pregnancy', danger: true })) { await L.update('breeding_records', el.dataset.id, { status: 'failed' }); await D.refresh(); closeAllSheets(); L.emit(); } };
  ACT.birthFor = el => { closeSheet(); B.birthSheet(el.dataset.id); };
  ACT.birthNew = () => B.birthSheet(null);

  /* ---------- birth (twins and stillborn supported) ---------- */
  B.rows = 0;
  B.offRow = (i, breed, sp) => `<div class="conf" data-off="${i}"><div class="row between"><b>Offspring ${i + 1}</b>${i ? `<button type="button" class="btn small ghost" data-act="offDel" data-i="${i}">Remove</button>` : ''}</div>
    <div class="two">${fld('Ear tag', `<input type="text" name="tag${i}" autocapitalize="characters" placeholder="${sp === 'goat' ? 'GOAT-' : 'COW-'}">`)}${fld('Sex', `<select name="sex${i}">${opts([['female', 'Female'], ['male', 'Male']], 'female')}</select>`)}</div>
    <div class="two">${fld('Breed', `<select name="breed${i}">${opts(D.breeds(sp), breed)}</select>`)}${fld('Birth weight (kg)', `<input type="number" name="wt${i}" step="0.1" min="0" inputmode="decimal">`)}</div>
    ${fld('Outcome', `<select name="out${i}">${opts([['alive', 'Born alive'], ['stillborn', 'Stillborn']], 'alive')}</select>`)}</div>`;
  B.birthSheet = pregId => {
    if (!D.need('register_births')) return;
    const preg = pregId && ST.br.find(b => b.id === pregId);
    const moms = ST.animals.filter(a => a.status === 'active' && a.sex === 'female').sort(V.helpers.naturalSort);
    B.rows = 1;
    sheet(`<form data-form="birth" data-preg="${pregId || ''}">${preg ? `<p>Mother: <b>${esc(D.tagLabel(preg.mother_id))}</b></p><input type="hidden" name="mother" value="${preg.mother_id}">` : fld('Mother', `<select name="mother" required data-chg="birthMom">${opts(moms.map(a => [a.id, `${a.tag_number} (${a.breed})`]), '', 'Choose the mother')}</select>`)}
      ${fld('Date of birth', `<input type="date" name="date" value="${today()}" max="${today()}" required>`)}
      <div id="off-rows">${B.offRow(0, preg ? (ST.byId.get(preg.mother_id) || {}).breed : '', preg ? (ST.byId.get(preg.mother_id) || {}).species : 'cattle')}</div>
      <button type="button" class="btn ghost small mb" data-act="offAdd"><i class="bi bi-plus-lg"></i>Add twin or another offspring</button>
      <div class="row end gap"><button type="button" class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">Save birth</button></div></form>`, { title: 'Register birth', wide: true });
    if (preg) B.sp = (ST.byId.get(preg.mother_id) || {}).species; else B.sp = 'cattle';
  };
  CHG.birthMom = el => { const m = ST.byId.get(el.value); if (!m) return; B.sp = m.species; B.rows = 1; $('#off-rows').innerHTML = B.offRow(0, m.breed, m.species); };
  ACT.offAdd = () => { const m = ST.byId.get($('select[name=mother],input[name=mother]').value); const sp = m ? m.species : B.sp; $('#off-rows').insertAdjacentHTML('beforeend', B.offRow(B.rows, m ? m.breed : '', sp)); B.rows++; };
  ACT.offDel = el => { const r = $(`[data-off="${el.dataset.i}"]`); r && r.remove(); };
  FORM.birth = async f => {
    const fd = new FormData(f), m = ST.byId.get(fd.get('mother')), date = fd.get('date'); if (!m) return toast('Choose the mother', 'warn');
    const preg = f.dataset.preg ? ST.br.find(b => b.id === f.dataset.preg) : ST.br.filter(b => b.kind === 'pregnancy' && b.status === 'active' && b.mother_id === m.id)[0];
    const rows = $$('[data-off]', f).map(r => r.dataset.off).map(i => ({ tag: (fd.get('tag' + i) || '').trim(), sex: fd.get('sex' + i), breed: fd.get('breed' + i), wt: +fd.get('wt' + i) || null, out: fd.get('out' + i) }));
    const seen = new Set();
    for (const r of rows) { if (r.out === 'alive') { if (!r.tag) return toast('Enter an ear tag for each live offspring', 'warn'); if (D.tagTaken(r.tag) || seen.has(normTag(r.tag))) return toast(`${r.tag}: ${T('tagDup')}`, 'warn'); seen.add(normTag(r.tag)); } }
    const off = [];
    for (const r of rows) {
      if (r.out === 'alive') { const a = await D.addAnimal({ tag: r.tag, species: m.species, sex: r.sex, breed: r.breed || m.breed, dob: date, origin: 'born_on_farm', mother: m.id, father: preg && preg.father_id, birthWeight: r.wt, skipBirth: true }); if (!a) return; off.push({ animal_id: a.id, tag: a.tag_number, sex: r.sex, weight: r.wt, outcome: 'alive' }); }
      else off.push({ animal_id: null, tag: r.tag || 'Stillborn', sex: r.sex, weight: r.wt, outcome: 'stillborn' });
    }
    await L.insert('breeding_records', { kind: 'birth', mother_id: m.id, father_id: preg ? preg.father_id : null, date, method: null, expected_date: null, status: 'closed', details: { offspring: off, pregnancy_id: preg ? preg.id : null }, notes: '' });
    if (preg) await L.update('breeding_records', preg.id, { status: 'closed' });
    await D.refresh(); closeAllSheets(); toast(`Birth saved. ${off.filter(o => o.outcome === 'alive').length} offspring registered.`); L.emit();
  };

  window.B = B;
})();
