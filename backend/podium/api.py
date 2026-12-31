"""What the page can ask the backend. Start it with: uv run uvicorn podium.api:app --reload"""

import json

from fastapi import FastAPI, HTTPException

from podium import baseline, data, games, model, playground, scorecard

app = FastAPI(title="Podium")


@app.get("/api/health")
def health() -> dict[str, str]:
    """Tells the page that the backend is running."""
    return {"status": "ok"}


@app.get("/api/baseline")
def simple_guess() -> dict:
    """How often the first three on the grid reached the podium."""
    if not data.DATABASE.exists():
        raise HTTPException(503, "There is no data yet. Run: uv run python -m podium.data")
    return baseline.measure(data.DATABASE)


@app.get("/api/model")
def model_scores() -> dict:
    """How the model did against the simple guess, as measured by podium.model."""
    if not model.SCORES.exists():
        raise HTTPException(503, "The model has not been tested yet. Run: uv run python -m podium.model")
    return json.loads(model.SCORES.read_text())


@app.get("/api/scorecard")
def season_scorecard() -> dict:
    """The locked predictions, and how they turned out."""
    return scorecard.score()


@app.get("/api/playground")
def try_a_grid() -> dict | None:
    """The model as plain numbers, for trying a grid on the page."""
    return playground.playground()


@app.get("/api/games")
def past_races() -> dict | None:
    """The past races of the game, with the chances the model gave."""
    return games.games()
