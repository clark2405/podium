"""What the page can ask the backend. Start it with: uv run uvicorn podium.api:app --reload"""

from fastapi import FastAPI, HTTPException

from podium import baseline, data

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
