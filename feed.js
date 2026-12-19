/* Source adapters. Never add a prediction to points for a match already played. */
(() => {
  'use strict';
  const { names, seasons, id, done, table, chrono, validate } = Lab;
  const base = 'https://site.api.espn.com/apis/';
  const arch = 'https://raw.githubusercontent.com/openfootball/football.json/master/';
  const board = (dates) => base + 'site/v2/sports/soccer/eng.1/scoreboard?dates=' + dates;
  const normal = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/\b(?:fc|afc|football club)\b/g, '')
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]/g, '');
  const aliases = {
    mancity: 'MCI',
    manutd: 'MUN',
    manunited: 'MUN',
    brighton: 'BHA',
    wolves: 'WOL',
    newcastle: 'NEW',
    leeds: 'LEE',
    westham: 'WHU',
    hull: 'HUL',
    coventry: 'COV',
    ipswich: 'IPS',
    tottenham: 'TOT',
    spurs: 'TOT',
    nottmforest: 'NFO',
    leicester: 'LEI',
    westbrom: 'WBA',
    sheffieldutd: 'SHU',
    stoke: 'STK',
    swansea: 'SWA',
    huddersfield: 'HUD',
    norwich: 'NOR',
    cardiff: 'CAR',
    luton: 'LUT',
  };
  for (const [k, name] of Object.entries(names)) aliases[normal(name)] = k;
  const code = (s) => (Object.hasOwn(aliases, normal(s)) ? aliases[normal(s)] : null);
  const seasonPath = (y) => y + '-' + String(y + 1).slice(-2);
  const read = (k, def = null) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? def;
    } catch {
      return def;
    }
  };
  function write(k, d) {
    try {
      localStorage.setItem(k, JSON.stringify(d));
      return true;
    } catch {
      return false;
    }
  }
  async function json(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12500);
    try {
      const r = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: ctrl.signal,
      });
      if (!r.ok) throw Error('Feed returned HTTP ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }
  const number = (x) => (x == null || String(x).trim() === '' ? NaN : Number(x));
  function totals(raw, year) {
    const league = raw.children?.[0]?.standings || raw.standings;
    if (Number(league?.season ?? raw.season?.year ?? year) !== year || league?.entries?.length !== 20)
      return null;
    const rows = {};
    for (const row of league.entries) {
      const s = Object.fromEntries(row.stats.map((t) => [t.name, number(t.value ?? t.displayValue)]));
      const k = code(row.team.displayName);
      const v = {
        p: s.gamesPlayed,
        w: s.wins,
        d: s.ties ?? s.draws,
        l: s.losses,
        gf: s.pointsFor ?? s.goalsFor,
        ga: s.pointsAgainst ?? s.goalsAgainst,
        pts: s.points,
      };
      if (!k || rows[k] || !Object.values(v).every(Number.isInteger) || v.p !== v.w + v.l + v.d)
        return null;
      rows[k] = v;
    }
    return rows;
  }
  function shotIndex(team) {
    const st = Object.fromEntries(
      (team.statistics || []).map((s) => [s.name, number(s.displayValue ?? s.value)])
    );
    const { totalShots: x, shotsOnTarget: y } = st;
    if (!(x > 0 && y >= 0 && y <= x && x < 100)) return;
    return (22 * y + 3 * x) / 100;
  }
  function event(e, year) {
    const c = e.competitions?.[0],
      teams = c?.competitors || [];
    const home = teams.find((t) => t.homeAway === 'home'),
      away = teams.find((t) => t.homeAway === 'away');
    const h = code(home?.team?.displayName),
      a = code(away?.team?.displayName);
    const d = e.date || c?.date,
      season = e.season?.year ?? c?.season?.year;
    if (!h || !a || h === a || !Number.isFinite(Date.parse(d))) return null;
    if (
      year &&
      ((season != null && Number(season) !== year) || d < year + '-07-01' || d >= year + 1 + '-07-01')
    )
      return null;
    const status = e.status || c.status || {},
      st = status.type || {};
    const val = (t) => number(t.score?.value ?? t.score?.displayValue ?? t.score);
    const valid =
      st.completed === true &&
      !/abandon|postpon|cancel|suspend/i.test(st.name || '') &&
      [val(home), val(away)].every((x) => Number.isInteger(x) && x >= 0);
    const f = { h, a, d };
    if (valid) {
      f.x = val(home);
      f.y = val(away);
      const s = shotIndex(home),
        t = shotIndex(away);
      if (s != null && t != null) Object.assign(f, { s, t });
    }
    return { f, e, home, away, status, st, live: st.state === 'in', hx: val(home), ax: val(away) };
  }
  const yearURL = (y) => board(y) + '&limit=600';
  function fromArchive(raw) {
    return (raw.matches || [])
      .map((g) => {
        const a = code(g.team2),
          h = code(g.team1);
        const w = Number(String(g.round).match(/\d+/)?.[0]);
        const f = { a, h, w, d: g.date };
        const score = Array.isArray(g.score) ? g.score : g.score?.ft;
        if (
          Array.isArray(score) &&
          score.length === 2 &&
          score.every((x) => Number.isInteger(x) && x >= 0)
        ) {
          [f.x, f.y] = score;
        }
        return f;
      })
      .filter((g) => g.h && g.a && g.d);
  }
  function reconcile(fs, standings, oldAdjust = {}) {
    const keys = validate(fs),
      actual = table(keys, fs);
    const adjust = {};
    for (const k of keys) {
      if (!standings) {
        if (oldAdjust[k]) adjust[k] = oldAdjust[k];
        continue;
      }
      const row = standings[k];
      if (!row || ['p', 'w', 'l', 'd', 'gf', 'ga'].some((p) => row[p] !== actual[k][p]))
        throw Error('Results and standings disagree for ' + names[k] + '.');
      const difference = row.pts - actual[k].pts;
      if (difference !== 0) adjust[k] = difference;
    }
    return adjust;
  }
  function merge(old, boards, standings, archive = [], now = Date.now()) {
    // The schedule supplies stable fixture identities and round numbers. The
    // latest final score replaces the old value for that pairing, never appends.
    const map = new Map(old.fs.map((g) => [id(g), { ...g }]));
    const seen = new Set();

    for (const f of archive) {
      const g = map.get(id(f));
      if (g && done(f) && !done(g) && Date.parse(f.d) < now - 86400000) {
        g.x = f.x;
        g.y = f.y;
        g.d = f.d;
      }
    }
    for (const payload of boards)
      for (const e of payload.events || []) {
        const parsed = event(e, old.year);
        if (!parsed) continue;
        const f = parsed.f,
          k = id(f),
          g = map.get(k);
        if (!g) continue;
        seen.add(k);
        if (done(f)) {
          if (Date.parse(f.d) > now) throw Error('A future result was flagged as complete.');
          Object.assign(g, f);
        } else if (!done(g)) {
          g.d = f.d;
          if (/postpon|cancel|suspend/i.test(parsed.st.name)) g.pending = true;
          else delete g.pending;
        }
        if (done(g)) delete g.pending;
      }
    const fs = [...map.values()].sort(chrono);
    if (fs.some((f) => done(f) && Date.parse(f.d) > now))
      throw Error('A future result was flagged as complete.');
    if (!seen.size && !archive.length) throw Error('No matching fixtures.');
    const adjust = reconcile(fs, standings, old.adjust);
    if (!standings && seen.size < 380) throw Error('Could not verify the full set of results.');
    return {
      year: old.year,
      fs,
      adjust,
      checked: new Date(now).toISOString(),
      verified: !!standings,
      source: standings
        ? 'ESPN standings and results'
        : seen.size
          ? 'ESPN match results'
          : 'OpenFootball archive',
    };
  }
  const storage = 'matchday-lab-v6-season';
  // A new season is adopted only with a complete dated schedule and a
  // reconciled table. Keep the last known season usable through the summer.
  const seasonYear = (d = new Date()) => d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0);
  const standingsURL = (y) => base + 'v2/sports/soccer/eng.1/standings?season=' + y;
  const archiveURL = (y) => arch + seasonPath(y) + '/en.1.json';
  function register(catalogue) {
    for (const [k, v] of Object.entries(catalogue || {})) {
      if (
        !/^[A-Z0-9]{2,6}$/.test(k) ||
        typeof v !== 'string' ||
        !v.trim() ||
        v.length > 80 ||
        /[<>]/.test(v)
      )
        continue;
      if (Object.hasOwn(names, k) && normal(names[k]) !== normal(v)) continue;
      names[k] = v;
      aliases[normal(v)] = k;
    }
  }
  function restore(s) {
    register(s.additions);
    for (const [y, prior] of Object.entries(s.history || {})) {
      if (!/^\d{4}$/.test(y) || +y < MDL_DATA.season || +y >= s.year) continue;
      validate(prior);
      if (prior.every(done)) seasons[y] = prior;
    }
  }
  async function nextSeason(old, y, request) {
    const [tab, calendar, ...boards] = await Promise.all([
      request(standingsURL(y)),
      request(archiveURL(y)),
      request(yearURL(y)),
      request(yearURL(y + 1)),
    ]);
    const additions = { ...old.additions };
    for (const r of tab.children?.[0]?.standings?.entries || []) {
      const name = r.team.displayName,
        k = r.team.abbreviation;
      if (!code(name) && k && !names[k]) additions[k] = name;
    }
    register(additions);
    const totalsNow = totals(tab, y);
    if (!totalsNow) throw Error('New season standings not available.');
    const fs = fromArchive(calendar);
    validate(fs);
    if (fs.some((f) => f.d < y + '-07-01' || f.d >= y + 1 + '-07-01'))
      throw Error('Schedule year mismatch.');
    const history = {};
    for (const previous of [y - 1, y - 2]) {
      if (previous < MDL_DATA.season) continue;
      let prior = previous === old.year ? old.fs : seasons[previous];
      if (prior?.length !== 380 || !prior.every(done)) {
        let historical = fromArchive(await request(archiveURL(previous)));
        validate(historical);
        const source = (
          await Promise.allSettled([request(yearURL(previous)), request(yearURL(previous + 1))])
        )
          .map((q) => q.value)
          .filter(Boolean);
        if (source.length) {
          const index = new Map(historical.map((f) => [id(f), f]));
          for (const b of source)
            for (const e of b.events || []) {
              const f = event(e, previous)?.f,
                entry = f && index.get(id(f));
              if (entry && done(f)) Object.assign(entry, f);
            }
        }
        prior = historical.sort(chrono);
      }
      validate(prior);
      if (!prior.every(done)) throw Error('Missing prior results.');
      history[previous] = prior;
    }
    const next = merge({ year: y, fs }, boards, totalsNow);
    Object.assign(next, { additions, history });
    restore(next);
    write(storage, next);
    fullAt = Date.now();
    return next;
  }

  function start() {
    const data = globalThis.MDL_DATA;
    const snapshot = {
      year: data.season,
      fs: seasons[data.season],
      checked: data.checked,
      adjust: {},
      verified: true,
      source: 'Bundled results',
    };
    const saved = read(storage);
    try {
      if (
        Number.isInteger(saved?.year) &&
        saved.year >= snapshot.year &&
        saved.year <= Math.max(snapshot.year, seasonYear()) &&
        Date.parse(saved.checked) >= Date.parse(snapshot.checked) &&
        (saved.year > snapshot.year || saved.fs.filter(done).length >= snapshot.fs.filter(done).length) &&
        Object.values(saved.adjust || {}).every(Number.isInteger)
      ) {
        restore(saved);
        validate(saved.fs);
        return { ...saved, source: 'Saved results' };
      }
    } catch {}
    return snapshot;
  }
  let fullAt = 0;
  async function refresh(old, force = false, request = json) {
    const y = old.year,
      now = new Date();
    if (seasonYear(now) > y) return nextSeason(old, seasonYear(now), request);
    const full = force || Date.now() - fullAt > 6 * 3600000;
    const month = (d) => d.toISOString().slice(0, 7).replace('-', '');
    const dates = full
      ? [yearURL(y), yearURL(y + 1)]
      : [...new Set([month(now), month(new Date(+now - 2 * 86400000))])].map((m) => board(m));
    const [tab, ...calls] = await Promise.allSettled([request(standingsURL(y)), ...dates.map(request)]);
    const standings = tab.value ? totals(tab.value, y) : null;
    const boards = calls.map((r) => r.value).filter((r) => r?.events?.length);
    let next;
    try {
      next = merge(old, boards, standings);
    } catch (e) {
      if (!full) return refresh(old, true, request);
      // When the results endpoint is late, the community archive can fill a
      // missing score only if it reconciles to the independently fetched table.
      if (!standings) throw e;
      const archive = fromArchive(await request(archiveURL(y)));
      next = merge(old, boards, standings, archive);
      next.source = 'ESPN standings and OpenFootball';
    }
    if (old.history) Object.assign(next, { history: old.history, additions: old.additions });
    if (full) fullAt = Date.now();
    write(storage, next);
    return next;
  }
  globalThis.Feed = {
    start,
    refresh,
    read,
    write,
    json,
    arch,
    seasonPath,
    board,
    code,
    event,
    totals,
    fromArchive,
    reconcile,
    merge,
    nextSeason,
    seasonYear,
  };
})();
