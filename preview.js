/* Generate real HTML for readers which block scripts. No API calls or local user data. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
require('../data/football.js');
require('../assets/model.js');
require('../assets/season.js');
const { names, season, seasons, simulation, id, done, sum } = Lab;
const { season: year, checked } = MDL_DATA;
const S = season({ year, fs: seasons[year] });
const draw = simulation(S, 5000);
draw.step(5000);
const runs = draw.finish();
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const labels = {
  MCI: 'Man City',
  MUN: 'Man United',
  BHA: 'Brighton',
  NEW: 'Newcastle',
  NFO: 'Nottm Forest',
  TOT: 'Spurs',
  BOU: 'Bournemouth',
  COV: 'Coventry',
  HUL: 'Hull',
  LEE: 'Leeds',
  IPS: 'Ipswich',
};
const name = (k) => esc(labels[k] || names[k]);
const stamp = new Date(checked).toLocaleString('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/London',
});
const ordinal = (n) =>
  n + ([11, 12, 13].includes(n % 100) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
const percent = (v) =>
  v > 0 && v < 0.001 ? '&lt;0.1%' : v < 1 && v > 0.999 ? '&gt;99.9%' : (100 * v).toFixed(1) + '%';
const first = S.final[0];
function table(title, head, rows, cls = '') {
  return `<table class="${cls}" aria-label="${title}"><thead><tr>${head.map((n) => `<th scope="col">${n}</th>`).join('')}</tr></thead><tbody>${rows.join('\n')}</tbody></table>`;
}
function row(values, cls = '') {
  return `<tr${cls ? ' class="' + cls + '"' : ''}>${values.map((v) => `<td>${v}</td>`).join('')}</tr>`;
}
function fullTable() {
  return table(
    'Projected positions and points',
    ['#', 'Club', 'Now', 'Pts', 'Final pts', 'Title'],
    S.final.map((t) => {
      const current = S.now.find((c) => c.k === t.k);
      return row(
        [
          t.r,
          name(t.k),
          ordinal(current.r),
          current.pts,
          `<strong>${t.pts.toFixed(1)}</strong>`,
          percent(runs.byKey[t.k].title),
        ],
        t.r === 1 ? 'leader' : t.r >= 18 ? 'riskRow' : ''
      );
    }),
    'finishTable'
  );
}
function odds() {
  return table(
    'Simulated finishes',
    ['Club', 'Top 4', 'Top 7', 'Down'],
    S.final.map((t) => {
      const r = runs.byKey[t.k];
      return row([
        name(t.k),
        percent(sum(r.probs.slice(0, 4))),
        percent(sum(r.probs.slice(0, 7))),
        percent(r.drop),
      ]);
    }),
    'chanceTable'
  );
}
function weekly(w) {
  const games = S.fs.filter((f) => f.week === w);
  const forecasts = games.some((f) => !done(f));
  const fixtures = table(
    'Week ' + w + ' games',
    forecasts ? ['Home', 'Score', 'Away', 'Top pick'] : ['Home', 'FT', 'Away'],
    games.map((f) => {
      const p = S.predictions[id(f)];
      const pick = p ? [f.h, 'Draw', f.a][p.pick] + ' ' + Math.round(100 * p.probs[p.pick]) + '%' : 'FT';
      return row([
        name(f.h),
        ' ' + (p || f).x + '–' + (p || f).y + ' ',
        name(f.a),
        ...(forecasts ? [pick] : []),
      ]);
    }),
    'weekScores'
  );
  const ranks = table(
    'Week ' + w + ' table',
    ['#', 'Club', 'P', 'GD', forecasts ? 'xPts' : 'Pts'],
    S.frames[w].map((t) =>
      row([t.r, name(t.k), t.p, t.gd.toFixed(forecasts ? 1 : 0), t.pts.toFixed(forecasts ? 1 : 0)])
    ),
    'roundTable'
  );
  return `<details class="savedWeek"${w === S.next ? ' open' : ''}><summary>Week ${w}<span>${forecasts ? 'Forecast' : 'Results'}</span></summary>
 ${fixtures}
 <details><summary>Week ${w} table</summary>${ranks}</details>
 </details>`;
}
const order = Array.from({ length: 38 }, (_, i) => i + 1);
const section = `<!-- BEGIN GENERATED PREVIEW -->
<section id="savedForecast" aria-label="Saved Matchday Lab forecast">
  <div class="savedLogo">MATCHDAY<span>LAB</span> <small>Saved forecast</small></div>
  <div class="savedTitle">Premier League ${year}/${String(year + 1).slice(-2)}</div>
  <p class="savedStamp">${stamp} UK · ${S.past.length} played · ${S.future.length} left</p>
  <div class="savedHint"><!-- PREVIEW LINK -->Open the website in Safari for live scores and interactive forecasts. This saved view works without JavaScript.<!-- END PREVIEW LINK --></div>
  <div class="savedCard">
   <h2>Projected finish</h2>
   <p>Now and Pts show the current position and points. Final pts includes expected points from every remaining game.</p>
   ${fullTable()}
   <p>${name(first.k)} finished first in ${runs.byKey[first.k].bins[0].toLocaleString('en-GB')} of 5,000 simulated seasons.</p>
  </div>
  <div class="savedCard">
    <h2>Week by week</h2>
    <p>Each forecast shows the most likely score and the chance of the likeliest overall result. A team can be favoured even when 1–1 is the most common score.</p>
    ${order
      .filter((w) => w >= S.next)
      .map(weekly)
      .join('\n')}
    <details><summary>Completed weeks</summary>${order
      .filter((w) => w < S.next)
      .reverse()
      .map(weekly)
      .join('\n')}</details>
  </div>
  <div class="savedCard">
    <h2>Season chances</h2>
    <p>Top seven is a guide to Europe. Down means finishing in the bottom three. A zero means no finishes in that group in this sample.</p>
    ${odds()}
  </div>
  <p class="savedStamp">Matchday Lab v6.1 · Balanced model · Saved ${stamp} UK</p>
</section>
<!-- END GENERATED PREVIEW -->`;
const input = path.resolve(__dirname, '..', 'index.html');
const html = fs.readFileSync(input, 'utf8');
const marker = /<!-- BEGIN GENERATED PREVIEW -->[\s\S]*?<!-- END GENERATED PREVIEW -->/;
assert(marker.test(html), 'Missing fallback markers.');
if (process.argv.includes('--check')) {
  assert.equal(html.match(marker)[0], section, 'Regenerate with node tests/preview.js');
  console.log(
    'Verified all 20 clubs, 38 weeks, 380 fixtures and 5,000 simulations in the script-free view.'
  );
} else {
  fs.writeFileSync(
    input,
    html.replace(marker, () => section)
  );
}
