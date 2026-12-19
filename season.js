/* Season accounting and Monte Carlo. No browser APIs required. */
(() => {
  'use strict';
  const { clubs, chrono, done, id, table, rank, fit, projection, modes, distribution, names, clamp } = Lab;
  const day = 86400000;
  const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  function validate(games) {
    if (!Array.isArray(games) || games.length !== 380) throw Error('Expected 380 league fixtures.');
    const keys = clubs(games);
    if (keys.length !== 20 || keys.some((k) => !Object.hasOwn(names, k)))
      throw Error('Expected 20 known clubs.');
    const seen = new Set();
    for (const g of games) {
      if (g.a === g.h || seen.has(id(g))) throw Error('Duplicate fixture or invalid pairing.');
      seen.add(id(g));
      if (!Number.isInteger(g.w) || g.w < 1 || g.w > 38 || !Number.isFinite(Date.parse(g.d)))
        throw Error('Check fixture dates and weeks.');
      if ((g.x != null || g.y != null) && (!done(g) || Math.min(g.x, g.y) < 0 || Math.max(g.x, g.y) > 40))
        throw Error('Invalid final score.');
      for (const v of [g.s, g.t])
        if (v != null && (!Number.isFinite(v) || v < 0 || v > 30)) throw Error('Invalid shot measure.');
    }
    return keys;
  }
  function weeks(fixtures) {
    // Preserve matchweek numbers, but move rearranged games to their playing
    // week when their date is clearly closer to a different group of fixtures.
    const anchors = Array.from({ length: 38 }, (_, i) => {
      const group = fixtures.filter((f) => f.w === i + 1).map((f) => Date.parse(f.d));
      return group.length ? median(group) : null;
    });
    const fs = fixtures.map((f) => {
      const date = Date.parse(f.d);
      let w = f.w,
        dist = Math.abs(anchors[w - 1] - date);
      if (dist > 4 * day)
        anchors.forEach((t, i) => {
          if (t && Math.abs(t - date) < dist) {
            dist = Math.abs(t - date);
            w = i + 1;
          }
        });
      return { ...f, week: w };
    });
    const last = Math.max(0, ...fs.filter(done).map((f) => f.week));
    const hasPending = fs.some((f) => !done(f));
    const next = hasPending
      ? Math.min(38, Math.max(1, last + (fs.some((f) => f.week === last && !done(f)) ? 0 : 1)))
      : 39;
    for (const f of fs)
      if (!done(f) && f.week < next) {
        f.rearranged = true;
        f.week = next;
      }
    return { fs, last, next };
  }
  function season(snapshot, mode = 'balanced') {
    const { year, adjust = {} } = snapshot;
    const keys = validate(snapshot.fs);
    const { fs, last, next } = weeks([...snapshot.fs].sort(chrono));
    const past = fs.filter(done),
      future = fs.filter((g) => !done(g));
    const prior = [Lab.seasons[year - 1] || [], Lab.seasons[year - 2] || []].map((gs) => gs.filter(done));
    const base = table(keys, past, adjust),
      now = rank(base);
    const model = fit(keys, past, prior, modes[mode]);
    const predictions = Object.fromEntries(future.map((g) => [id(g), model.predict(g)]));
    const frames = [now];
    for (let w = 1; w <= 38; w++) {
      if (w < next)
        frames.push(
          w >= last
            ? now
            : rank(
                table(
                  keys,
                  past.filter((f) => f.week <= w)
                )
              )
        );
      else
        frames.push(
          projection(
            base,
            future.filter((f) => f.week <= w),
            predictions
          )
        );
    }
    if (frames[38].some((t) => t.p !== 38)) throw Error('The forecast must include 38 games per club.');
    return {
      year,
      mode,
      keys,
      fs,
      past,
      future,
      prior,
      last,
      next,
      now,
      base,
      model,
      predictions,
      frames,
      final: frames[38],
    };
  }
  function random(seed) {
    let n = seed | 0;
    return () => {
      n = (n + 0x6d2b79f5) | 0;
      let t = Math.imul(n ^ (n >>> 15), n | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function draw(cdf, x) {
    let lo = 0,
      hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] > x) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }
  function quantile(bins, q) {
    const limit = Math.ceil(bins.reduce((a, b) => a + b, 0) * q);
    let total = 0;
    for (let i = 0; i < bins.length; i++) {
      total += bins[i];
      if (total >= limit) return i + 1;
    }
    return bins.length;
  }
  function simulation(S, n = 5000) {
    // Common random numbers make reruns repeatable. Sample the exact same
    // joint score distribution used for the fixture probabilities.
    const rng = random(98731 + S.year);
    const { keys, base, predictions } = S;
    const initial = keys.map((k) => base[k]),
      idx = Object.fromEntries(keys.map((k, i) => [k, i]));
    const pts0 = Int32Array.from(initial, (t) => t.pts),
      gd0 = Int32Array.from(initial, (t) => t.gf - t.ga),
      gf0 = Int32Array.from(initial, (t) => t.gf);
    const p = pts0.slice(),
      d = gd0.slice(),
      g = gf0.slice(),
      ties = new Float64Array(20);
    const order = keys.map((_, i) => i);
    const rounds = Array.from({ length: 39 }, () => []);
    for (const f of S.future)
      rounds[f.week].push({ a: idx[f.a], h: idx[f.h], cdf: predictions[id(f)].cdf });
    const hist = keys.map(() => Array.from({ length: 39 }, () => new Uint32Array(20)));
    const score = keys.map(() => new Float64Array(n));
    const compare = (a, b) => p[b] - p[a] || d[b] - d[a] || g[b] - g[a] || ties[a] - ties[b];
    let complete = 0;
    function trial() {
      p.set(pts0);
      d.set(gd0);
      g.set(gf0);
      for (let i = 0; i < 20; i++) ties[i] = rng();
      for (let w = S.next; w <= 38; w++) {
        for (const f of rounds[w]) {
          const k = draw(f.cdf, rng()),
            x = Math.floor(k / 19),
            y = k % 19;
          const h = f.h,
            a = f.a;
          if (x > y) p[h] += 3;
          else if (x === y) {
            p[h]++;
            p[a]++;
          } else p[a] += 3;
          g[h] += x;
          g[a] += y;
          d[h] += x - y;
          d[a] += y - x;
        }
        order.sort(compare);
        for (let r = 0; r < 20; r++) hist[order[r]][w][r]++;
      }
      if (!S.future.length) for (let r = 0; r < 20; r++) hist[idx[S.now[r].k]][38][r]++;
      for (let i = 0; i < 20; i++) score[i][complete] = p[i];
      complete++;
    }
    function step(count = 100) {
      const limit = Math.min(n, complete + count);
      while (complete < limit) trial();
      return complete / n;
    }
    function finish() {
      if (complete < n) throw Error('Simulation incomplete.');
      const rows = keys.map((k, i) => {
        const bins = Array.from(hist[i][38]);
        const range = hist[i].map((b, w) => (w >= S.next ? [quantile(b, 0.1), quantile(b, 0.9)] : null));
        const s = score[i].sort();
        return {
          k,
          bins,
          range,
          n,
          probs: bins.map((x) => x / n),
          title: bins[0] / n,
          drop: (bins[17] + bins[18] + bins[19]) / n,
          avgRank: bins.reduce((s, v, i) => s + v * (i + 1), 0) / n,
          avgPts: s.reduce((a, b) => a + b, 0) / n,
          lo: quantile(bins, 0.1),
          hi: quantile(bins, 0.9),
          ptsLo: s[Math.ceil(n * 0.1) - 1],
          ptsHi: s[Math.ceil(n * 0.9) - 1],
        };
      });
      return { n, rows, byKey: Object.fromEntries(rows.map((row) => [row.k, row])) };
    }
    return { step, finish };
  }
  // Replay today's model as of each previous match date. This is retrospective.
  function replay(S) {
    const out = [],
      actual = S.past;
    for (let i = 0, j; i < actual.length; i = j) {
      j = i + 1;
      while (j < actual.length && actual[i].d.slice(0, 10) === actual[j].d.slice(0, 10)) j++;
      const model = fit(S.keys, actual.slice(0, i), S.prior, modes[S.mode]);
      for (const f of actual.slice(i, j)) {
        const pred = distribution(...model.rates({ h: f.h, a: f.a }), model.cfg.rho, false);
        const outcome = f.x === f.y ? 1 : f.x > f.y ? 0 : 2;
        out.push({ f, pred, hit: pred.pick === outcome, exact: pred.x === f.x && pred.y === f.y });
      }
    }
    return out;
  }
  Object.assign(Lab, { validate, season, weeks, draw, quantile, simulation, replay });
})();
