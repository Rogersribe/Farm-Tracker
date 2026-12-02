/* Local database: Dexie/IndexedDB schema and the pending-change (outbox) queue.
   Every write goes here first, then is queued with a unique operation ID for sync.js. */
(function () {
  const SYNCED = ['farms', 'animals', 'activities', 'activity_animals', 'breeding_records', 'tag_history'];
  const L = {
    db: null, farmId: null, user: null, demo: false, SYNCED, pending: new Set(),
    deviceId: (() => { let d = localStorage.getItem('ft_device'); if (!d) { d = uuid(); localStorage.setItem('ft_device', d); } return d; })(),
    async open(name) {
      if (L.db) L.db.close();
      L.db = new Dexie('farmtracker_' + name);
      L.db.version(1).stores({
        farms: 'id',
        animals: 'id, farm_id, tag_normalised, species, status, mother_id, updated_at',
        activities: 'id, farm_id, type, date, status',
        activity_animals: 'id, farm_id, activity_id, animal_id',
        breeding_records: 'id, farm_id, mother_id, kind, expected_date',
        tag_history: 'id, animal_id',
        outbox: '++seq, id, row_id, status',
        photos: 'id',
        conflicts: 'id, row_id',
        audit: '++n, row_id, ts',
        meta: 'key'
      });
      await L.db.open();
      await L.db.outbox.where('status').equals('sending').modify({ status: 'pending' });   // recover from a crash mid-send
      await L.refreshPending();
    },
    async meta(k, def) { const r = await L.db.meta.get(k); return r ? r.v : def; },
    setMeta: (k, v) => L.db.meta.put({ key: k, v }),
    async refreshPending() { L.pending = new Set((await L.db.outbox.toArray()).map(o => o.row_id)); },
    emit(what = 'data') { window.dispatchEvent(new CustomEvent('ft:' + what)); },
    stamp() { return { farm_id: L.farmId, version: 0, created_at: nowIso(), updated_at: nowIso(), deleted_at: null, updated_by: L.user && L.user.id || null, device_id: L.deviceId }; },
    async _audit(tbl, row_id, action, changes, op_id) {
      await L.db.audit.add({ row_id, tbl, action, changes, ts: nowIso(), user: L.user && (L.user.email || L.user.id) || 'demo', device: L.deviceId, op_id });
    },

    /* Insert a new row. Returns the stored row. */
    async insert(tbl, data) {
      const row = Object.assign(L.stamp(), { id: uuid() }, data);
      await L.db.transaction('rw', L.db[tbl], L.db.outbox, L.db.audit, async () => {
        await L.db[tbl].put(row); const op_id = uuid();
        if (!L.demo) await L.db.outbox.add({ id: op_id, tbl, row_id: row.id, kind: 'insert', patch: row, base: {}, base_version: 0, ts: nowIso(), status: 'pending', tries: 0 });
        await L._audit(tbl, row.id, 'insert', null, op_id);
      });
      await L.refreshPending(); L.emit(); return row;
    },

    /* Update only the fields that really changed. Coalesces into an unsent op for the same row. */
    async update(tbl, id, patch) {
      let out = null;
      await L.db.transaction('rw', L.db[tbl], L.db.outbox, L.db.audit, async () => {
        const row = await L.db[tbl].get(id); if (!row) throw new Error('Record not found');
        const changed = {}, base = {}, was = {};
        for (const k of Object.keys(patch)) if (JSON.stringify(row[k] ?? null) !== JSON.stringify(patch[k] ?? null)) { changed[k] = patch[k]; base[k] = row[k] ?? null; was[k] = row[k] ?? null; }
        if (!Object.keys(changed).length) { out = row; return; }
        const upd = Object.assign({}, row, changed, { updated_at: nowIso(), updated_by: L.user && L.user.id || null, device_id: L.deviceId });
        await L.db[tbl].put(upd); out = upd; let op_id = uuid();
        if (!L.demo) {
          const open = (await L.db.outbox.where('row_id').equals(id).toArray()).filter(o => o.status === 'pending');
          const ins = open.find(o => o.kind === 'insert'), last = open.filter(o => o.kind === 'update').pop();
          const target = ins || last;
          if (target && open.length && open[open.length - 1].seq === target.seq) {   // only merge into the newest unsent op
            const np = Object.assign({}, target.patch, changed), nb = ins ? {} : Object.assign({}, base, target.base);
            await L.db.outbox.update(target.seq, { patch: np, base: nb }); op_id = target.id;
          } else await L.db.outbox.add({ id: op_id, tbl, row_id: id, kind: 'update', patch: changed, base, base_version: row.version, ts: nowIso(), status: 'pending', tries: 0 });
        }
        await L._audit(tbl, id, 'update', { old: was, new: changed }, op_id);
      });
      await L.refreshPending(); L.emit(); return out;
    },
    softDelete: (tbl, id) => L.update(tbl, id, { deleted_at: nowIso() }),

    /* Photos live in their own store; the upload queue is photos where pending = true */
    async savePhoto(animalId, full, thumb) { await L.db.photos.put({ id: animalId, full: await packBlob(full), thumb: await packBlob(thumb), pending: !L.demo }); },

    async wipe() { const n = L.db.name; L.db.close(); await Dexie.delete(n); L.db = null; }
  };
  window.L = L;
})();
