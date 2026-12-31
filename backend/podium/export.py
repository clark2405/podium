"""Saves everything the page shows as files, so the page can be online without a backend.

Run it with: uv run python -m podium.export ../frontend/public/api
"""

import json
import sys
from pathlib import Path

from podium import baseline, games, model, playground, scorecard


def export(folder: Path) -> None:
    """Writes one file for each question the page asks, with the same answer as the backend."""
    folder.mkdir(parents=True, exist_ok=True)
    answers = {
        "baseline": baseline.measure(),
        "model": model.evaluate(),
        "scorecard": scorecard.score(),
        "playground": playground.playground(),
        "games": games.games(),
    }
    for name, answer in answers.items():
        (folder / f"{name}.json").write_text(json.dumps(answer, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Say where to save the files: uv run python -m podium.export ../frontend/public/api")
    export(Path(sys.argv[1]))
