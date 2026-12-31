# Podium

Predicts each Formula 1 driver's chance of finishing in the top three, before the race starts.

**Status:** the race data since 2010 is in, the simple guess is measured, a first model is tested against it, and predictions for 2027 can be locked.

**See it online:** https://clark2405.github.io/podium/

**The number to beat:** in the 352 races from 2010 to 2026, 66.6% of the drivers who started in the first three reached the podium. In 2026 it was 59.4%.

**The first model:** on the 275 races from 2014 to 2026, its three favourites reached the podium 69.0% of the time, against 68.5% for the simple guess in the same races. That is too close to call it better at picking. Its chances are a little more accurate: the average squared error (Brier score) is 0.0645, against 0.0678 for using how often each grid position reached the podium before.

## The idea

- Every prediction is locked in before the race and compared with the result afterwards, on a public scorecard for the 2027 season.
- It has to beat a simple guess: the first three on the grid finish in the first three.

## Plan

1. **Data** (started: practice, qualifying, grid and results are in; tyres and weather are not)**.** Find out what is available for races, qualifying, practice, tyres and weather, and store it with one ID per race, driver and team. Note for every value whether it was known before the start.
2. **Simple guess** (done)**.** Measure how often the first three on the grid reach the podium. Every model is compared with this.
3. **First model** (done)**.** Logistic regression: it gives each clue, such as grid position, a weight and adds them up to a chance.
4. **Stronger model** (tried, not clearly better)**.** XGBoost or LightGBM: many small decision trees, each correcting the ones before it. It is only kept if it does better.
5. **Scorecard** (ready for the first race of 2027)**.** Show the locked predictions and how they turned out.

## The online page

Visitors can use it, not only read it:

- **Build your own grid.** Drag the drivers and the model works out everyone's podium chance right away. The model runs in the browser, from the numbers in `podium.playground`.
- **Look at a driver.** Tap a name to see the chance from every starting place, how much each clue matters and the last ten races.
- **Beat the model.** Pick the podium of a real past race from its starting grid, against the chances the model gave without having seen that race (`podium.games`).
- **Time machine.** Open any race since 2014 to see what the model would have expected and what happened, and its biggest surprises.
- **Your podium for the next race.** Pick three drivers before each race. The picks are only saved in the browser, and are compared with the model once a race with a locked prediction is finished.

GitHub builds the page again after every change to `main` and once a day, with the newest race data (`.github/workflows/page.yml`). There is no backend online: `podium.export` saves the answers as files and the page reads those.

## Predict a race

**Without a computer:** on GitHub, open [Actions > Predict a race](https://github.com/clark2405/podium/actions/workflows/lock.yml) and tap **Run workflow**. Type the grid, or drag it into place on the page and use **Copy**. Without **Lock it** the run only shows the chances. With it, the prediction is saved on `main` and the page is updated. Only people who can change this repository can do this.

**On a computer:** after qualifying, type the starting grid from first to last. F1DB only adds the grid after the race, so it cannot be looked up in time.

```bash
cd backend
uv run python -m podium.predict --grid VER NOR PIA ... --pit-lane STR          # shows the chances
uv run python -m podium.predict --grid VER NOR PIA ... --pit-lane STR --lock   # saves them
```

- If F1DB does not have qualifying yet, add `--qualifying VER NOR ...` as well.
- `--lock` saves the prediction in `predictions/`. It is refused after the start and never overwrites an earlier one. **Push it to GitHub before the start**: the time of the push is what shows others that it was made in time.
- The prediction appears on the online page once it is on `main`. After the race, the scorecard fills in within a day or so of F1DB adding the result.
- To try it on a finished race, use `--replay 2026 23` (season and round). A replay is never saved.

## The 2027 head-to-head

The model has a challenger, called the blend: the average of a logistic regression and XGBoost, which also looks at recent finishes, recent grid positions and podiums over the last 20 races. Its chances always add up to three podium places.

Out of 24 versions it had the lowest error on 2014 to 2020. It was then tested once on the 137 races from 2021 to 2026:

| 2021 to 2026 | Error | Picks right |
|---|---|---|
| Model | 0.0665 | 276 of 411 |
| Blend | 0.0651 | 276 of 411 |

Its chances were about 2% more accurate, but the 95% range of the improvement (-0.00002 to 0.0029) still just includes zero, so it does not replace the model yet. Neither has seen 2027, so both sets of chances are locked for every race and the scorecard compares them with each other and with the simple guess.

- The settings of both stay the same all season.
- The lower average error at the end of the season wins. One season is too short to prove much, so the choice for 2028 also takes the older races into account.

## Tried and left out

- **Time gaps.** How many percent slower a driver was than the fastest in qualifying and practice, added to the logistic regression. It got the same number of picks right (569 of 825) and its error did not improve (0.0646 against 0.0645). The positions already seem to say most of it. It may be worth another try with a stronger model.
- **XGBoost and LightGBM.** Tested on the same 275 races with the same clues. The settings were chosen before seeing any score: 200 small trees (depth 3, or 7 leaves), learning rate 0.03, and a better position could never lower the chance.

  | | Error | Picks right |
  |---|---|---|
  | Logistic regression (in use) | 0.0645 | 569 of 825 |
  | LightGBM | 0.0636 | 571 of 825 |
  | XGBoost | 0.0635 | 574 of 825 |
  | LightGBM with time gaps | 0.0639 | 570 of 825 |

  The rule was to switch only if the lower error was clearly more than luck. It was close, but not enough: for XGBoost, the 95% range of the improvement runs from -0.00003 to 0.00195, so it still includes zero.
- **Letting recent races count more.** With a race from 60 races ago counting half, almost every version got slightly worse on 2014 to 2020.
- **A ranking model, new clues and older races.** A model that learns the whole finishing order (Plackett-Luce), the teammate's grid position, how often the front of the grid holds at each track, form this season, and races back to 2000. The best of 28 versions on 2014 to 2020 was XGBoost with races since 2000. On 2021 to 2026 its error was 0.0653 against 0.0666 for the model, but the 95% range of the improvement (-0.0005 to 0.0030) includes zero, and the blend did as well (0.0651).
- **Weather.** Rain does make races harder to predict: with at least 1 mm on race day, 62% of the first three on the grid reached the podium, against 71% otherwise. But even giving the blend the rain that really fell, measured near the circuit (NOAA GHCN-Daily, 193 races), did not lower its error. A forecast can only know less than that, so weather is left out.

## Rules for a fair test

- **No peeking.** A prediction only uses what was known before the start. Anything else is called data leakage, and makes a model look better than it is.
- **Past to future.** The model learns from earlier races and is tested on later ones. Races are never shuffled.
- **2026 is different.** The cars changed a lot that year, so it is tested whether recent races should count more.

## Run it

You need [uv](https://docs.astral.sh/uv/) for Python and [Node.js](https://nodejs.org) 22 or newer. Get the race data first, and again whenever there is a new race:

```bash
cd backend
uv run python -m podium.data
uv run python -m podium.baseline   # prints the simple guess for each season
uv run python -m podium.model      # tests the model against it
```

Then use two terminals:

```bash
cd backend
uv run uvicorn podium.api:app --reload
```

```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173. The page compares the model with the simple guess.

Tests: `uv run pytest` in `backend`. Type check and build: `npm run build` in `frontend`.

## Folders

- `backend/`: Python. Answers the page's questions with FastAPI, loads the race data, and trains and tests the model.
- `predictions/`: the locked predictions, one file per race. It appears with the first one.
- `frontend/`: the page, in React and TypeScript.

## Credits

Race data from [F1DB](https://github.com/f1db/f1db), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Made with the help of [Claude](https://claude.com/claude-code).
