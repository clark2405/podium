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


CHANCES = {"model": "chance", "challenger": "challenger_chance", "guess": "guess_chance"}


def _picks(drivers: list[dict], contender: str) -> list[dict]:
    """The three drivers a contender expects on the podium."""
    if contender == "guess":
        return [row for row in drivers if row["grid"] and row["grid"] <= 3]
    return sorted(drivers, key=lambda row: -row[CHANCES[contender]])[:3]


def _mark(race: dict, podium: set[str]) -> None:
    """Adds what happened to a prediction, and how each contender did."""
    race["finished"] = bool(podium)
    if podium:
        drivers = race["drivers"]
        for row in drivers:
            row["podium"] = row["driver_id"] in podium
        race["scores"] = {
            contender: {
                "right": sum(row["podium"] for row in _picks(drivers, contender)),
                "error": sum((row[key] - row["podium"]) ** 2 for row in drivers) / len(drivers),
            }
            for contender, key in CHANCES.items()
        }


def score(folder: Path | None = None, database: Path | None = None, source: Path | None = None) -> dict:
    """Every locked prediction, newest first, with the score of the races that are finished."""
    database = database or data.DATABASE
    source = source or data.SOURCE
    races = []
    for path in sorted((folder or predict.PREDICTIONS).glob("*/*.json"), reverse=True):
        race = json.loads(path.read_text(encoding="utf-8"))
        if datetime.fromisoformat(race["locked_at"]) >= datetime.fromisoformat(race["start"]):
            continue  # Not made before the start, so it does not count.
        _mark(race, _podium(database, race["race_id"]))
        races.append(race)

    finished = [race for race in races if race["finished"]]
    totals = None
    if finished:
        totals = {
            "races": len(finished),
            "scores": {
                contender: {
                    "right": sum(race["scores"][contender]["right"] for race in finished),
                    "error": sum(race["scores"][contender]["error"] for race in finished) / len(finished),
                }
                for contender in CHANCES
            },
        }
    upcoming = predict.next_race(datetime.now(UTC), source) if source.exists() else None
    next_race = None
    if upcoming:
        next_race = {"name": predict.race_name(upcoming[1], source), "start": predict._start(upcoming[1]).isoformat()}
    return {"next_race": next_race, "totals": totals, "races": races}
