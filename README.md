# Matchday Lab · v6.1

A football forecast you can check together. Pick a club, compare today's table with the projected finish, then play out the remaining games up to 10,000 times. Everything runs in the browser. No build step, paid key or account is needed to run the app.

## On an iPhone

Open your deployed GitHub Pages web address in Safari to run the full app. You can spot the interactive version by its **Now** and **Final** buttons. If you are in a file or chat preview which blocks scripts, the page displays a dated **Saved forecast** with the table, all 38 matchweeks and precomputed odds. This copy cannot request new scores or run new simulations inside that preview. Some preview readers may also disable expanding sections. Use Safari with the web address for those features.

The saved view is generated from the included match data. After updating the bundled dataset or prediction code, run `node tests/preview.js` and then `node tests/preview.js --check` to refresh and validate it. These commands are optional for hosting the supplied files. While the full app is open, the current web forecast continues to update as results arrive.

## Put it on GitHub Pages

1. Extract the ZIP. You should see `index.html`, `sw.js`, `assets/`, `data/` and `icons/` together.
2. Open your existing Matchday Lab repository or create one called `matchday-lab`. A public repository works with GitHub Free.
3. Select **Add file → Upload files**. Upload the **contents** of the extracted folder to the repository root. Keep the subfolders intact and commit the changes to `main`. For an update from v5, replace the existing app files and include the new folders. Updating the HTML file alone will leave the page without its scripts and data.
4. In **Settings → Pages**, choose **Deploy from a branch**, then **main** and **/(root)**. Save. If these settings are already active, committing the files is enough.
5. Open the URL GitHub shows under Pages, typically `https://YOUR-USERNAME.github.io/matchday-lab/`. Confirm that the footer says **v6.1**. If the previous installation is still open, close that tab and reopen the site.

[GitHub’s publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) covers the branch and folder settings. All runtime paths are relative, so the site also works under a project name. Keep tokens and personal data out of the repository.

For an iPhone, open the deployed site in Safari and use **Share → Add to Home Screen**. Allow it to finish loading online before trying it offline.

## Try it together

- **Forecast** opens with the projected finish and the next matchweek’s fixtures. Use **Now**, **Final** or the slider to move through weeks 1–38. Tap a shirt or use the club selector to follow another team. The chart shows actual positions in lime, forecasts in blue and the middle 80% of simulated ranks in shading. Expand its caption to see games played, wins, draws, losses and goals. Tap a fixture for score probabilities and previous meetings.
- **Match centre** shows Premier League or Bundesliga games for a date, with events and statistics when available. Choose **Family demo**, save a prediction each and advance the match. An exact score earns three points. A correct outcome earns one. Late picks are for practice. Existing v5 picks are read by feed and match ID where available.
- **Simulator** runs 1,000, 5,000 or 10,000 possible seasons. Change the Europe threshold or sort by title chance, mean finish or relegation risk. **Top 7** counts league finishes only. Cups and additional European places can change qualification.
- **Accuracy** compares the two default models, shows the real picks stored in this browser, and offers a separate retrospective replay. The saved record freezes each selected model’s first forecast within seven days of kick-off. The app must be open with data checked in the last 24 hours to capture one. The replay uses earlier match dates only.
- **Export CSV** on Forecast contains weekly tables, fixtures and the pre-match record. The simulator has its own export with the full distribution of finishing positions. Probabilities in both files run from 0 to 1.

## What changed

V5 ranked the league from one sampled score per game. Even with a fixed seed, that left the headline table sensitive to one set of simulated upsets. The old Monte Carlo odds were calculated separately.

V6 adds up expected points across the remaining fixtures using opponent strength, home advantage, recent goals, shot information and previous seasons. A club with a 50% chance of winning and 25% chance of drawing adds `3 × 0.50 + 0.25 = 1.75` expected points. The same score probabilities drive the match forecasts and simulations. A 1–1 draw can be the single likeliest score even if all the possible home wins together are more likely.

| Four-season check | v5 | v6 |
| --- | ---: | ---: |
| Mean absolute final-points error | 6.96 | **5.27** |
| Mean absolute finishing-position error | 2.24 | **1.82** |
| Correct home win, draw or away win from highest probability | 52.7% | **53.3%** |
| Exact displayed score | 6.3% | **12.0%** |
| Three-outcome Brier score, lower is better | 0.608 | **0.583** |

These tests used 1,520 fixtures and 560 club forecasts across 2022/23–2025/26. The table improved more than the ability to pick an individual winner. The four seasons were kept out of model tuning. Results can change in future seasons. See [DATA.md](DATA.md) for the scoring rules, source coverage, comparison with points per game and limitations.

## Updates and storage

The included 2026/27 snapshot was checked against the standings on 19 December 2026 at 10:55 UK time. It contains 150 full-time results and 230 remaining fixtures. The app checks for updates on opening and every 15 minutes while visible. Select the status beside the refresh button to see the source, time and automatic update setting. Match centre has its own 90-second check. These are browser checks. GitHub Pages does not run a background job.

Full-time results replace fixture predictions. The app checks team totals and retains a dated fallback if the feeds disagree. External services can change, lag or refuse requests. The first load uses a few megabytes of remote data. The offline cache covers the site files only. A browser can also keep a season snapshot, favourite club, saved model forecasts and family predictions in local storage. These records stay on that device and browser. Clearing site data removes them.

## Run locally

Open `index.html` from the extracted folder for a quick look. Some browsers restrict data requests and storage for local files. For a full local test, run the following from the repository root and open [localhost](http://localhost:8000/).

```sh
python3 -m http.server 8000
```

The optional single-file preview can be rebuilt with `python3 tests/standalone.py`. It embeds fonts, data, scripts and styles. It skips service-worker registration.

## Check a change before publishing

For the optional checks, use a current Node.js release with `structuredClone` support. No packages or network access are required.

```sh
node tests/check.js
node tests/backtest.js
node tests/backtest.js --dev
node tests/backtest.js --json
```

`tests/check.js` checks the calculations, season handover, saved picks, replacement of predictions at full time and reproduction of the published comparison. `tests/tune.js` runs the development parameter grid. `node tests/backtest.js --write` regenerates the evidence on the Accuracy page. Keep future evaluation seasons separate from any settings you tune.

## Where to change things

| File | Purpose |
| --- | --- |
| `index.html` and `assets/style.css` | Page layout, colours and mobile styling |
| `assets/model.js` | Attack and defence, scoring rates, expected points and the three model settings |
| `assets/season.js` | Matchweeks, validation, season replay and Monte Carlo engine |
| `assets/feed.js` | Fetch, reconcile and save league data |
| `assets/record.js` | Freeze predictions before kick-off and evaluate them |
| `assets/app.js` and `assets/ui.js` | Tables, week chart, individual team views, exports and controls |
| `assets/match.js` | Live scores, history, demo, family picks and coding challenges |
| `data/` | Bundled results, additional head-to-head rows and test output |
| `sw.js` and `manifest.webmanifest` | Offline site files and home-screen installation |

For a first experiment together, compare **Recent form** and **Longer history** for a club that just beat a strong opponent. Check how its points and chances move. Change one setting in `assets/model.js` and rerun the development tests. Bump the version in `sw.js` when changing cached assets.
