/* Match centre and the two-player challenge live entirely on this device. */
(() => {
  'use strict';
  const { $, esc, icon, shirt, short, day, gameTime, probabilities } = UI;
  const { names, done, id, chrono } = Lab;
  const storeKey = 'matchday-lab-predictions',
    german = 'https://api.openligadb.de/getmatchdata/';
  const seasonHistory = () =>
    Object.entries(Lab.seasons)
      .filter(([y]) => +y < S.year)
      .flatMap(([, games]) => games);
  const extra = MDL_H2H.map(([d, tier, h, a, x, y]) => ({ d, tier, h, a, x, y }));
  let S,
    active = false,
    list = [],
    current,
    version = 0,
    phase = 0,
    pick,
    timer,
    historyVersion = 0;
  const memory = {},
    drafts = {};
  const provider = () => $('provider').value;
  const date = () => $('matchDate').value;
  const message = (t) => ($('message').textContent = t);
  const matchKey = (m) => m.provider + ':' + m.key;
  const pairKey = (m) =>
    m.provider === 'espn' ? 'pl:' + Feed.seasonYear(new Date(m.f.d)) + ':' + id(m.f) : matchKey(m);
  const missions = [
    'Which matters more for the title race, scoring more goals or conceding fewer? Pick a club and check its goal difference on the Forecast page.',
    'Pick a score each before kick-off. Can either of you beat the model’s most likely score?',
    'Choose one match and add up all three result chances. Work out the away side’s expected points together.',
    'Change the model to Recent form. Find the club whose final points change the most.',
    'Run 1,000 seasons and then 10,000. Which team’s chances change the most?',
  ];
  let mission = 1;
  const showMission = () => ($('mission').textContent = missions[mission]);
  $('newMission').onclick = () => {
    mission = (mission + 1) % missions.length;
    showMission();
  };
  function leagueGame(f) {
    return {
      provider: 'espn',
      key: 'pl-' + S.year + '-' + id(f),
      f,
      h: f.h,
      a: f.a,
      home: names[f.h],
      away: names[f.a],
      score: done(f) ? [f.x, f.y] : null,
      ft: done(f),
      live: false,
      label: done(f)
        ? 'Full time'
        : f.pending
          ? 'Postponed'
          : Date.parse(f.d) < Date.now()
            ? 'Score pending'
            : 'Scheduled',
      events: [],
      stats: [],
    };
  }
  function parseESPN(e) {
    const match = Feed.event(e);
    if (!match) return null;
    const { f, home, away, st, status, hx, ax, live } = match;
    const existing = S.fs.find((g) => id(g) === id(f) && day(g.d) === day(f.d));
    const game = leagueGame(existing && done(existing) && !done(f) ? existing : f);
    const c = e.competitions[0];
    game.key = String(e.id);
    game.ground = c.venue?.fullName;
    game.live = live && !game.ft;
    if (game.live && Number.isFinite(hx) && Number.isFinite(ax)) game.score = [hx, ax];
    if (!game.ft)
      game.label = game.live
        ? 'Live · ' + (status.displayClock || st.shortDetail || 'In play')
        : st.description || game.label;
    game.events = (c.details || [])
      .filter((d) => d.scoringPlay || d.redCard || d.yellowCard || /goal|card/i.test(d.type?.text || ''))
      .map((d) => ({
        time: d.clock?.displayValue || '',
        what: d.type?.text || 'Goal',
        player: d.athletesInvolved?.[0]?.displayName || '',
        team: d.team?.id === home.id ? f.h : d.team?.id === away.id ? f.a : '',
      }));
    const stat = (t, k) => t.statistics?.find((s) => s.name === k)?.displayValue;
    if (game.ft || game.live)
      game.stats = Object.entries({
        possessionPct: 'Possession',
        totalShots: 'Shots',
        shotsOnTarget: 'On target',
        wonCorners: 'Corners',
        foulsCommitted: 'Fouls',
      }).flatMap(([k, label]) => {
        const u = stat(home, k),
          v = stat(away, k);
        if (u == null || v == null) return [];
        const print = (x) => (k === 'possessionPct' ? parseFloat(x) + '%' : x);
        return [[label, print(u), print(v)]];
      });
    return game;
  }
  function bundesliga(m) {
    const h = String(m.team1?.teamId ?? m.team1?.teamID ?? ''),
      a = String(m.team2?.teamId ?? m.team2?.teamID ?? '');
    const d = m.matchDateTimeUTC || m.matchDateTime;
    if (!h || !a || !Number.isFinite(Date.parse(d))) return null;
    const now = Date.now() - Date.parse(d),
      result = m.matchResults?.find((r) => r.resultTypeID === 2);
    const goals = m.goals || [],
      last = goals.at(-1);
    const ft = !!m.matchIsFinished && !!result;
    const live = !m.matchIsFinished && now > 0 && now < 3 * 3600000 && !!last;
    const score = ft
      ? [result.pointsTeam1, result.pointsTeam2]
      : live
        ? [last.scoreTeam1, last.scoreTeam2]
        : null;
    return {
      provider: 'openliga',
      key: String(m.matchID),
      f: { h, a, d },
      h,
      a,
      home: m.team1.teamName,
      away: m.team2.teamName,
      score,
      live,
      ft,
      label: ft ? 'Full time' : live ? 'Latest reported score' : now < 0 ? 'Scheduled' : 'Score pending',
      ground: m.location?.locationStadium,
      stats: [],
      events: goals.map((g) => ({
        time: (g.matchMinute || '?') + '′',
        what: 'Goal',
        team: g.scoreTeam1 + '–' + g.scoreTeam2,
        player: g.goalGetterName,
      })),
    };
  }
  function demo() {
    const scores = [
      [0, 0],
      [0, 0],
      [1, 0],
      [1, 0],
      [1, 1],
      [2, 1],
      [2, 1],
    ];
    const labels = ['Before kick-off', '12′', '27′', 'Half time', '62′', '81′', 'Full time'];
    return {
      provider: 'demo',
      key: 'fictional-city-arsenal',
      f: { h: 'MCI', a: 'ARS', d: day(Date.now()) + 'T15:00:00Z' },
      h: 'MCI',
      a: 'ARS',
      home: names.MCI,
      away: names.ARS,
      score: scores[phase],
      ft: phase === 6,
      live: phase > 0 && phase < 6,
      label: 'Demo · ' + labels[phase],
      events: [
        [2, 27, 'MCI', 'City take the lead'],
        [4, 62, 'ARS', 'Arsenal equalise'],
        [5, 81, 'MCI', 'City score a second'],
      ]
        .filter(([p]) => p <= phase)
        .map(([, t, team, player]) => ({ time: t + '′', what: 'Goal', team, player })),
      stats: phase
        ? [
            ['Possession', '59%', '41%'],
            ['Shots', phase * 2, phase + 1],
            ['On target', phase, Math.floor(phase / 2)],
          ]
        : [],
    };
  }
  function renderHistory(rows, m, note) {
    const history = rows
      .filter(
        (r) =>
          r &&
          r.d.slice(0, 10) < m.f.d.slice(0, 10) &&
          ((r.h === m.h && r.a === m.a) || (r.h === m.a && r.a === m.h))
      )
      .sort((a, b) => chrono(b, a))
      .slice(0, 10);
    const won = history.filter((r) => (r.h === m.h ? r.x > r.y : r.y > r.x)).length,
      drawn = history.filter((r) => r.x === r.y).length;
    $('h2hCount').textContent = history.length + ' games';
    $('h2hSummary').innerHTML = history.length
      ? `<div class="stats"><div><small>${esc(m.home)}</small><strong>${won} wins</strong></div><div><small>Draws</small><strong>${drawn}</strong></div><div><small>${esc(m.away)}</small><strong>${history.length - won - drawn} wins</strong></div></div>`
      : '';
    $('h2hList').innerHTML = history
      .map(
        (
          r
        ) => `<div class="meeting"><small>${new Date(r.d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'Europe/London' })} · ${r.level || (r.tier === 2 ? 'CH' : 'PL')}</small>
      <span class="${r.x > r.y ? 'winner' : ''}">${esc(r.home || short(r.h))}</span><b>${r.x}–${r.y}</b><span class="${r.y > r.x ? 'winner' : ''}">${esc(r.away || short(r.a))}</span></div>`
      )
      .join('');
    $('h2hNote').textContent = note;
  }
  const germanCache = new Map();
  async function history(m) {
    const n = ++historyVersion;
    if (m.provider !== 'openliga') {
      renderHistory(
        [...extra, ...seasonHistory(), ...S.past],
        m,
        (m.provider === 'demo' ? 'Real history for this demo pairing. ' : '') +
          'Previous Premier League and available Championship games since 2011. Cup ties excluded. Some pairings have fewer than ten results.'
      );
      return;
    }
    renderHistory([], m, 'Checking OpenLigaDB…');
    try {
      const url = german + encodeURIComponent(m.h) + '/' + encodeURIComponent(m.a);
      if (!germanCache.has(url)) germanCache.set(url, await Feed.json(url));
      const matches = germanCache
        .get(url)
        .filter((q) => q.leagueShortcut === 'bl1')
        .map(bundesliga)
        .filter((g) => g?.ft);
      if (n !== historyVersion) return;
      renderHistory(
        matches.map((g) => ({
          ...g.f,
          x: g.score[0],
          y: g.score[1],
          home: g.home,
          away: g.away,
          level: 'BL',
        })),
        m,
        'Previous Bundesliga games reported by OpenLigaDB.'
      );
    } catch {
      if (n === historyVersion)
        renderHistory([], m, 'Head-to-head records are unavailable from OpenLigaDB.');
    }
  }
  function picks(m) {
    const saved = Feed.read(storeKey, {});
    const key = pairKey(m),
      record = memory[key] || saved[key] || saved[matchKey(m)] || {};
    const label = (who) => (who === 'dad' ? 'Dad' : 'Son');
    const started = () => m.live || m.ft || (m.provider !== 'demo' && Date.now() >= Date.parse(m.f.d));
    const points = (p) =>
      !p
        ? 'No pick'
        : p.late
          ? 'Practice'
          : !m.ft
            ? 'Saved'
            : m.score[0] === p.home && m.score[1] === p.away
              ? '3 pts'
              : Math.sign(m.score[0] - m.score[1]) === Math.sign(p.home - p.away)
                ? '1 pt'
                : '0 pts';
    $('picks').innerHTML = ['dad', 'son']
      .map((who) => {
        const p = record[who],
          v = drafts[key + who] || p || { home: 1, away: 1 };
        const locked = m.ft || (started() && p && !p.late);
        const field = (side) =>
          `<input type="number" inputmode="numeric" id="${who}${side}" aria-label="${label(who)} ${side} goals" min="0" max="20" required value="${esc(v[side.toLowerCase()])}" ${locked ? 'disabled' : ''}>`;
        return `<form id="${who}Form" class="pick"><b>${label(who)}</b><div>${field('Home')} – ${field('Away')}</div><button class="btn" id="${who}Save" ${locked ? 'disabled' : ''}>${locked ? 'Locked' : 'Save'}</button><span>${points(p)}</span></form>`;
      })
      .join('');
    for (const who of ['dad', 'son']) {
      const form = $(who + 'Form'),
        home = $(who + 'Home'),
        away = $(who + 'Away');
      const get = () => ({ home: home.value, away: away.value });
      form.oninput = () => (drafts[key + who] = get());
      form.onsubmit = (e) => {
        e.preventDefault();
        if (m.ft || current !== m || !form.reportValidity()) return;
        const next = Feed.read(storeKey, {}),
          stored = memory[key] || next[key] || next[matchKey(m)] || {};
        if (started() && stored[who] && !stored[who].late) {
          picks(m);
          return;
        }
        stored[who] = {
          home: +home.value,
          away: +away.value,
          late: started(),
          created: new Date().toISOString(),
        };
        memory[key] = next[key] = stored;
        if (m.provider === 'espn' && !m.key.startsWith('pl-')) next[matchKey(m)] = stored;
        const ok = Feed.write(storeKey, next);
        delete drafts[key + who];
        picks(m);
        $('saveMsg').textContent =
          label(who) + (ok ? ' saved.' : ' saved for this visit only. Storage is unavailable.');
      };
    }
  }
  function display(m) {
    current = m;
    $('saveMsg').textContent = '';
    $('refresh').innerHTML =
      m?.provider === 'demo'
        ? (phase === 6 ? 'Restart' : 'Next phase') + icon('right')
        : icon('refresh') + ' Refresh';
    if (!m) {
      historyVersion++;
      $('matchBoard').innerHTML =
        '<h2>No match selected</h2><p>Try another date or open the family demo.</p><button id="tryDemo" class="btn primary">Play the demo</button>';
      $('tryDemo').onclick = () => {
        $('provider').value = 'demo';
        load();
      };
      for (const k of ['events', 'statistics', 'h2hList', 'h2hSummary', 'h2hCount', 'h2hNote', 'picks'])
        $(k).replaceChildren();
      return;
    }
    const home = m.home,
      away = m.away;
    const game = S.fs.find((f) => id(m.f) === id(f) && day(f.d) === day(m.f.d));
    const p = game && m.provider === 'espn' && !m.ft ? S.predictions[id(m.f)] : null;
    $('matchBoard').innerHTML = `<span class="tag">${esc(m.label)}</span>
      <div class="teams"><div>${shirt(m.h, true)}<h3>${esc(home)}</h3></div><strong>${m.score ? esc(m.score.join(' – ')) : 'vs'}</strong><div>${shirt(m.a, true)}<h3>${esc(away)}</h3></div></div>
      <p>${m.provider === 'demo' ? 'Fictional match · Use Next phase to advance' : esc(gameTime(m.f) + (m.ground ? ' · ' + m.ground : ''))}</p>
      ${p ? '<div class="preOdds"><small>Pre-match forecast · Likeliest score ' + p.x + '–' + p.y + '</small>' + probabilities(p, m.h, m.a) + '</div>' : ''}`;
    $('events').innerHTML =
      m.events
        .map(
          (e) =>
            `<div class="event"><b>${esc(e.time)}</b><span>${esc(e.what)} · ${esc(e.player)}</span><small>${esc(e.team)}</small></div>`
        )
        .join('') || '<p class="note">No events reported for this match.</p>';
    $('statistics').innerHTML =
      m.stats
        .map(([title, h, a]) => {
          const pct = (100 * parseFloat(h)) / (parseFloat(h) + parseFloat(a)) || 0;
          return `<div class="statRow"><div class="between"><b>${esc(h)}</b>${esc(title)}<b>${esc(a)}</b></div><div class="probBar"><i style="width:${pct}%"></i><i></i><i style="flex:1"></i></div></div>`;
        })
        .join('') || '<p class="note">Statistics appear when supplied by the feed.</p>';
    history(m);
    picks(m);
  }
  function choose(games, want) {
    list = games;
    const pos = list.findIndex((m) => id(m.f) === want);
    const i =
      pos >= 0
        ? pos
        : Math.max(
            0,
            list.findIndex((m) => m.live)
          );
    $('fixture').innerHTML =
      list.map((m, i) => `<option value="${i}">${esc(m.home + ' v ' + m.away)}</option>`).join('') ||
      '<option>No fixtures</option>';
    $('fixture').disabled = !list.length;
    $('fixture').value = String(i);
    display(list[i]);
  }
  async function load(want = null) {
    const seq = ++version,
      src = provider(),
      d = date(),
      isDemo = src === 'demo';
    $('matchDate').disabled = $('auto').disabled = isDemo;
    $('refresh').disabled = false;
    if (isDemo) {
      choose([demo()]);
      message('Demo · Choose your scores before advancing the clock.');
      return;
    }
    if (!d) {
      choose([]);
      message('Select a match date.');
      return;
    }
    const backup = src === 'espn' ? S.fs.filter((g) => day(g.d) === d).map(leagueGame) : [];
    const keep = current?.provider === src && day(current.f.d) === d;
    const selected = want || (keep ? id(current.f) : null);
    if (!keep) choose(backup, selected);
    $('refresh').disabled = true;
    message('Checking the match feed…');
    try {
      if (!navigator.onLine) throw Error('Offline');
      const year = +d.slice(0, 4) - (+d.slice(5, 7) < 7 ? 1 : 0);
      const raw = await Feed.json(
        src === 'espn' ? Feed.board(d.replaceAll('-', '')) : german + 'bl1/' + year
      );
      if (seq !== version || !active) return;
      const rows = (src === 'espn' ? raw.events.map(parseESPN) : raw.map(bundesliga)).filter(
        (m) => m && day(m.f.d) === d
      );
      const missing = backup.filter((m) => !rows.some((z) => id(z.f) === id(m.f)));
      choose([...rows, ...missing], selected);
      message(
        !list.length
          ? 'No matches on this date. Choose another date or try the family demo.'
          : (src === 'espn' ? 'ESPN' : 'OpenLigaDB') +
              ' · Checked ' +
              new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/London' }) +
              ' UK' +
              (missing.length ? ' · Some games from saved fixtures' : '')
      );
    } catch {
      if (seq !== version || !active) return;
      if (!keep || !current) choose(backup, selected);
      message(
        'Match feed unavailable. ' +
          (list.length ? 'Showing saved match details.' : 'Try another date or the demo.')
      );
    } finally {
      if (seq === version) $('refresh').disabled = false;
    }
  }
  $('fixture').onchange = () => display(list[+$('fixture').value]);
  $('provider').onchange = () => {
    phase = 0;
    load();
  };
  $('matchDate').onchange = () => load();
  $('refresh').onclick = () => {
    if (provider() === 'demo') phase = (phase + 1) % 7;
    load();
  };
  function close() {
    active = false;
    clearInterval(timer);
    version++;
    historyVersion++;
  }
  function open(season, fixture) {
    close();
    active = true;
    S = season;
    if (fixture) $('provider').value = 'espn';
    const today = day(Date.now());
    if (fixture) $('matchDate').value = day(fixture.d);
    else if (!date())
      $('matchDate').value = S.fs.some((g) => day(g.d) === today)
        ? today
        : day((S.future.find((f) => day(f.d) > today) || S.past.at(-1) || S.fs[0]).d);
    showMission();
    load(fixture ? id(fixture) : null);
    timer = setInterval(() => {
      if (!document.hidden && $('auto').checked && provider() !== 'demo' && !$('refresh').disabled) load();
    }, 90000);
  }
  globalThis.Match = {
    open,
    close,
    update: (season) => {
      S = season;
      if (active && provider() === 'espn') load();
    },
  };
})();
