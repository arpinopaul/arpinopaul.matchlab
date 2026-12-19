/* Invariants and simulated feed changes. Run with node tests/check.js. */
'use strict';
const assert = require('node:assert/strict');
for (const script of [
  'data/football',
  'data/comparison',
  'assets/model',
  'assets/season',
  'assets/record',
  'assets/feed',
])
  require('../' + script + '.js');
const { names, done, sum, id, season, simulation, validate, replay, table } = Lab;
const snapshot = Feed.start(),
  S = season(snapshot);
const t0 = Date.parse(snapshot.checked);
function close(a, b, eps = 1e-8) {
  assert(Math.abs(a - b) < eps, a + ' differs from ' + b);
}
function event(f, x, y, status = 'post') {
  return {
    date: f.d,
    season: { year: S.year },
    status: { type: { completed: status === 'post', state: status } },
    competitions: [
      {
        competitors: [
          { team: { displayName: names[f.h] }, homeAway: 'home', score: String(x) },
          { team: { displayName: names[f.a] }, homeAway: 'away', score: String(y) },
        ],
      },
    ],
  };
}
function fakeTable(tab, y) {
  return {
    standings: {
      season: y,
      entries: Object.values(tab).map((t) => ({
        team: { displayName: names[t.k], abbreviation: t.k },
        stats: Object.entries({
          gamesPlayed: t.p,
          wins: t.w,
          ties: t.d,
          losses: t.l,
          pointsFor: t.gf,
          pointsAgainst: t.ga,
          points: t.pts,
        }).map(([name, value]) => ({ name, value })),
      })),
    },
  };
}
async function main() {
  for (const [year, games] of Object.entries(Lab.seasons)) {
    validate(games);
    if (+year < S.year) assert(games.every(done));
  }
  assert.equal(S.past.length, 150);
  assert.equal(S.future.length, 230);
  assert.equal(S.frames.length, 39);
  assert.equal(S.next, 16);
  assert.throws(() => validate(snapshot.fs.slice(1)));
  assert.throws(() => validate([...snapshot.fs.slice(1), snapshot.fs[1]]));
  assert.throws(() => validate([{ ...snapshot.fs[0], x: -1 }, ...snapshot.fs.slice(1)]));
  assert.deepEqual(S.now, S.frames[15]);
  const before = season({
    ...snapshot,
    fs: S.fs.map((f) => ({ ...f, x: undefined, y: undefined, s: undefined, t: undefined })),
  });
  assert.equal(before.next, 1);
  assert(before.now.every((t) => t.p === 0));
  for (const [w, frame] of S.frames.entries()) {
    assert.equal(frame.length, 20);
    assert.equal(new Set(frame.map((t) => t.r)).size, 20);
    assert.equal(sum(frame.map((t) => t.p)), w === 0 ? 300 : 2 * S.fs.filter((f) => f.week <= w).length);
    close(sum(frame.map((t) => t.gd)), 0);
    for (const t of frame) {
      close(t.w + t.d + t.l, t.p);
      close(3 * t.w + t.d, t.pts);
    }
  }
  for (const f of S.future) {
    const p = S.predictions[id(f)];
    close(sum(p.probs), 1);
    assert(p.probs.every((v) => v >= 0 && v <= 1));
    assert.equal(p.cdf.at(-1), 1);
    assert(p.cdf.every((x, i) => i === 0 || x >= p.cdf[i - 1]));
    assert.equal(p.probs[p.pick], Math.max(...p.probs));
    assert.deepEqual([p.x, p.y], [p.likely[0].x, p.likely[0].y]);
  }
  const sample = simulation(S, 5000);
  assert.throws(() => sample.finish());
  while (sample.step(120) < 1) {}
  const results = sample.finish();
  close(sum(results.rows.map((r) => r.title)), 1);
  close(sum(results.rows.map((r) => r.drop)), 3);
  for (let place = 0; place < 20; place++) assert.equal(sum(results.rows.map((r) => r.bins[place])), 5000);
  for (const r of results.rows) {
    assert.equal(sum(r.bins), 5000);
    close(r.avgPts, S.final.find((t) => t.k === r.k).pts, 0.55);
    assert(r.range.slice(S.next).every(([a, b]) => a > 0 && b <= 20 && a <= b));
  }
  const repeat = simulation(S, 5000);
  repeat.step(5000);
  assert.deepEqual(repeat.finish(), results);
  const finish = season({ year: 2025, fs: Lab.seasons[2025] });
  assert.equal(finish.future.length, 0);
  assert.deepEqual(finish.now, finish.final);
  const known = simulation(finish, 50);
  known.step();
  const verified = known.finish();
  for (const t of finish.now) assert.equal(verified.byKey[t.k].bins[t.r - 1], 50);

  // A simulated result switches from predicted to actual only on full time.
  const next = S.future[0],
    afterKickoff = Date.parse(next.d) + 7200000;
  const live = event(next, 4, 2, 'in'),
    end = event(next, 4, 2);
  const tab = table(S.keys, S.past);
  const whilePlaying = Feed.merge(snapshot, [{ events: [live] }], tab, [], afterKickoff);
  assert.equal(whilePlaying.fs.filter(done).length, S.past.length);
  assert.throws(() => Feed.merge(snapshot, [{ events: [end] }], tab, [], afterKickoff));
  assert.throws(() => Feed.merge(snapshot, [{ events: [end] }], tab, [], t0));
  assert.throws(() => Feed.merge(snapshot, [{ events: [live] }], null, [], afterKickoff));
  const afterTable = table(S.keys, [...S.past, { ...next, x: 4, y: 2 }]);
  const after = Feed.merge(snapshot, [{ events: [end, end] }], afterTable, [], afterKickoff);
  const updated = season(after);
  assert.equal(updated.past.length, 151);
  assert.equal(updated.future.length, 229);
  assert(!updated.predictions[id(next)]);
  assert(updated.final.every((t) => t.p === 38));
  assert.equal(updated.base[next.h].pts, tab[next.h].pts + 3);
  assert.equal(updated.base[next.a].pts, tab[next.a].pts);
  assert.notDeepEqual(updated.model.strength, S.model.strength);
  assert.deepEqual(Feed.merge(after, [{ events: [end] }], afterTable, [], afterKickoff).fs, after.fs);
  const deducted = structuredClone(afterTable);
  deducted[next.h].pts -= 4;
  const adjusted = season(Feed.merge(after, [{ events: [end] }], deducted, [], afterKickoff));
  close(adjusted.final.find((t) => t.k === next.h).pts, updated.final.find((t) => t.k === next.h).pts - 4);
  const scores = replay(S),
    later = replay(updated);
  assert.deepEqual(scores, later.slice(0, scores.length));
  assert.deepEqual(later.at(-1).pred.probs, S.predictions[id(next)].probs);
  const changed = structuredClone(after);
  changed.fs.find((g) => id(g) === id(next)).x = 0;
  assert.deepEqual(later.at(-1).pred, replay(season(changed)).at(-1).pred);
  const archive = RecordBook.capture(S, {}, t0);
  assert(archive[id(next)]);
  assert(!RecordBook.capture(S, {}, afterKickoff)[id(next)]);
  const preserved = RecordBook.capture(updated, archive, afterKickoff);
  assert.deepEqual(preserved[id(next)], archive[id(next)]);
  assert.equal(RecordBook.review(updated, preserved).filter((r) => r.correct !== null).length, 1);
  const rescheduled = structuredClone(snapshot);
  const late = rescheduled.fs.find((g) => !done(g));
  late.d = S.fs.at(-1).d;
  assert.equal(season(rescheduled).fs.find((g) => id(g) === id(late)).week, 38);
  // Replay the season handover with synthetic API envelopes, without a network.
  const calendar = {
    matches: snapshot.fs.map((f) => ({
      team1: names[f.h],
      team2: names[f.a],
      date: f.d.slice(0, 10),
      round: 'Matchday ' + f.w,
    })),
  };
  const mock = async (url) =>
    url.includes('standings')
      ? fakeTable(tab, S.year)
      : url.includes('en.1.json')
        ? calendar
        : {
            events: snapshot.fs
              .filter((f) => url.includes('dates=' + f.d.slice(0, 4)))
              .map((f) => event(f, f.x, f.y, done(f) ? 'post' : 'pre')),
          };
  const rolled = await Feed.nextSeason({ year: S.year - 1, fs: Lab.seasons[S.year - 1] }, S.year, mock);
  assert.deepEqual(season(rolled).now, S.now);
  calendar.matches.pop();
  await assert.rejects(Feed.nextSeason({ year: S.year - 1, fs: Lab.seasons[S.year - 1] }, S.year, mock));
  assert.equal(Feed.seasonYear(new Date('2027-06-30T23:59:00Z')), 2026);
  assert.equal(Feed.seasonYear(new Date('2027-07-01T00:00:00Z')), 2027);
  const report = require('./backtest.js').run([2022, 2023, 2024, 2025]);
  assert.deepEqual(report, MDL_TEST, 'Packaged evidence no longer matches the estimator');
  console.log(
    'Passed weekly tables, live updates, test cutoffs, saved picks, rollover, 5,000 simulations, final-day checks and reproduced the four-season comparison.'
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
