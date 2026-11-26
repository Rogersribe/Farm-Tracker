/* Test cases for classify(). Shared by classify.test.html (browser) and Node (node tests/cases.js). */
(function (root) {
  const TODAY = '2026-11-24', TH = { cattle: { calf: 12, heiferUntil: 36 }, goat: { kid: 6, doeling: 12 } };
  const A = (sp, sex, dob, x) => Object.assign({ species: sp, sex, date_of_birth: dob, status: 'active', castrated: false }, x || {});
  const cases = [
    ['cattle female 0 months = calf', A('cattle', 'female', '2026-11-24'), {}, 'calf'],
    ['cattle female exactly 12 months = calf (0-12 inclusive)', A('cattle', 'female', '2025-11-24'), {}, 'calf'],
    ['cattle female 12 months + 1 day = heifer', A('cattle', 'female', '2025-11-23'), {}, 'heifer'],
    ['cattle female 30 months = heifer (gap 24-36 fixed)', A('cattle', 'female', '2024-05-24'), {}, 'heifer'],
    ['cattle female 35 months = heifer', A('cattle', 'female', '2023-12-24'), {}, 'heifer'],
    ['cattle female 36 months = cow', A('cattle', 'female', '2023-11-24'), {}, 'cow'],
    ['cattle female 20 months, has calved = cow', A('cattle', 'female', '2025-03-01'), { calved: true }, 'cow'],
    ['cattle male intact 6 months = calf', A('cattle', 'male', '2026-05-24'), {}, 'calf'],
    ['cattle male intact 18 months = bull', A('cattle', 'male', '2025-05-24'), {}, 'bull'],
    ['cattle male castrated 6 months stays calf', A('cattle', 'male', '2026-05-24', { castrated: true }), {}, 'calf'],
    ['cattle male castrated 24 months = steer/ox', A('cattle', 'male', '2024-11-24', { castrated: true }), {}, 'steer'],
    ['goat female 3 months = doe kid', A('goat', 'female', '2026-08-24'), {}, 'doekid'],
    ['goat male 3 months = buck kid', A('goat', 'male', '2026-08-24'), {}, 'buckkid'],
    ['goat female 9 months = doeling', A('goat', 'female', '2026-02-24'), {}, 'doeling'],
    ['goat male 9 months = buckling', A('goat', 'male', '2026-02-24'), {}, 'buckling'],
    ['goat female 14 months = doe', A('goat', 'female', '2025-09-24'), {}, 'doe'],
    ['goat female 8 months, has kidded = doe', A('goat', 'female', '2026-03-24'), { calved: true }, 'doe'],
    ['goat male 14 months = buck', A('goat', 'male', '2025-09-24'), {}, 'buck'],
    ['goat male castrated = wether', A('goat', 'male', '2025-09-24', { castrated: true }), {}, 'wether'],
    ['no date of birth = unknown', A('cattle', 'female', null), {}, 'unknown'],
    ['sold animal keeps class at exit date', A('cattle', 'female', '2025-01-10', { status: 'sold', status_date: '2025-06-01' }), {}, 'calf'],
    ['month end: dob 31 Aug, 30 Sep is not yet 1 month', A('goat', 'female', '2026-08-31'), {}, 'doekid'],
    ['custom threshold: heifer until 30 months', A('cattle', 'female', '2024-05-24'), { th: { cattle: { calf: 12, heiferUntil: 30 }, goat: TH.goat } }, 'cow']
  ];
  function run(classify) {
    return cases.map(([name, a, o, want]) => {
      const got = classify(a, o.th || TH, TODAY, { calved: !!o.calved }).key;
      return { name, want, got, ok: got === want };
    });
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { run, cases };
    if (require.main === module) {
      const { classify } = require('../js/classify.js'); const r = run(classify);
      r.forEach(x => console.log((x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.ok ? '' : ` (wanted ${x.want}, got ${x.got})`)));
      const bad = r.filter(x => !x.ok).length; console.log(`\n${r.length - bad}/${r.length} passed`); process.exit(bad ? 1 : 0);
    }
  } else root.CLASSIFY_CASES = { run, cases };
})(typeof window !== 'undefined' ? window : globalThis);
