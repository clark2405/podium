"""Compares the locked predictions with what happened."""

import json
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

from podium import data, predict


def _podium(database: Path, race_id: int) -> set[str]:
    """The three drivers on the podium, or nothing if there is no result yet."""
    if not database.exists():
        return set()
    with closing(sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)) as db:
        return {row[0] for row in db.execute("SELECT driver_id FROM results WHERE race_id = ? AND podium", (race_id,))}


def _error(drivers: list[dict], key: str) -> float:
    return sum((row[key] - row["podium"]) ** 2 for row in drivers) / len(drivers)


def score(folder: Path | None = None, database: Path | None = None, source: Path | None = None) -> dict:
    """Every locked prediction, newest first, with the score of the races that are finished."""
    database = database or data.DATABASE
    source = source or data.SOURCE
    races = []
    for path in sorted((folder or predict.PREDICTIONS).glob("*/*.json"), reverse=True):
        race = json.loads(path.read_text(encoding="utf-8"))
        if datetime.fromisoformat(race["locked_at"]) >= datetime.fromisoformat(race["start"]):
            continue  # Not made before the start, so it does not count.
        podium = _podium(database, race["race_id"])
        race["finished"] = bool(podium)
        if podium:
            for row in race["drivers"]:
                row["podium"] = row["driver_id"] in podium
            # The drivers are stored from the highest chance to the lowest.
            race["model_right"] = sum(row["podium"] for row in race["drivers"][:3])
            race["guess_right"] = sum(row["podium"] for row in race["drivers"] if row["grid"] and row["grid"] <= 3)
            race["model_error"] = _error(race["drivers"], "chance")
            race["guess_error"] = _error(race["drivers"], "guess_chance")
        races.append(race)

    finished = [race for race in races if race["finished"]]
    totals = None
    if finished:
        totals = {
            "races": len(finished),
            "model_right": sum(race["model_right"] for race in finished),
            "guess_right": sum(race["guess_right"] for race in finished),
            "model_error": sum(race["model_error"] for race in finished) / len(finished),
            "guess_error": sum(race["guess_error"] for race in finished) / len(finished),
        }
    upcoming = predict.next_race(datetime.now(UTC), source) if source.exists() else None
    next_race = None
    if upcoming:
        next_race = {"name": predict.race_name(upcoming[1], source), "start": predict._start(upcoming[1]).isoformat()}
    return {"next_race": next_race, "totals": totals, "races": races}
