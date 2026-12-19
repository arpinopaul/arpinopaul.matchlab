# Matchday Lab v6 · data and validation

## How accurate was the forecast?

The primary checks measure how far the projected end-of-season table was from what happened on the pitch. Each club and checkpoint has equal weight. Lower errors are better.

| Season | v5 points error | v6 points error | v5 places error | v6 places error | Matches played at the seven checkpoints |
| --- | ---: | ---: | ---: | ---: | --- |
| 2022/23 | 7.19 | 6.08 | 2.37 | 2.07 | 50, 104, 153, 200, 250, 303, 353 |
| 2023/24 | 6.30 | 4.63 | 1.87 | 1.47 | 54, 100, 150, 201, 250, 301, 353 |
| 2024/25 | 7.61 | 5.36 | 2.20 | 1.49 | 50, 100, 154, 203, 250, 304, 350 |
| 2025/26 | 6.73 | 5.02 | 2.51 | 2.26 | 50, 100, 150, 200, 250, 300, 354 |
| **Combined** | **6.96** | **5.27** | **2.24** | **1.82** | **560 team forecasts** |

**Where the improvement came from.** Starting with the v5 scoring rates and simply averaging possible outcomes reduced points error to 5.81 and places error to 1.97. V6’s revised team model lowered them to 5.27 and 1.82. Extrapolating each team’s current points per game produced 6.99 points and 1.94 places of error. The new model beat these alternatives overall, with exceptions in individual seasons.

**Single matches remain hard.** Across 1,520 fixtures, the highest-probability outcome was correct 52.7% of the time for v5’s implied probabilities and 53.3% for v6. The multiclass Brier score fell from 0.6082 to 0.5827 and mean negative log probability from 1.0191 to 0.9789. Brier is the sum of squared errors across home, draw and away for each match, averaged across matches. Lower scores mean better probability forecasts.

The literal v5 sampled score was exact in 6.3% of games. The v6 modal score was exact in 12.0%. Inferring the winner from that one score gives 41.5% and 41.8%, respectively. That is a different question from which outcome has the largest combined probability. For example, 1–1 can be more likely than 1–0, while all home wins combined still beat all draws combined.

The supplied 2026/27 data gives 71 correct highest-probability outcomes and 20 exact scores in the first 150 matches using the retrospective Balanced replay. These figures are separate from the four-season comparison. The **Pre-match record** in the app only counts predictions captured before kick-off in that browser.

## Evaluation design

- **Development.** Results from 2017/18 to 2021/22 provided 1,900 fixtures for setting the Balanced model. Earlier seasons supplied history. The final parameter grids in `tests/tune.js` combine absolute points error, rank error and log loss with weights 40%, 30% and 30%, divided by fixed reference scales of 4.55, 1.6 and 0.96.
- **Evaluation.** The four following seasons stayed out of tuning. For each match date the model uses results from earlier dates only. It receives only the two club IDs of an upcoming fixture. A prior season can enter the next season’s history once it is complete. A date’s games are scored together, even if kick-offs differ. Historical shot measures belong to completed, earlier matches only.
- **Checkpoints.** After the full playing date that reaches 50 fixtures, then every further 50 up to 350, forecast the remaining fixtures and rank all 20 clubs. The resulting 4 × 7 × 20 estimates include repeated observations of the same clubs and seasons. They are correlated. These descriptive differences do not establish statistical significance.
- **Baseline.** `tests/v5.js` contains the default rating and score functions from the supplied v5 app. The harness gives both models the same completed games and schedules. It uses v5’s deterministic seeded scores for the old projected table. For a fair outcome comparison it also converts v5’s scoring rates to home, draw and away probabilities. The legacy table used a single sampled season even though its separate odds view ran many trials.
- **Deductions.** Historical target and training tables use on-pitch points, including 2023/24. A historical series of when administrative deductions became known is unavailable. A live adjustment is carried into current and projected points when the standings reconcile on games, wins, draws, defeats and goals. Past weekly tables do not reconstruct historical deduction dates.
- **Reproduction.** Run `node tests/check.js`. The last check recomputes the whole held-out report and compares it to `data/comparison.js`. `node tests/backtest.js --json` exposes each individual checkpoint. A changed model should be checked on fresh data before relying on further improvements.

## Model

1. Start from the current season and two previous Premier League seasons. Give more weight to recent games. The Balanced half-life is 35 rounds, with an extra 12 rounds of decay across each summer. Teams entering the league get a common cautious starting estimate. The model ignores their own earlier top-flight spell during that first season back.
2. Estimate league home and away scoring levels separately, stabilised by reference means of 1.54 and 1.23. Estimate attack and goals-conceded multipliers for each club in 15 alternating updates, adjusting for opponent quality. A regularisation weight of 4 pulls sparse records towards the starting estimate. Promoted teams start with multipliers of `exp(−0.24)` and `exp(0.24)`.
3. When both sides have usable shot fields, blend 70% goals and 30% adjusted shot pressure. The pressure measure is `0.22 × shots on target + 0.03 × total shots`, rescaled to the league scoring level. This is a simple volume measure. It cannot account for shot location, chance quality or keeper position. Missing or unusable shot data falls back to goals.
4. Multiply the relevant venue rate by the attacking club’s strength and the opponent’s conceding multiplier. Clamp each scoring mean to 0.24–4.60. Use two Poisson distributions over 0–18 goals each, normalising the 361 joint scores. The optional low-score dependence term was set to zero after the development checks.
5. Use the highest individual cell for the exact score. Sum cells by outcome for the three match probabilities. Add `3 × P(win) + P(draw)` per club, plus mean goals, to the actual points and goals. Rank before rounding. Forecasts use points, goal difference, goals scored and finally name order. These tie rules approximate exceptional league tie-breaks.
6. In simulations each remaining match draws once from that same joint score distribution. Both clubs receive the same fixture outcome. Rank is recorded each week. Remaining exact ties after points, goal difference and goals scored are randomised in simulations. A fixed seed makes repeated comparisons reproducible. The 10th and 90th percentiles enclose the middle of each simulated distribution. The interval is conditional on the model. Zero observed occurrences do not imply impossibility.

Team strengths remain fixed within one run. New confirmed results trigger a fresh fit. Upcoming line-ups, transfers, injuries, managerial changes, cup winners, off-field sanctions and uncertainty in team strength are outside the simulation. A rank by expected points can differ from the average rank across simulations. The two optional form settings are sensitivity checks. The headline comparison applies to Balanced.

## Data coverage

| Source | Use |
| --- | --- |
| [OpenFootball football.json](https://github.com/openfootball/football.json) | Public-domain (CC0) English league schedules and finished scores for 2014/15–2025/26. Provides the current season’s fixture identities and matchweek numbers, plus an archive fallback. |
| [ESPN standings](https://site.api.espn.com/apis/v2/sports/soccer/eng.1/standings?season=2026) and [scoreboard](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=2026&limit=600) | Public, unofficial endpoints for scores, current dates and kick-offs, standings and derived shot measures where available. Both calendar years are requested for a full season. |
| [Football-Data.co.uk English results](https://www.football-data.co.uk/englandm.php) | Independent verification of dates, pairings and full-time scores for 3,950 matches from 2016/17 through the first 150 results of 2026/27. No source CSV files are bundled. |
| [OpenLigaDB](https://www.openligadb.de/) · [data licence](https://www.openligadb.de/lizenz) | Bundesliga match centre and previous league meetings fetched at runtime. Community coverage varies. |
| [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) and [Barlow Condensed](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) | Locally served typefaces. SIL Open Font Licences are included in `assets/fonts/`. |

`data/football.js` contains 4,560 historical league matches and the 380 scheduled fixtures of 2026/27. Records store date, original matchweek, home ID, away ID, optional home and away goals, then optional home and away pressure measures. The snapshot on 19 December 2026 at 10:55 GMT contains 150 confirmed matches, all matched to the standings, and 230 fixtures awaiting results. The model uses those scores even if an archive lists fewer completed games.

`data/meetings.js` adds 680 matches for head-to-head history only. It includes earlier Premier League matches from 2011/12 and available Championship records through 2025/26 for the current teams. Championship seasons 2016/17 and 2017/18 are missing from this supplement. Results show up to ten earlier league meetings. They exclude the selected game, cups and friendlies. No head-to-head data enters the forecast twice.

## Live behaviour

The app checks for 380 unique home–away pairings and 20 known clubs. It replaces records by pairing, filters by season, ignores unfinished scores and verifies the team totals when standings are available. If the standings service fails, a complete 380-fixture results feed can provide a labelled scores-only table. If the check fails, the last usable table stays visible. Rearranged games can move to a closer matchweek by date, so weekly groupings can differ from official labels. Unconfirmed earlier fixtures stay in the projection.

After 1 July, the app attempts the next season when the necessary schedules, club mappings, history and standings are available. A changed provider format or an unfamiliar team alias can delay handover. Live third-party data depends on availability, permission to fetch from the browser and each provider’s terms. This independent family project has no affiliation with the leagues or data providers. No raw feed dumps, API credentials or family picks are included.
