"""What the page can ask the backend. Start it with: uv run uvicorn podium.api:app --reload"""

from fastapi import FastAPI

app = FastAPI(title="Podium")


@app.get("/api/health")
def health() -> dict[str, str]:
    """Tells the page that the backend is running."""
    return {"status": "ok"}
