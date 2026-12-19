/* Shared, DOM-free match model. Browser and walk-forward tests use the same code. */
(() => {
  'use strict';
  const names = globalThis.MDL_DATA.names;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const id = (f) => f.h + '-' + f.a;
  const done = (f) => Number.isInteger(f.x) && Number.isInteger(f.y);
  const chrono = (a, b) => a.d.localeCompare(b.d) || id(a).localeCompare(id(b));
  const unpack = (rows) =>
    rows.map(([d, w, h, a, x, y, s, t]) => ({ d, w, h, a, x, y, s, t })).sort(chrono);
  const seasons = Object.fromEntries(
    Object.entries(globalThis.MDL_DATA.rows).map(([y, rows]) => [y, unpack(rows)])
  );
  const clubs = (fs) => [...new Set(fs.flatMap((g) => [g.h, g.a]))].sort();
  const empty = (keys) =>
    Object.fromEntries(keys.map((k) => [k, { k, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  function rank(tab) {
    return Object.values(tab)
      .map((t) => ({ ...t, gd: t.gf - t.ga }))
      .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || names[x.k].localeCompare(names[y.k]))
      .map((t, i) => ({ ...t, r: i + 1 }));
  }
  // A finished match has a point mass on its result. A future match contributes
  // its probability-weighted W/D/L and goals. Both allocate one game per club.
  function add(tab, f, forecast) {
    const h = tab[f.h],
      a = tab[f.a];
    let u, v, z, x, y;
    if (forecast) {
      [u, v, z] = forecast.probs;
      x = forecast.mu;
      y = forecast.nu;
    } else {
      if (!done(f)) throw Error('Cannot add an unfinished match without probabilities.');
      u = +(f.x > f.y);
      v = +(f.x === f.y);
      z = +(f.x < f.y);
      x = f.x;
      y = f.y;
    }
    h.p++;
    a.p++;
    h.w += u;
    h.d += v;
    h.l += z;
    h.gf += x;
    h.ga += y;
    h.pts += 3 * u + v;
    a.w += z;
    a.d += v;
    a.l += u;
    a.gf += y;
    a.ga += x;
    a.pts += 3 * z + v;
  }
  function table(keys, fs, adjust = {}) {
    const t = empty(keys);
    for (const f of fs) if (done(f)) add(t, f);
    for (const k of keys) t[k].pts += adjust[k] || 0;
    return t;
  }
  const config = { half: 35, gap: 12, pen: 4, shot: 0.3, prom: 0.24, rho: 0, amp: 1 };
  const modes = {
    balanced: {},
    form: { half: 12, gap: 13, pen: 6 },
    ratings: { half: 50, gap: 8, pen: 10 },
  };
  function fit(keys, played, prior = [], options = {}) {
    // prior[0] is the preceding season. Callers pass finished games only.
    const cfg = { ...config, ...options };
    const past = prior.slice(0, 2);
    const returning = new Set(clubs(past[0] || []));
    const promoted = new Set(returning.size ? keys.filter((k) => !returning.has(k)) : []);
    const all = [...new Set([...keys, ...clubs(past.flat())])];
    const n = all.length,
      index = Object.fromEntries(all.map((k, i) => [k, i]));
    const matches = [];
    let age = 0,
      total = 0,
      home = 0,
      away = 0,
      shotSum = 0,
      shotWeight = 0;
    for (const [season, fs] of [played, ...past].entries()) {
      // Decay is league games / ten, approximately rounds. A summer break costs
      // an additional gap. Start promoted sides from the same conservative prior.
      for (let i = 0; i < fs.length; i++) {
        const f = fs[i];
        if (!done(f)) throw Error('Unfinished result in training data.');
        if (season && (promoted.has(f.h) || promoted.has(f.a))) continue;
        const w = 2 ** (-(age + (fs.length - 1 - i) / 10) / cfg.half);
        const has = Number.isFinite(f.s) && Number.isFinite(f.t);
        if (has) {
          shotSum += w * (f.s + f.t);
          shotWeight += w * 2;
        }
        matches.push({ i: index[f.h], j: index[f.a], w, has, f });
        total += w;
        home += w * f.x;
        away += w * f.y;
      }
      age += fs.length / 10 + cfg.gap;
    }
    // Estimate the two venue scoring levels once, regularised for small samples.
    const bh = (home + 150 * 1.54) / (total + 150),
      ba = (away + 150 * 1.23) / (total + 150);
    const scale = clamp(((bh + ba) * 0.5 * (shotWeight + 50)) / (shotSum + 50 * 1.35), 0.82, 1.22);
    const arr = () => new Float64Array(n);
    const scored = arr(),
      conceded = arr(),
      atk = arr(),
      def = arr(),
      exposure = arr(),
      resistance = arr();
    for (let i = 0; i < n; i++) {
      const weak = promoted.has(all[i]);
      atk[i] = def[i] = 1;
      scored[i] = cfg.pen * Math.exp(weak ? -cfg.prom : 0);
      conceded[i] = cfg.pen * Math.exp(weak ? cfg.prom : 0);
    }
    for (const { i, j, w, f, has } of matches) {
      const blend = (g, s) => (has ? (1 - cfg.shot) * g + cfg.shot * scale * s : g);
      const a = w * blend(f.x, f.s),
        b = w * blend(f.y, f.t);
      scored[i] += a;
      scored[j] += b;
      conceded[i] += b;
      conceded[j] += a;
    }
    // Alternating exposure updates. Scoring against strong defences and
    // conceding to weak attacks have a different impact than raw goal totals.
    for (let pass = 0; pass < 15; pass++) {
      exposure.fill(cfg.pen);
      resistance.fill(cfg.pen);
      for (const { i, j, w } of matches) {
        exposure[i] += w * bh * def[j];
        exposure[j] += w * ba * def[i];
      }
      for (let i = 0; i < n; i++) atk[i] = scored[i] / exposure[i];
      for (const { i, j, w } of matches) {
        resistance[j] += w * bh * atk[i];
        resistance[i] += w * ba * atk[j];
      }
      for (let i = 0; i < n; i++) def[i] = conceded[i] / resistance[i];
    }
    const strength = Object.fromEntries(
      keys.map((k) => [k, { attack: atk[index[k]], concede: def[index[k]], promoted: promoted.has(k) }])
    );
    function rates(f) {
      const h = index[f.h],
        a = index[f.a];
      return [
        clamp(bh * (atk[h] * def[a]) ** cfg.amp, 0.24, 4.6),
        clamp(ba * (atk[a] * def[h]) ** cfg.amp, 0.24, 4.6),
      ];
    }
    return { rates, strength, bh, ba, cfg, predict: (f) => distribution(...rates(f), cfg.rho) };
  }
  function mass(mu) {
    const m = [Math.exp(-mu)];
    for (let i = 1; i <= 18; i++) m.push((m[i - 1] * mu) / i);
    return m;
  }
  // Joint score probabilities, with an optional low-score correction.
  function distribution(mu, nu, rho = 0, detail = true) {
    const H = mass(mu),
      A = mass(nu),
      probs = [0, 0, 0];
    const matrix = detail ? [] : null;
    let total = 0,
      best = -1,
      x = 0,
      y = 0;
    for (let i = 0; i < H.length; i++)
      for (let j = 0; j < A.length; j++) {
        let p = H[i] * A[j];
        if (i <= 1 && j <= 1 && rho)
          p *= i === 0 ? (j === 0 ? 1 - mu * nu * rho : 1 + mu * rho) : j === 0 ? 1 + nu * rho : 1 - rho;
        probs[i > j ? 0 : i === j ? 1 : 2] += p;
        total += p;
        if (detail) matrix.push({ x: i, y: j, p });
        if (p > best) {
          best = p;
          x = i;
          y = j;
        }
      }
    for (let k = 0; k < 3; k++) probs[k] /= total;
    const pick = probs.indexOf(Math.max(...probs));
    if (!detail) return { mu, nu, probs, pick, x, y };
    for (const r of matrix) r.p /= total;
    const likely = matrix
      .slice()
      .sort((a, b) => b.p - a.p)
      .slice(0, 5);
    const cdf = new Float64Array(matrix.length);
    let c = 0;
    for (let i = 0; i < matrix.length; i++) cdf[i] = Math.min(1, (c += matrix[i].p));
    cdf[cdf.length - 1] = 1;
    return { mu, nu, probs, pick, x, y, likely, cdf };
  }
  function projection(base, unplayed, prices) {
    const tab = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, { ...v }]));
    for (const g of unplayed) add(tab, g, prices[id(g)]);
    return rank(tab);
  }
  globalThis.Lab = {
    clamp,
    sum,
    names,
    clubs,
    done,
    id,
    chrono,
    unpack,
    seasons,
    empty,
    add,
    rank,
    table,
    config,
    modes,
    fit,
    distribution,
    projection,
  };
})();
