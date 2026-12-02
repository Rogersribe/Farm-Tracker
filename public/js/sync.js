/* Sync engine (PDF section 6).
   push: queued operations -> Supabase RPC apply_op (server applies each operation ID once)
   pull: rows changed since a per-table server change counter (never device clocks)
   conflicts: field-level merge; sensitive fields and duplicate tags are held for a deliberate choice */
(function () {
  const thumbPath = p => p.replace(/\.jpg$/, '_t.jpg');
  const isNet = e => !e || (!e.code && /fetch|network|load failed|offline|timeout/i.test(e.message || ''));

  const S = {
    sb: null, state: 'offline', busy: false, membership: null, justSynced: new Set(), log: [],
    configError: null,
    configured: () => {
      const url = String(CFG?.SUPABASE_URL || '').trim();
      const key = String(CFG?.SUPABASE_ANON_KEY || '').trim();
      try {
        const u = new URL(url);
        if (u.protocol !== 'https:' || !u.hostname.endsWith('.supabase.co')) return false;
      } catch (_) { return false; }
      return /^(sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_.-]+)$/.test(key) && !/service_role/i.test(key) && typeof supabase !== 'undefined' && typeof supabase.createClient === 'function';
    },
    online: () => navigator.onLine,

    init() {
      S.configError = null;
      if (!CFG?.SUPABASE_URL || !CFG?.SUPABASE_ANON_KEY) S.configError = 'Supabase URL or publishable/anon key is missing in js/config.js.';
      else if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(CFG.SUPABASE_URL).trim())) S.configError = 'Supabase URL is invalid. Copy the Project URL from Supabase Settings > API.';
      else if (!/^(sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_.-]+)$/.test(String(CFG.SUPABASE_ANON_KEY).trim()) || /service_role/i.test(String(CFG.SUPABASE_ANON_KEY))) S.configError = 'The browser must use a valid publishable key (sb_publishable_) or legacy anon public JWT, never a secret/service-role key.';
      else if (typeof supabase === 'undefined' || typeof supabase.createClient !== 'function') S.configError = 'Supabase JavaScript library did not load. Check your internet connection or CDN access.';
      else {
        try { S.sb = supabase.createClient(CFG.SUPABASE_URL.trim(), CFG.SUPABASE_ANON_KEY.trim(), { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }); }
        catch (e) { S.configError = 'Supabase could not initialize: ' + (e.message || e); S.sb = null; }
      }
      addEventListener('online', () => S.syncNow(true)); addEventListener('offline', () => S.setState('offline'));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) S.syncNow(); });
      if (!S.timer) S.timer = setInterval(() => S.syncNow(), 45000);
    },
    async diagnose() {
      if (!S.configured() || !S.sb) return { ok: false, message: S.configError || 'Supabase configuration is incomplete.' };
      if (!S.online()) return { ok: false, message: 'This device is offline. Connect to the internet and retry.' };
      try {
        const { error: authError } = await S.sb.auth.getSession();
        if (authError) return { ok: false, message: 'Supabase Auth check failed: ' + authError.message };
        const { error: dbError } = await S.sb.from('farms').select('id').limit(1);
        if (dbError) {
          if (dbError.code === '42P01' || /does not exist|not found/i.test(dbError.message || '')) return { ok: false, message: 'Supabase is reachable, but the Farm Tracker SQL schema is missing. Run public/supabase/schema.sql in the SQL Editor.' };
          if (dbError.code === '42501' || /permission|privilege|not allowed/i.test(dbError.message || '')) return { ok: false, message: 'Supabase is reachable, but database permissions are incomplete. Re-run the latest supabase/schema.sql.' };
          return { ok: false, message: 'Database check failed: ' + dbError.message + (dbError.code ? ' (' + dbError.code + ')' : '') };
        }
        return { ok: true, message: 'Supabase Auth and database API are reachable. Sign-in can now be tested.' };
      } catch (e) { return { ok: false, message: 'Could not reach Supabase: ' + (e.message || e) }; }
    },
    setState(s) {
      S.state = s; const n = $('#net');
      if (n) { n.className = 'net ' + s; n.title = { online: 'Online. All changes saved', syncing: 'Synchronising', offline: 'Offline. Working on this device', error: 'Sync needs attention' }[s]; n.setAttribute('aria-label', n.title); }
      L.emit('sync');
    },
    note(msg) { S.log.unshift({ ts: nowIso(), msg }); S.log.length = Math.min(S.log.length, 60); if (L.db) L.setMeta('synclog', S.log); },
    async counts() {
      const ops = await L.db.outbox.toArray();
      return { pending: ops.filter(o => o.status === 'pending' || o.status === 'sending').length, held: ops.filter(o => o.status === 'held').length, error: ops.filter(o => o.status === 'error').length, conflicts: await L.db.conflicts.count(), photos: await L.db.photos.filter(p => p.pending).count() };
    },
    async start() {
      S.log = await L.meta('synclog', []);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
      S.setState(S.online() ? 'online' : 'offline'); S.syncNow(true);
    },

    async syncNow(force) {
      if (L.demo || !S.sb || !L.farmId || S.busy) return;
      if (!S.online()) return S.setState('offline');
      S.busy = true; S.setState('syncing');
      try {
        await S.push(); await S.pull(); await S.pushPhotos(); await S.refreshMembership();
        const c = await S.counts(); S.note(`Synced. ${c.pending} pending`);
        await L.setMeta('last_sync', nowIso());
        S.setState(c.held || c.error || c.conflicts ? 'error' : 'online');
      } catch (e) {
        S.note('Sync stopped: ' + (e.message || e)); S.setState(isNet(e) ? 'offline' : 'error');
      } finally { S.busy = false; await L.refreshPending(); L.emit('data'); }
    },

    /* ---------- push ---------- */
    async push() {
      for (let guard = 0; guard < 5000; guard++) {
        const ops = await L.db.outbox.orderBy('seq').toArray();
        const blocked = new Set(ops.filter(o => o.status === 'held' || o.status === 'error').map(o => o.row_id));
        const op = ops.find(o => o.status === 'pending' && !blocked.has(o.row_id)); if (!op) return;
        await L.db.outbox.update(op.seq, { status: 'sending' });
        const { data, error } = await S.sb.rpc('apply_op', { p: { id: op.id, tbl: op.tbl, row_id: op.row_id, kind: op.kind, patch: op.patch, base: op.base, base_version: op.base_version, device_id: L.deviceId } });
        if (error) {
          await L.db.outbox.update(op.seq, { status: 'pending', tries: (op.tries || 0) + 1 });
          if (isNet(error) || error.code === 'PGRST301' || /jwt/i.test(error.message)) throw error;
          await L.db.outbox.update(op.seq, { status: 'error', error: error.message }); S.note('Rejected: ' + error.message); continue;
        }
        await S.handle(op, data);
      }
    },
    async handle(op, res) {
      const st = res && res.status;
      if (st === 'applied' || st === 'duplicate') return S.applied(op, res.row);
      if (st === 'conflict') {
        await L.db.conflicts.put({ id: op.id, kind: 'conflict', tbl: op.tbl, row_id: op.row_id, fields: res.fields, mine: op.patch, base: op.base, theirs: res.row, ts: nowIso() });
        await L.db.outbox.update(op.seq, { status: 'held' }); S.note(`Conflict on ${op.tbl} (${res.fields.join(', ')})`); return;
      }
      if (st === 'duplicate_tag') {
        await L.db.conflicts.put({ id: op.id, kind: 'dup_tag', tbl: op.tbl, row_id: op.row_id, fields: ['tag_number'], mine: op.patch, theirs: res.row, ts: nowIso() });
        await L.db.outbox.update(op.seq, { status: 'held' }); S.note('Duplicate ear tag held back: ' + (op.patch.tag_number || '')); return;
      }
      await L.db.outbox.update(op.seq, { status: 'error', error: (res && res.error) || 'Rejected by the server' }); S.note('Rejected: ' + ((res && res.error) || st));
    },
    async applied(op, row) {
      await L.db.transaction('rw', L.db[op.tbl], L.db.outbox, async () => {
        await L.db.outbox.delete(op.seq);
        const rest = await L.db.outbox.where('row_id').equals(op.row_id).toArray();
        const local = await L.db[op.tbl].get(op.row_id);
        if (rest.length && local) {
          await L.db[op.tbl].put(Object.assign({}, local, { version: row.version, change_seq: row.change_seq }));
          for (const r of rest) { const b = Object.assign({}, r.base); Object.keys(op.patch).forEach(k => { if (k in b) b[k] = op.patch[k]; }); await L.db.outbox.update(r.seq, { base: b, base_version: row.version }); }
        } else await L.db[op.tbl].put(row);
      });
      S.justSynced.add(op.row_id);
    },

    /* ---------- pull ---------- */
    async pull() {
      for (const tbl of L.SYNCED) {
        let cur = await L.meta('cur_' + tbl, 0);
        for (let i = 0; i < 400; i++) {
          let q = S.sb.from(tbl).select('*').gt('change_seq', cur).order('change_seq', { ascending: true }).limit(500);
          if (tbl === 'farms') q = q.eq('id', L.farmId);
          const { data, error } = await q; if (error) throw error;
          if (!data.length) break;
          await S.merge(tbl, data); cur = data[data.length - 1].change_seq; await L.setMeta('cur_' + tbl, cur);
          if (data.length < 500) break;
        }
      }
    },
    async merge(tbl, rows) {
      await L.db.transaction('rw', L.db[tbl], L.db.outbox, async () => {
        for (const r of rows) {
          const local = await L.db[tbl].get(r.id);
          const ops = local ? await L.db.outbox.where('row_id').equals(r.id).toArray() : [];
          if (!local || !ops.length) { await L.db[tbl].put(r); continue; }
          const keep = new Set(ops.flatMap(o => Object.keys(o.patch)));         // fields with unsent local edits stay local
          const m = Object.assign({}, r); keep.forEach(k => { m[k] = local[k]; }); await L.db[tbl].put(m);
        }
      });
    },

    /* ---------- access / membership ---------- */
    async refreshMembership() {
      const { data: u } = await S.sb.auth.getUser(); if (!u || !u.user) return;
      const { data, error } = await S.sb.from('farm_members').select('*').eq('farm_id', L.farmId).eq('user_id', u.user.id).maybeSingle();
      if (error) throw error;
      if (!data || !data.is_active) { window.dispatchEvent(new CustomEvent('ft:revoked')); return; }
      S.membership = data; await L.setMeta('membership', data); await L.setMeta('verified_at', nowIso()); localStorage.setItem('ft_verified', nowIso());
    },

    /* ---------- photos ---------- */
    async pushPhotos() {
      const list = await L.db.photos.filter(p => p.pending).toArray();
      for (const p of list) {
        const a = await L.db.animals.get(p.id); if (!a || !a.image_path) continue;
        const up = (path, blob) => S.sb.storage.from('animal-photos').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
        try {
          let r = await up(a.image_path, unpackBlob(p.full)); if (r.error) throw r.error;
          r = await up(thumbPath(a.image_path), unpackBlob(p.thumb)); if (r.error) throw r.error;
          await L.db.photos.update(p.id, { pending: false });
        } catch (e) { if (isNet(e)) throw e; S.note('Photo upload failed: ' + e.message); }   // never blocks the record itself
      }
    },

    /* ---------- conflict resolution (Sync Centre) ---------- */
    async resolve(id, choice) {
      const c = await L.db.conflicts.get(id), op = await L.db.outbox.where('id').equals(id).first();
      if (!op) { await L.db.conflicts.delete(id); return L.emit(); }
      if (c.kind === 'dup_tag') {
        if (choice.action === 'retag') {
          const tag = String(choice.tag || '').trim(); if (!tag) return toast('Enter a new ear tag', 'warn');
          const patch = Object.assign({}, op.patch, { tag_number: tag, tag_normalised: normTag(tag) });
          const a = await L.db.animals.get(op.row_id); if (a) await L.db.animals.put(Object.assign(a, { tag_number: tag, tag_normalised: normTag(tag) }));
          await L.db.outbox.update(op.seq, { patch, status: 'pending' });
        } else await S.discardAnimal(op.row_id);
      } else {
        const th = c.theirs, patch = {}, base = {};
        Object.keys(op.patch).forEach(k => { if (!c.fields.includes(k) || choice[k] === 'mine') patch[k] = op.patch[k]; });
        if (c.fields.includes('deleted_at') && choice.deleted_at === 'mine') patch.deleted_at = null;
        Object.keys(patch).forEach(k => { base[k] = th[k] ?? null; });
        const loc = await L.db[c.tbl].get(c.row_id);
        if (loc) { c.fields.forEach(k => { if (choice[k] === 'theirs') loc[k] = th[k]; if (k === 'deleted_at' && choice[k] === 'mine') loc.deleted_at = null; }); loc.version = th.version; await L.db[c.tbl].put(loc); }
        if (Object.keys(patch).length) await L.db.outbox.update(op.seq, { patch, base, base_version: th.version, status: 'pending' }); else await L.db.outbox.delete(op.seq);
      }
      await L.db.conflicts.delete(id); await L.refreshPending(); S.note('Conflict resolved'); L.emit(); S.syncNow(true);
    },
    async discardAnimal(id) {
      const aa = await L.db.activity_animals.where('animal_id').equals(id).toArray(), ids = new Set([id, ...aa.map(x => x.id)]);
      for (const o of await L.db.outbox.toArray()) if (ids.has(o.row_id)) { await L.db.outbox.delete(o.seq); await L.db.conflicts.delete(o.id); }
      await L.db.activity_animals.bulkDelete(aa.map(x => x.id)); await L.db.animals.delete(id); await L.db.photos.delete(id);
    },
    async discard(op) {
      if (op.kind === 'insert') { if (op.tbl === 'animals') await S.discardAnimal(op.row_id); else { await L.db.outbox.where('row_id').equals(op.row_id).delete(); await L.db[op.tbl].delete(op.row_id); } }
      else {
        if (!S.sb || !S.online()) return toast('Go online to discard this change', 'warn');
        const { data } = await S.sb.from(op.tbl).select('*').eq('id', op.row_id).maybeSingle(); if (data) await L.db[op.tbl].put(data);
        await L.db.outbox.delete(op.seq);
      }
      await L.db.conflicts.delete(op.id); await L.refreshPending(); L.emit();
    },
    async retry(op) { await L.db.outbox.update(op.seq, { status: 'pending', error: null }); S.syncNow(true); }
  };

  /* ---------- photo URLs (local copy first, cloud copy cached on demand) ---------- */
  const cache = new Map();
  const Photos = {
    async url(id, kind = 'thumb') {
      const key = id + kind; if (cache.has(key)) return cache.get(key);
      const rec = await L.db.photos.get(id); let blob = unpackBlob(rec && rec[kind]);
      if (!blob && S.sb && S.online() && !L.demo) {
        const a = await L.db.animals.get(id);
        if (a && a.image_path) {
          const { data } = await S.sb.storage.from('animal-photos').download(kind === 'thumb' ? thumbPath(a.image_path) : a.image_path);
          if (data) { blob = data; await L.db.photos.put(Object.assign({}, rec || { id, pending: false }, { [kind]: await packBlob(data) })); }
        }
      }
      if (!blob) return null; const u = URL.createObjectURL(blob); cache.set(key, u); return u;
    },
    forget(id) { ['thumb', 'full'].forEach(k => { const u = cache.get(id + k); if (u) URL.revokeObjectURL(u); cache.delete(id + k); }); },
    hydrate(root = document) { $$('img[data-photo]', root).forEach(async img => { const u = await Photos.url(img.dataset.photo, img.dataset.kind || 'thumb'); if (u) { img.src = u; img.classList.add('on'); } }); }
  };
  window.Sync = S; window.Photos = Photos;
})();
