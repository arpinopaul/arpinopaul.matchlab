// Frozen default estimator and single-score draw from the supplied v5 GitHub archive.
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function hash(s) {
  let v = 2166136261;
  for (let i = 0; i < s.length; i++) {
    v ^= s.charCodeAt(i);
    v = Math.imul(v, 16777619);
  }
  return v >>> 0;
}
function uniform(seed) {
  return (hash(seed) + 0.5) / 4294967296;
}
function poisson(lambda, u) {
  let p = Math.exp(-lambda),
    c = p,
    k = 0;
  while (u > c && k < 9) {
    k++;
    p *= lambda / k;
    c += p;
  }
  return k;
}
function estimates(table, fixtures, choice) {
  const ratings = new Map(table.map((t) => [t.key, 1500])),
    form = new Map(table.map((t) => [t.key, []]));
  const played = fixtures
    .filter((f) => f.completed)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const m of played) {
    const rh = ratings.get(m.home) || 1500,
      ra = ratings.get(m.away) || 1500,
      eh = 1 / (1 + Math.pow(10, (ra - rh - 65) / 400)),
      sh = m.hs > m.as ? 1 : m.hs < m.as ? 0 : 0.5,
      delta = (choice === 'ratings' ? 30 : 22) * (sh - eh);
    ratings.set(m.home, rh + delta);
    ratings.set(m.away, ra - delta);
    form.get(m.home)?.push(sh * 3);
    form.get(m.away)?.push((1 - sh) * 3);
  }
  const byTeam = new Map(table.map((r) => [r.key, r]));
  const weight = choice === 'form' ? 0.22 : choice === 'ratings' ? 0.035 : 0.105;
  function strength(k) {
    const t = byTeam.get(k),
      last = (form.get(k) || []).slice(-6);
    const pts = last.length ? last.reduce((a, b) => a + b, 0) / last.length : 1.25;
    const gain = clamp((pts - 1.32) / 1.8, -0.8, 0.8);
    return {
      attack: (t.gf + 6 * 1.35) / (t.p + 6) / 1.35,
      vulnerable: (t.ga + 6 * 1.35) / (t.p + 6) / 1.35,
      form: clamp(1 + gain * weight, 0.83, 1.17),
    };
  }
  const memo = new Map();
  for (const t of table) memo.set(t.key, strength(t.key));
  return (f) => {
    const home = memo.get(f.home),
      away = memo.get(f.away),
      e = (ratings.get(f.home) - ratings.get(f.away) + 65) / 900,
      boost = Math.exp(clamp(e, -0.45, 0.45));
    const lh = clamp((1.48 * home.attack * away.vulnerable * boost * home.form) / away.form, 0.3, 3.8),
      la = clamp((((1.15 * away.attack * home.vulnerable) / boost) * away.form) / home.form, 0.3, 3.8);
    const seed = f.home + '|' + f.away + '|' + choice,
      hs = poisson(lh, uniform('H' + seed)),
      as = poisson(la, uniform('A' + seed));
    return { hs, as, lambdaH: lh, lambdaA: la };
  };
}

module.exports = estimates;
