// Optional parameter checks on development seasons. No evaluation-season inputs.
'use strict';
const { run } = require('./backtest.js');
const years = [2017, 2018, 2019, 2020, 2021];
const evaluate = (cfg) => {
  const r = run(years, cfg, true).total;
  const score = (0.4 * r.points) / 4.55 + (0.3 * r.rank) / 1.6 + (0.3 * r.logLoss) / 0.96;
  return { ...cfg, points: r.points, rank: r.rank, logLoss: r.logLoss, score };
};
const best = (rows) => console.table(rows.sort((a, b) => a.score - b.score).slice(0, 5));
const first = [],
  second = [];
for (const half of [10, 16, 24, 35])
  for (const pen of [4, 8, 13])
    for (const shot of [0, 0.3, 0.55, 0.8])
      first.push(evaluate({ half, pen, shot, gap: 12, prom: 0.16, rho: 0 }));
best(first);
for (const half of [24, 35])
  for (const prom of [0.1, 0.16, 0.24])
    for (const rho of [-0.06, 0, 0.04])
      second.push(evaluate({ half, prom, rho, gap: 12, pen: 4, shot: 0.3 }));
best(second);
