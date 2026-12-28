# Podium

Predicts each Formula 1 driver's chance of finishing in the top three, before the race starts.

**Status:** only the setup. There is no data and no model yet.

## The idea

- Every prediction is locked in before the race and compared with the result afterwards, on a public scorecard for the 2027 season.
- It has to beat a simple guess: the first three on the grid finish in the first three.

## Plan

1. **Data.** Find out what is available for races, qualifying, practice, tyres and weather, and store it with one ID per race, driver and team. Note for every value whether it was known before the start.
2. **Simple guess.** Measure how often the first three on the grid reach the podium. Every model is compared with this.
3. **First model.** Logistic regression: it gives each clue, such as grid position, a weight and adds them up to a chance.
4. **Stronger model.** XGBoost or LightGBM: many small decision trees, each correcting the ones before it. It is only kept if it does better.
5. **Scorecard.** Show the locked predictions and how they turned out.

## Rules for a fair test

- **No peeking.** A prediction only uses what was known before the start. Anything else is called data leakage, and makes a model look better than it is.
- **Past to future.** The model learns from earlier races and is tested on later ones. Races are never shuffled.
- **2026 is different.** The cars changed a lot that year, so it is tested whether recent races should count more.

## Run it

You need [uv](https://docs.astral.sh/uv/) for Python and [Node.js](https://nodejs.org) 22 or newer. Use two terminals:

```bash
cd backend
uv run uvicorn podium.api:app --reload
```

```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173. The page says whether it can reach the backend.

Tests: `uv run pytest` in `backend`. Type check and build: `npm run build` in `frontend`.

## Folders

- `backend/`: Python. Answers the page's questions with FastAPI, and will hold the data and model code.
- `frontend/`: the page, in React and TypeScript.

## Credits

Made with the help of [Claude](https://claude.com/claude-code).
