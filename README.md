# Podium

Predicts each Formula 1 driver's chance of finishing in the top three, before the race starts.

**Status:** the race data since 2010 is in, and the simple guess is measured. There is no model yet.

**The number to beat:** in the 352 races from 2010 to 2026, 66.6% of the drivers who started in the first three reached the podium. In 2026 it was 59.4%.

## The idea

- Every prediction is locked in before the race and compared with the result afterwards, on a public scorecard for the 2027 season.
- It has to beat a simple guess: the first three on the grid finish in the first three.

## Plan

1. **Data** (started: practice, qualifying, grid and results are in; tyres and weather are not)**.** Find out what is available for races, qualifying, practice, tyres and weather, and store it with one ID per race, driver and team. Note for every value whether it was known before the start.
2. **Simple guess** (done)**.** Measure how often the first three on the grid reach the podium. Every model is compared with this.
3. **First model.** Logistic regression: it gives each clue, such as grid position, a weight and adds them up to a chance.
4. **Stronger model.** XGBoost or LightGBM: many small decision trees, each correcting the ones before it. It is only kept if it does better.
5. **Scorecard.** Show the locked predictions and how they turned out.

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

Then open http://localhost:5173. The page shows how good the simple guess is.

Tests: `uv run pytest` in `backend`. Type check and build: `npm run build` in `frontend`.

## Folders

- `backend/`: Python. Answers the page's questions with FastAPI, loads the race data and will hold the model.
- `frontend/`: the page, in React and TypeScript.

## Credits

Race data from [F1DB](https://github.com/f1db/f1db), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Made with the help of [Claude](https://claude.com/claude-code).
