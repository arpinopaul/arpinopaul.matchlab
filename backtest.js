// Run from any directory with Node.js. No network, build, or packages.
'use strict';
require('../data/football.js');
require('../assets/model.js');
const v5 = require('./v5.js');
const { names, clubs, id, rank, add, table, fit, distribution, projection, seasons } = Lab;
const key = (k) => names[k].toLowerCase().replace('&', 'and').replace(/^afc /, '');
const index = (rows) => Object.fromEntries(rows.map((t) => [t.k, t]));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const round = (x) => Math.round(x * 10000) / 10000;
const side = (x, y) => (x > y ? 0 : x === y ? 1 : 2);
function baseline(tab, played) {
  const teams = Object.values(tab).map((t) => ({ ...t, key: key(t.k) }));
  const fixtures = played.map((g) => ({
    home: key(g.h),
    away: key(g.a),
    hs: g.x,
    as: g.y,
    date: g.d,
    completed: true,
  }));
  const call = v5(teams, fixtures, 'balanced');
  return (g) => {
    const { hs: x, as: y, lambdaH: mu, lambdaA: nu } = call({ home: key(g.h), away: key(g.a) });
    return { ...distribution(mu, nu, 0, false), x, y };
  };
}
function evaluate(year, options = {}, dev = false) {
  const fs = seasons[year],
    keys = clubs(fs),
    prior = [seasons[year - 1], seasons[year - 2]];
  const targets = [50, 100, 150, 200, 250, 300, 350];
  const truth = index(rank(table(keys, fs)));
  let metrics = [],
    errors = [],
    horizons = [];
  for (let i = 0, j; i < fs.length; i = j) {
    j = i + 1;
    while (j < fs.length && fs[i].d.slice(0, 10) === fs[j].d.slice(0, 10)) j++;
    const checkpoint = i >= targets[0];
    const past = fs.slice(0, i),
      tab = table(keys, past);
    const model = fit(keys, past, prior, options);
    const predict = (g) => distribution(...model.rates(g), model.cfg.rho, false);
    const legacy = dev ? null : baseline(tab, past);
    // Only the two opponents are passed in for a future game.
    const base = fs.slice(i, checkpoint ? undefined : j).map((g) => ({ h: g.h, a: g.a }));
    const prices = {},
      old = {};
    for (const m of base) {
      prices[id(m)] = predict(m);
      if (!dev) old[id(m)] = legacy(m);
    }
    for (const g of fs.slice(i, j)) {
      const r = side(g.x, g.y);
      const score = (p) => ({
        logLoss: -Math.log(p.probs[r]),
        brier: p.probs.reduce((s, x, k) => s + (x - (r === k ? 1 : 0)) ** 2, 0),
        result: +(p.pick === r),
        score: +(p.x === g.x && p.y === g.y),
        scoreSign: +(side(p.x, p.y) === r),
      });
      const cur = score(prices[id(g)]);
      const previous = dev ? {} : score(old[id(g)]);
      metrics.push({
        ...cur,
        ...Object.fromEntries(Object.entries(previous).map(([k, v]) => ['old_' + k, v])),
      });
    }
    if (!checkpoint) continue;
    const now = index(projection(tab, base, prices));
    let orig = {},
      oldMean = {},
      ppg = {};
    if (!dev) {
      const oldTab = structuredClone(tab);
      for (const m of base) add(oldTab, { ...m, x: old[id(m)].x, y: old[id(m)].y });
      orig = index(rank(oldTab));
      oldMean = index(projection(tab, base, old));
      const average = structuredClone(tab);
      for (const t of Object.values(average)) {
        const multiple = 38 / (t.p || 1);
        for (const key of ['pts', 'gf', 'ga']) t[key] *= multiple;
      }
      ppg = index(rank(average));
    }
    const errs = keys.map((k) => {
      const err = (t, p) => Math.abs(t[k][p] - truth[k][p]);
      return {
        points: err(now, 'pts'),
        rank: err(now, 'r'),
        ...(!dev
          ? {
              old_points: err(orig, 'pts'),
              old_rank: err(orig, 'r'),
              oldMean_points: err(oldMean, 'pts'),
              oldMean_rank: err(oldMean, 'r'),
              ppg_points: err(ppg, 'pts'),
              ppg_rank: err(ppg, 'r'),
            }
          : {}),
      };
    });
    errors.push(...errs);
    horizons.push({ year, target: targets.shift(), played: i, ...averageRows(errs) });
  }
  return { year, fixtures: metrics.length, forecasts: errors.length, metrics, errors, horizons };
}
function averageRows(rows) {
  return Object.fromEntries(Object.keys(rows[0]).map((k) => [k, round(mean(rows.map((r) => r[k])))]));
}
function run(years, settings = {}, dev = false) {
  const rs = years.map((y) => evaluate(y, settings, dev));
  const summarise = (group) => ({
    games: group.reduce((s, r) => s + r.fixtures, 0),
    clubs: group.reduce((s, r) => s + r.forecasts, 0),
    ...averageRows(group.flatMap((g) => g.metrics)),
    ...averageRows(group.flatMap((g) => g.errors)),
  });
  return {
    total: summarise(rs),
    byYear: rs.map((r) => ({ year: r.year, ...summarise([r]) })),
    checks: rs.flatMap((g) => g.horizons),
  };
}
if (require.main === module) {
  const years = process.argv.includes('--dev') ? [2017, 2018, 2019, 2020, 2021] : [2022, 2023, 2024, 2025];
  if (process.argv.includes('--dev') && process.argv.includes('--write'))
    throw Error('Use --write only for the held-out seasons.');
  const report = run(years);
  if (process.argv.includes('--write'))
    require('node:fs').writeFileSync(
      require('node:path').join(__dirname, '..', 'data', 'comparison.js'),
      '// Regenerate with node tests/backtest.js --write\nglobalThis.MDL_TEST = ' +
        JSON.stringify(report) +
        ';\n'
    );
  else if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else console.table([...report.byYear, { year: 'All', ...report.total }]);
}
module.exports = { run };
