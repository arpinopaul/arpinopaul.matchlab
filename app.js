/* View state. All forecasts, weekly tables and simulations share one season. */
(() => {
  'use strict';
  const {
    $,
    esc,
    icon,
    shirt,
    short,
    kit,
    club,
    ordinal,
    percent,
    signed,
    date,
    gameTime,
    options,
    probabilities,
    csv,
  } = UI;
  const { names, clamp, done, id, sum } = Lab;
  let snapshot = Feed.start(),
    S,
    sim,
    replay,
    page,
    clubKey,
    week = 38,
    simToken = 0,
    target,
    busy = false;
  const row = (w, k = clubKey) => S.frames[w].find((t) => t.k === k);
  const mode = () => $('plModel').value;
  const getPage = () =>
    ['sim', 'match', 'accuracy'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'league';
  const count = (x) => x.toLocaleString('en-GB');
  function dataStatus(label, reason = '') {
    $('syncLabel').textContent = label;
    $('sourceBtn').classList.toggle('current', label === 'Updated');
    const time = new Date(snapshot.checked).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Europe/London',
    });
    const adjustments = Object.entries(snapshot.adjust || {})
      .map(([k, n]) => short(k) + ' ' + signed(n))
      .join(', ');
    $('syncDetail').textContent =
      `${snapshot.source} · ${time} UK. ${S.past.length} results, ${S.future.length} remaining. ${snapshot.verified ? 'Table reconciled with standings.' : 'Table calculated from scores only.'} ${adjustments ? 'Points adjustments include ' + adjustments + '. ' : ''}${reason}`;
    $('topNotice').hidden = !reason;
    $('topNotice').textContent = reason
      ? `${reason} Showing ${S.past.length} full-time results checked ${time} UK.`
      : '';
  }
  async function refresh(force = false) {
    if (busy) return;
    busy = true;
    $('plReload').disabled = true;
    dataStatus('Checking');
    try {
      if (!navigator.onLine) throw Error('Offline');
      const next = await Feed.refresh(snapshot, force);
      const differs =
        JSON.stringify([next.fs, next.adjust]) !== JSON.stringify([snapshot.fs, snapshot.adjust]);
      snapshot = next;
      if (differs) {
        const rollover = S.year !== next.year;
        build();
        if (rollover) route();
      } else {
        saveUpcoming();
        if (page === 'accuracy') journal();
      }
      dataStatus(next.verified ? 'Updated' : 'Scores only');
    } catch (err) {
      dataStatus(
        snapshot.source === 'Saved results' ? 'Saved' : 'Snapshot',
        navigator.onLine ? 'Couldn’t confirm an update.' : 'You’re offline.'
      );
    } finally {
      busy = false;
      $('plReload').disabled = false;
    }
  }
  function setWeek(w, align = true) {
    week = w === 0 ? 0 : clamp(w, 1, 38);
    const cursor = week || Math.max(1, S.last);
    $('plWeek').value = cursor;
    $('plWeek').setAttribute('aria-valuetext', week ? 'Matchweek ' + week : 'Current table');
    $('plPrev').disabled = cursor <= 1;
    $('plNext').disabled = cursor >= 38;
    $('plNow').classList.toggle('on', !week);
    $('plEnd').classList.toggle('on', week === 38);
    $('weekTag').textContent = week ? 'GW ' + week : 'NOW';
    $('plWeek').style.setProperty('--real', 100 * clamp((S.next - 2) / 37, 0, 1) + '%');
    $('plWeekLabel').textContent = !week
      ? 'Current table'
      : week >= S.next
        ? week === 38
          ? 'Projected table'
          : 'Projected · GW ' + week
        : week === 38
          ? 'Final table'
          : 'Results · GW ' + week;
    if (align) {
      $('gameWeek').value = week || Math.min(38, S.next);
      games();
    }
    standings();
    trend();
  }
  const change = (n) =>
    n === 0
      ? '<span class="flat">–</span>'
      : `<span class="${n > 0 ? 'up' : 'down'}" aria-label="${n > 0 ? 'up' : 'down'} ${Math.abs(n)}">${n > 0 ? '▴' : '▾'}${Math.abs(n)}</span>`;
  function standings() {
    const predicted = week >= S.next,
      dp = predicted ? 1 : 0;
    $('leagueHead').innerHTML =
      `<tr><th>#</th><th>Club</th><th title="Movement from current position">+/-</th><th>P</th><th class="wide">W</th><th class="wide">D</th><th class="wide">L</th><th>GD</th><th title="${predicted ? 'Expected points' : 'Points'}">${predicted ? 'xPts' : 'Pts'}</th><th title="Chance of finishing first at the end of the season">Title</th></tr>`;
    $('plTableBody').innerHTML = S.frames[week]
      .map((t) => {
        const selected = t.k === clubKey,
          v = sim?.byKey[t.k].title;
        return `<tr data-k="${t.k}" class="${selected ? 'selected ' : ''}${t.r === 1 ? 'champ' : t.r >= 18 ? 'danger' : t.r <= 4 ? 'top4' : ''}">
      <td>${t.r}</td><td><button class="name" aria-pressed="${selected}">${club(t.k)}</button></td>
      <td>${change(row(0, t.k).r - t.r)}</td><td>${t.p}</td>${[t.w, t.d, t.l].map((v) => '<td class="wide">' + v.toFixed(dp) + '</td>').join('')}
      <td>${signed(t.gd, dp)}</td><td class="pts">${t.pts.toFixed(dp)}</td><td class="chance ${v >= 0.1 ? 'hi' : ''}">${percent(v)}</td></tr>`;
      })
      .join('');
    $('tableFoot').innerHTML =
      (predicted
        ? 'xPts adds 3 × win chance and 1 × draw chance per remaining game. W, D, L and GD are averages. Teams are ranked before rounding. '
        : week && week < S.last
          ? 'Past tables use on-pitch results. '
          : 'Confirmed full-time results. ') +
      'Arrows compare with now. Title chances are for the season finish. <a href="#sim">See all odds ' +
      icon('right') +
      '</a>';
  }
  function focus() {
    const t = row(38),
      m = sim?.byKey[clubKey];
    const chosen = clubKey === 'NEW' ? '#abb9cb' : kit(clubKey);
    const header = $('clubHeader');
    header.style.setProperty('--team', chosen);
    header.innerHTML = `<div class="clubArt" aria-hidden="true"><div class="pitchLines"></div>${shirt(clubKey, true)}</div>
  <div class="kicker">Club focus</div>
  <div class="clubPick"><span>${esc(names[clubKey])}</span>${icon('down')}<select id="clubSelect" aria-label="Follow a club">${options(S.keys, clubKey)}</select></div>
  <div class="stats"><div><small>Now</small><strong>${ordinal(row(0).r)}</strong></div><div><small>Finish</small><strong class="lime">${ordinal(t.r)}</strong></div><div><small>Points</small><strong>${t.pts.toFixed(S.future.length ? 1 : 0)}</strong></div><div><small>Title</small><strong>${percent(m?.title)}</strong></div></div>`;
    $('clubSelect').onchange = (e) => selectClub(e.target.value);
    trend();
  }
  function trend() {
    const key = clubKey,
      all = $('allClubs').checked;
    const x = (w) => 28 + ((w - 1) * 424) / 37,
      y = (r) => 12 + ((r - 1) * 130) / 19;
    const poly = (points) => points.map(([w, r]) => x(w).toFixed(2) + ',' + y(r).toFixed(2)).join(' ');
    const weeks = Array.from({ length: 38 }, (_, i) => i + 1);
    const curve = (k) => weeks.map((w) => [w, row(w, k).r]);
    const path = curve(key);
    const start = clamp(S.next - 1, 1, 38),
      current = week || Math.max(1, S.last),
      rank = row(week).r;
    const shade = sim?.byKey[key].range;
    const team = row(week),
      dp = week >= S.next ? 1 : 0;
    $('clubNumbers').innerHTML = Object.entries({
      Played: team.p,
      Wins: team.w,
      Draws: team.d,
      Losses: team.l,
      GF: team.gf,
      GA: team.ga,
    })
      .map(([label, value]) => `<span>${label}<b>${value.toFixed(label === 'Played' ? 0 : dp)}</b></span>`)
      .join('');
    const limits = weeks.filter((w) => shade?.[w]);
    const colour = '#b9fa69';
    const others = all
      ? S.keys
          .filter((k) => k !== key)
          .map(
            (k) =>
              `<polyline fill="none" stroke="${kit(k)}" stroke-width="1.3" opacity=".36" points="${poly(curve(k))}"><title>${esc(names[k])}</title></polyline>`
          )
          .join('')
      : '';
    const band = limits.length
      ? `<polygon fill="#88ceff" opacity=".13" points="${poly([
          ...limits.map((w) => [w, shade[w][0]]),
          ...limits
            .slice()
            .reverse()
            .map((w) => [w, shade[w][1]]),
        ])}"/>`
      : '';
    $('trendFrame').innerHTML =
      `<svg viewBox="0 0 470 174" role="img" aria-label="${esc(names[key])}, position ${rank} ${week ? 'at week ' + week : 'now'}. Select a week with the table slider.">
    ${[1, 5, 10, 15, 20].map((r) => `<line x1="28" x2="452" y1="${y(r)}" y2="${y(r)}" class="rule"/><text x="1" y="${y(r) + 4}">${r}</text>`).join('')}
    ${[1, 5, 10, 15, 20, 25, 30, 35, 38].map((w) => `<text x="${x(w)}" y="166" text-anchor="middle">${w}</text>`).join('')}
    ${band}${others}
    <line x1="${x(start)}" x2="${x(start)}" y1="6" y2="149" stroke="#93a6ba" stroke-dasharray="2 4"/>
    <g stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="3">
    <polyline points="${poly(path.slice(0, start))}" stroke="${colour}"/>
    <polyline points="${poly(path.slice(start - 1))}" stroke="#81ceff" stroke-dasharray="5 5"/></g>
    <circle cx="${x(start)}" cy="${y(row(start).r)}" r="4" fill="${colour}"/>
    <circle cx="${x(current)}" cy="${y(rank)}" r="5.5" stroke="#111924" stroke-width="2" fill="${week >= S.next ? '#81ceff' : colour}"/>
    ${path.map(([w, r]) => `<rect x="${x(w) - 5.7}" y="0" width="11.5" height="174" fill="transparent" data-w="${w}"><title>Week ${w} · ${ordinal(r)} · ${row(w).pts.toFixed(w >= S.next ? 1 : 0)} pts</title></rect>`).join('')}
  </svg>`;
    $('trendLegend').innerHTML =
      `<span>${week ? 'GW ' + week : 'Now'} · <strong>${ordinal(rank)}</strong> · ${row(week).pts.toFixed(week >= S.next ? 1 : 0)} pts ${icon('down')}</span>${limits.length ? '<span><b></b> Middle 80% of simulations</span>' : ''}`;
  }
  function games() {
    const w = +$('gameWeek').value;
    const fixtures = S.fs.filter((g) => g.week === w);
    const open = $('plFixtureList').querySelector('details[open]')?.dataset.fixture;
    $('gameNotes').textContent = fixtures.some((g) => !done(g))
      ? 'Most likely score and result chances. Tap a match for details.'
      : 'All times UK · Full-time results';
    $('plFixtureList').innerHTML =
      fixtures
        .map((g) => {
          const p = S.predictions[id(g)],
            outcome = p ? [short(g.h) + ' win', 'Draw', short(g.a) + ' win'][p.pick] : null;
          const line = p
            ? `<div class="fixtureMore"><div class="between"><span>Likeliest outcome</span><strong>${esc(outcome)} · ${percent(p.probs[p.pick])}</strong></div>
        <div class="between"><span>Goals forecast</span><strong>${p.mu.toFixed(2)} – ${p.nu.toFixed(2)}</strong></div>
        <div class="scorePills">${p.likely
          .slice(0, 3)
          .map((s) => `<div>${s.x}–${s.y} <small>${percent(s.p)}</small></div>`)
          .join('')}</div>
        <p>One score can be the most likely even when several other scores together favour a different result.</p></div>`
            : '';
          return `<details data-fixture="${id(g)}" ${open === id(g) ? 'open' : ''}><summary>
      <div class="meta">${done(g) ? 'FT · ' : ''}${esc(gameTime(g))}${p ? ' · Score chance ' + percent(p.likely[0].p) : ''} ${icon('down')}</div>
      <div class="pair"><span>${esc(short(g.h))} ${shirt(g.h)}</span><b class="${p ? 'guess' : ''}">${(p || g).x} – ${(p || g).y}</b><span>${shirt(g.a)} ${esc(short(g.a))}</span></div>
      ${p ? probabilities(p, g.h, g.a) : ''}</summary>${line}
      <button class="toMatch" data-match="${id(g)}">Match centre &amp; head-to-head ${icon('right')}</button></details>`;
        })
        .join('') || '<p class="note">No fixtures scheduled in this week.</p>';
  }
  function selectClub(k) {
    if (!S.keys.includes(k)) return;
    clubKey = k;
    Feed.write('mdl-favourite', k);
    $('plMcClub').value = k;
    standings();
    focus();
    simulationView();
  }
  function simulate() {
    const run = ++simToken,
      n = +$('plMcCount').value,
      task = Lab.simulation(S, n);
    sim = null;
    $('plMcExport').disabled = true;
    $('plMcRun').disabled = true;
    $('plMcProgress').value = 0;
    $('plMcStatus').textContent = 'Running ' + count(n) + ' seasons…';
    $('distribution').innerHTML = '';
    $('plMcTable').innerHTML = '';
    const tick = () => {
      if (run !== simToken) return;
      const fraction = task.step(200);
      $('plMcProgress').value = fraction * 100;
      if (fraction < 1) {
        setTimeout(tick, 0);
        return;
      }
      sim = task.finish();
      $('plMcStatus').textContent = count(n) + ' seasons · ' + S.future.length + ' games left · Fixed seed';
      $('plMcRun').disabled = false;
      $('plMcExport').disabled = false;
      standings();
      focus();
      simulationView();
    };
    setTimeout(tick, 0);
  }
  const topN = (r, n) => sum(r.probs.slice(0, n));
  const eu = (r) => topN(r, +$('plMcEurope').value);
  function simulationView() {
    if (!sim) return;
    const sort = $('plMcSort').value;
    const score = (r) => (sort === 'avg' ? -r.avgRank : sort === 'eu' ? eu(r) : r[sort]);
    const rows = sim.rows.slice().sort((a, b) => score(b) - score(a) || a.avgRank - b.avgRank);
    $('plMcEuropeHeading').textContent = 'Top ' + $('plMcEurope').value;
    $('plMcTable').innerHTML = rows
      .map(
        (
          r
        ) => `<tr data-k="${r.k}" class="${r.k === clubKey ? 'selected' : ''}"><td><button class="name" aria-pressed="${r.k === clubKey}">${club(r.k)}</button></td>
    ${[r.title, topN(r, 4), eu(r), r.drop].map((v, i) => `<td class="oddsValue ${i === 3 ? 'risk' : ''}" style="--prob:${v}"><span>${percent(v)}</span></td>`).join('')}<td>${r.avgRank.toFixed(1)}</td></tr>`
      )
      .join('');
    const t = sim.byKey[clubKey],
      peak = Math.max(...t.bins);
    $('distribution').innerHTML =
      `<div class="stats"><div><small>Mean finish</small><strong>${t.avgRank.toFixed(1)}</strong></div><div><small>Mean points</small><strong>${t.avgPts.toFixed(1)}</strong></div><div><small>80% range</small><strong>${t.ptsLo}–${t.ptsHi} pts</strong></div></div>
    <h3>Final position · ${esc(short(t.k))}</h3>${t.bins.map((v, i) => `<div class="bin ${i === 0 ? 'first' : i >= 17 ? 'bottom' : ''}"><span>${ordinal(i + 1)}</span><i><b style="width:${(v / peak) * 100}%"></b></i><strong>${percent(v / t.n)}</strong><small>${count(v)}</small></div>`).join('')}
    <p class="note">The middle 80% of finishes ran from ${ordinal(t.lo)} to ${ordinal(t.hi)}. Each bar counts finishes in that place. A zero means no occurrences in this sample. The average finish can differ from a ranking by expected points.</p>`;
  }

  function evidence() {
    const m = MDL_TEST.total;
    const items = [
      ['Final points error', 'points', 'pts'],
      ['Position error', 'rank', 'places'],
      ['Correct result', 'result', '%'],
      ['Exact score', 'score', '%'],
    ];
    const fmt = (x, u) => (u === '%' ? percent(x) : x.toFixed(2) + ' ' + u);
    $('evidence').innerHTML = `<div class="card">
    <div class="boxTitle"><h2>Version 5 vs 6</h2><span class="tag">2022/23 – 2025/26</span></div>
    <div class="evidenceGrid">${items.map(([name, k, u]) => `<div><small>${name}</small><strong>${fmt(m[k], u)}</strong><span>v5 · ${fmt(m['old_' + k], u)}</span></div>`).join('')}</div>
    <p class="note">Balanced defaults · ${count(m.games)} matches and ${m.clubs} club forecasts across four seasons kept out of tuning. Errors are average absolute differences. Lower is better. Correct result uses each model’s highest-probability outcome.</p>
    <details class="audit"><summary>See each season and the test method ${icon('down')}</summary>
    <table><thead><tr><th>Season</th><th>Points error · v5 → v6</th><th>Places · v5 → v6</th></tr></thead><tbody>${MDL_TEST.byYear.map((r) => `<tr><td>${Feed.seasonPath(r.year)}</td><td>${r.old_points.toFixed(2)} → ${r.points.toFixed(2)}</td><td>${r.old_rank.toFixed(2)} → ${r.rank.toFixed(2)}</td></tr>`).join('')}</tbody></table>
    <p>We trained on results available before each match date. We forecast the final table at seven points per season, after the full day crossing 50, 100 and each further 50 matches through 350. Historical tables exclude administrative deductions for both versions.</p>
    <p>Using expected points with the old scoring rates alone gives ${m.oldMean_points.toFixed(2)} points and ${m.oldMean_rank.toFixed(2)} places of error. Extrapolating points per game gives ${m.ppg_points.toFixed(2)} and ${m.ppg_rank.toFixed(2)}. The three-way Brier score, which penalises inaccurate probabilities, fell from ${m.old_brier.toFixed(3)} to ${m.brier.toFixed(3)}.</p>
    <p>Exact score compares v5’s seeded score with v6’s likeliest score. For the outcome test we inferred v5’s chances from its scoring rates. These checks can’t guarantee future performance.</p></details>
    </div>`;
  }
  function showReplay() {
    replay ??= Lab.replay(S);
    const r = replay;
    const filtered = r.filter((t) => t.f.week === +$('replayWeek').value);
    const tally = (key) => r.filter((t) => t[key]).length;
    const title = $('plModel').selectedOptions[0].textContent;
    $('replayInfo').innerHTML = r.length
      ? `<p class="note">${esc(title)} · This season’s replay uses only matches from earlier dates. It reconstructs predictions, so a later data correction can affect it.</p>
  <div class="stats"><div><small>Matches</small><strong>${r.length}</strong></div><div><small>Right outcome</small><strong>${tally('hit')} · ${percent(tally('hit') / r.length)}</strong></div><div><small>Exact score</small><strong>${tally('exact')} · ${percent(tally('exact') / r.length)}</strong></div></div>`
      : '<p class="note">Replay starts after the first results.</p>';
    $('replayGames').innerHTML = filtered
      .map(
        ({ f, pred: p, hit, exact }) => `<div class="replay">
    <div class="pair"><span>${esc(short(f.h))} ${shirt(f.h)}</span><b>${f.x} – ${f.y}</b><span>${shirt(f.a)} ${esc(short(f.a))}</span></div>
    <div class="between"><span class="${hit ? 'up' : 'down'}">${hit ? '✓' : '×'} Pick · ${esc([short(f.h), 'Draw', short(f.a)][p.pick])} ${percent(p.probs[p.pick])}</span>
    <span class="${exact ? 'up' : ''}">Likeliest score · ${p.x}–${p.y} ${exact ? '✓' : ''}</span></div></div>`
      )
      .join('');
  }
  let book = {},
    writable = true;
  function saveUpcoming() {
    const key = 'mdl-forecast-v6-' + S.year + '-' + S.mode;
    const prev = Feed.read(key, {});
    // Opening the page months later must never lock in last season's snapshot.
    const age = Date.now() - Date.parse(snapshot.checked);
    book = age >= 0 && age <= 86400000 ? RecordBook.capture(S, prev) : prev;
    writable = Feed.write(key, book);
  }
  function journal() {
    const entries = RecordBook.review(S, book),
      closed = entries.filter((r) => r.correct !== null);
    const right = closed.filter((r) => r.correct).length;
    const model = $('plModel').selectedOptions[0].textContent;
    $('forwardCheck').innerHTML =
      `<div class="boxTitle"><h2>Pre-match record</h2><span class="tag">${entries.length} saved</span></div>
  <p class="note">${writable ? 'This browser saves the first ' + esc(model.toLowerCase()) + ' forecast within seven days of kick-off using data checked in the past 24 hours. Saved picks stay fixed.' : 'Browser storage is unavailable. Current picks will be lost on reload.'}
  ${closed.length ? `<strong>${right} of ${closed.length} results correct · ${closed.filter((r) => r.exact).length} exact scores.</strong>` : 'Return after full time to check these picks.'}</p>
  ${
    entries.length
      ? `<details class="audit"><summary>See saved forecasts ${icon('down')}</summary>
    <table><thead><tr><th>Fixture</th><th>Saved</th><th>Pick</th><th>Score</th><th>FT</th></tr></thead><tbody>${entries.map((r) => `<tr><td>${esc(r.f.h)} v ${esc(r.f.a)}</td><td>${date(r.saved)}</td><td class="${r.correct === null ? '' : r.correct ? 'up' : 'down'}">${esc([r.f.h, 'Draw', r.f.a][r.pick])} ${percent(r.probs[r.pick], 0)}</td><td>${esc(r.x)}–${esc(r.y)}</td><td>${r.correct == null ? '–' : r.f.x + '–' + r.f.y}</td></tr>`).join('')}</tbody></table></details>`
      : ''
  }`;
  }

  function review() {
    evidence();
    journal();
    const old = +$('replayWeek').value,
      played = [...new Set(S.past.map((f) => f.week))].sort((a, b) => b - a);
    $('replayWeek').innerHTML = played.map((w) => `<option value="${w}">GW ${w}</option>`).join('');
    if (played.includes(old)) $('replayWeek').value = old;
    $('replayWeek').disabled = !played.length;
    $('modelNotes').innerHTML = `<h2>How the forecast works</h2>
    <h3>Who did they play?</h3><p>A goal against a strong defence carries more weight. We estimate attack and defence together and learn separate home and away scoring levels. A promoted club starts with a cautious rating until results accumulate.</p>
    <h3>How much does recent form count?</h3><p>The model uses this season plus two earlier seasons. In the selected model, a game roughly ${S.model.cfg.half} rounds ago carries half the weight of the latest game within a season. When both teams have shot data, we use 70% goals and 30% from shots and shots on target. This proxy doesn’t measure individual chance quality.</p>
    <h3>Why are there decimal points?</h3><p>Every possible score up to 18–18 contributes to the result probabilities. With a 50% chance to win and 25% to draw, a club earns 3 × 0.50 + 0.25 = 1.75 expected points. Only full-time results replace these forecasts.</p>
    <h3>What could change?</h3><p>Simulations sample scores with fixed team strengths until actual results arrive. Injuries, team selection, transfers, future penalties and other shocks aren’t modelled. Tight races have extra uncertainty. Final ties after goal difference and goals scored are split at random in simulations.</p>
    <a href="#sim">Compare possible finishes ${icon('right')}</a>`;
    showReplay();
  }
  function route() {
    page = getPage();
    if (page !== 'match') Match.close();
    document.querySelectorAll('[data-page]').forEach((el) => (el.hidden = el.dataset.page !== page));
    document.querySelectorAll('nav a').forEach((a) => {
      if (a.hash === '#' + page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    $('pageTitle').textContent = {
      league: 'Premier League',
      sim: 'Season simulator',
      match: 'Match centre',
      accuracy: 'Forecast accuracy',
    }[page];
    $('eyebrow').textContent =
      page === 'match'
        ? 'Football · UK times'
        : (page === 'accuracy' ? 'Model review' : page === 'sim' ? 'Monte Carlo' : 'England') +
          '   /   ' +
          Feed.seasonPath(S.year).replace('-', '/');
    $('modelButtons').hidden = page === 'match';
    $('plExport').hidden = page !== 'league';
    if (page === 'match') {
      Match.open(S, target);
      target = null;
    }
    if (page === 'accuracy') review();
    window.scrollTo(0, 0);
  }
  function build() {
    const prev = S;
    S = Lab.season(snapshot, mode());
    replay = null;
    sim = null;
    saveUpcoming();
    const pref = clubKey || Feed.read('mdl-favourite', 'MCI');
    clubKey = S.keys.includes(pref) ? pref : S.now[0].k;
    $('plMcClub').innerHTML = options(S.keys, clubKey);
    $('seasonCounts').textContent = S.past.length + ' played · ' + S.future.length + ' left';
    if (prev && prev.year !== S.year) week = 38;
    if (!prev || prev.year !== S.year || +$('gameWeek').value === Math.min(38, prev.next))
      $('gameWeek').value = Math.min(38, S.next);
    focus();
    setWeek(week, false);
    games();
    simulate();
    if (page === 'accuracy') review();
    if (page === 'match') Match.update(S);
  }
  function exportTable() {
    const rows = [
      [
        'Week',
        'Type',
        'Rank',
        'Club',
        'Played',
        'Won',
        'Drawn',
        'Lost',
        'Goals for',
        'Goals against',
        'GD',
        'Points',
        'Model',
        'Checked UTC',
      ],
    ];
    S.frames.forEach((table, w) =>
      table.forEach((t) => {
        rows.push([
          w || 'Now',
          w >= S.next ? 'Expected' : 'Results',
          t.r,
          names[t.k],
          t.p,
          ...[t.w, t.d, t.l, t.gf, t.ga, t.gd, t.pts].map((v) => +v.toFixed(4)),
          S.mode,
          snapshot.checked,
        ]);
      })
    );
    rows.push(
      [],
      [
        'Week',
        'Date',
        'Home',
        'Away',
        'Type',
        'Home goals',
        'Away goals',
        'Home win',
        'Draw',
        'Away win',
        'Mean home goals',
        'Mean away goals',
      ]
    );
    S.fs.forEach((g) => {
      const p = S.predictions[id(g)];
      rows.push([
        g.week,
        g.d,
        names[g.h],
        names[g.a],
        p ? 'Most likely score' : 'Actual',
        (p || g).x,
        (p || g).y,
        ...(p ? [...p.probs, p.mu, p.nu].map((n) => +n.toFixed(6)) : []),
      ]);
    });
    rows.push(
      [],
      [
        'First forecast UTC',
        'Home',
        'Away',
        'Score pick',
        'Result pick',
        'P home',
        'P draw',
        'P away',
        'Final score',
      ]
    );
    for (const r of RecordBook.review(S, book))
      rows.push([
        r.saved,
        names[r.f.h],
        names[r.f.a],
        r.x + '–' + r.y,
        [names[r.f.h], 'Draw', names[r.f.a]][r.pick],
        ...r.probs,
        done(r.f) ? r.f.x + '–' + r.f.y : '',
      ]);
    csv('Matchday-Lab-' + Feed.seasonPath(S.year) + '.csv', rows);
  }
  $('plExport').onclick = exportTable;
  $('plMcExport').onclick = () => {
    if (!sim) return;
    csv('Matchday-Lab-simulations.csv', [
      [
        'Club',
        'Simulations',
        'Model',
        'Mean rank',
        'Mean points',
        'Title',
        'Top 4',
        'Top ' + $('plMcEurope').value,
        'Relegation',
        'P10 points',
        'P90 points',
        ...Array.from({ length: 20 }, (_, i) => ordinal(i + 1)),
      ],
      ...sim.rows.map((r) => [
        names[r.k],
        r.n,
        S.mode,
        r.avgRank,
        r.avgPts,
        r.title,
        topN(r, 4),
        eu(r),
        r.drop,
        r.ptsLo,
        r.ptsHi,
        ...r.probs,
      ]),
    ]);
  };
  $('sourceBtn').onclick = () => {
    $('sourceInfo').hidden = !$('sourceInfo').hidden;
    $('sourceBtn').setAttribute('aria-expanded', String(!$('sourceInfo').hidden));
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.sync') && !$('sourceInfo').hidden) $('sourceBtn').click();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('sourceInfo').hidden) $('sourceBtn').click();
  });
  $('plReload').onclick = () => refresh(true);
  $('plAuto').checked = Feed.read('mdl-auto', true);
  $('plAuto').onchange = () => {
    Feed.write('mdl-auto', $('plAuto').checked);
    if ($('plAuto').checked) refresh();
  };
  $('plModel').onchange = build;
  $('plWeek').oninput = (e) => setWeek(+e.target.value);
  $('plNow').onclick = () => setWeek(0);
  $('plEnd').onclick = () => setWeek(38);
  $('plPrev').onclick = () => setWeek(+$('plWeek').value - 1);
  $('plNext').onclick = () => setWeek(+$('plWeek').value + 1);
  $('allClubs').onchange = trend;
  $('trendFrame').onclick = (e) => {
    const w = +e.target.dataset.w;
    if (w) setWeek(w);
  };
  for (const name of ['plMcTable', 'plTableBody'])
    $(name).onclick = (e) => {
      const tr = e.target.closest('[data-k]');
      if (tr) selectClub(tr.dataset.k);
    };
  $('plMcClub').onchange = (e) => selectClub(e.target.value);
  $('plMcEurope').onchange = $('plMcSort').onchange = simulationView;
  $('plMcCount').onchange = $('plMcRun').onclick = simulate;
  $('replayWeek').onchange = showReplay;
  $('gameWeek').innerHTML = Array.from(
    { length: 38 },
    (_, i) => `<option value="${i + 1}">GW ${i + 1}</option>`
  ).join('');
  $('gameWeek').onchange = games;
  $('plFixtureList').onclick = (e) => {
    const btn = e.target.closest('button[data-match]');
    if (btn) {
      target = S.fs.find((f) => id(f) === btn.dataset.match);
      location.hash = 'match';
    }
  };
  window.addEventListener('hashchange', route);
  build();
  route();
  dataStatus(snapshot.source === 'Saved results' ? 'Saved' : 'Snapshot');
  // Keep the saved table visible until the interactive views are ready.
  $('interactiveLab').hidden = false;
  $('savedForecast').hidden = true;
  let last = Date.now();
  const check = () => {
    if ($('plAuto').checked && !document.hidden && Date.now() - last >= 900000) {
      last = Date.now();
      refresh();
    }
  };
  if ($('plAuto').checked) refresh();
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', () => {
    if ($('plAuto').checked) refresh(true);
  });
  if (
    !globalThis.MDL_STANDALONE &&
    'serviceWorker' in navigator &&
    ['http:', 'https:'].includes(location.protocol) &&
    window.isSecureContext
  )
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
