/* classify(animal, thresholds, today, opts) - ONE pure function used by every screen (PDF section 3).
   Rule order:
   1. Not active            -> class as of the exit date (status_date), flagged inactive
   2. Castrated male        -> steer/ox (cattle, after calf stage) or wether (goats)
   3. Female with calving / kidding recorded (opts.calved) -> cow / doe whatever the age
   4. Otherwise age bands from date of birth
   Dates are 'YYYY-MM-DD' strings. */
(function (root) {
  const pad = n => String(n).padStart(2, '0');
  function addMonths(d, n) {
    const [y, m, dd] = d.split('-').map(Number), t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t % 12 + 1;
    const dim = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${ny}-${pad(nm)}-${pad(Math.min(dd, dim))}`;
  }
  function ageMonths(dob, asOf) {
    if (!dob) return null;
    const [y1, m1, d1] = dob.split('-').map(Number), [y2, m2, d2] = asOf.split('-').map(Number);
    return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
  }
  function ageText(dob, asOf) {
    const m = ageMonths(dob, asOf); if (m === null) return 'Age unknown';
    if (m < 1) return 'Under 1 mo'; if (m < 24) return m + ' mo';
    const y = Math.floor(m / 12), r = m % 12; return y + ' yr' + (r ? ' ' + r + ' mo' : '');
  }
  const LABEL = {
    calf: 'Calf', heifer: 'Heifer', cow: 'Cow', bull: 'Bull', steer: 'Steer / ox',
    doekid: 'Doe kid', buckkid: 'Buck kid', doeling: 'Doeling', doe: 'Doe', buckling: 'Buckling', buck: 'Buck', wether: 'Wether', unknown: 'Age unknown'
  };
  const ORDER = { cattle: ['calf', 'heifer', 'cow', 'bull', 'steer'], goat: ['doekid', 'buckkid', 'doeling', 'buckling', 'doe', 'buck', 'wether'] };
  const DEF = { cattle: { calf: 12, heiferUntil: 36 }, goat: { kid: 6, doeling: 12 } };

  function classify(a, th, today, opts) {
    opts = opts || {}; th = th || DEF;
    const inactive = !!a.status && a.status !== 'active';
    const asOf = inactive && a.status_date ? a.status_date : today;
    const out = key => ({ key, label: LABEL[key], inactive, ageMonths: ageMonths(a.date_of_birth, asOf) });
    const male = a.sex === 'male', fem = a.sex === 'female';
    if (!a.date_of_birth && !(male && a.castrated) && !(fem && opts.calved)) return out('unknown');
    const dob = a.date_of_birth;
    if (a.species === 'cattle') {
      const t = Object.assign({}, DEF.cattle, th.cattle), calfEnd = dob && addMonths(dob, t.calf);
      if (male && a.castrated) return out(dob && asOf <= calfEnd ? 'calf' : 'steer');
      if (fem && opts.calved) return out('cow');
      if (asOf <= calfEnd) return out('calf');
      if (male) return out('bull');
      return out(asOf < addMonths(dob, t.heiferUntil) ? 'heifer' : 'cow');
    }
    const t = Object.assign({}, DEF.goat, th.goat);
    if (male && a.castrated) return out('wether');
    if (fem && opts.calved) return out('doe');
    const kidEnd = addMonths(dob, t.kid), dlEnd = addMonths(dob, t.doeling);
    if (asOf <= kidEnd) return out(male ? 'buckkid' : 'doekid');
    if (asOf <= dlEnd) return out(male ? 'buckling' : 'doeling');
    return out(male ? 'buck' : 'doe');
  }
  const api = { classify, ageMonths, ageText, addMonths, LABEL, ORDER, DEF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
