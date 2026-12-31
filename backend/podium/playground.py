"""What the page needs to run the model itself, so that visitors can try their own starting grid."""

import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

from podium import data, model, predict

LATEST_RACES = """
SELECT season, grand_prix_id, grid_position, outcome, podium
FROM results
JOIN races USING (race_id)
JOIN pre_race USING (race_id, driver_id)
WHERE driver_id = ? AND (season, round) < (?, ?)
ORDER BY season DESC, round DESC
LIMIT 10
"""


def _latest_races(db: sqlite3.Connection, driver: str, before: tuple[int, int], source: Path) -> list[dict]:
    return [
        {
            "season": season,
            "name": predict.race_name({"grandPrixId": grand_prix}, source),
            "grid": grid,
            "outcome": outcome,
            "podium": bool(podium),
        }
        for season, grand_prix, grid, outcome, podium in db.execute(LATEST_RACES, (driver, *before))
    ]


def playground(database: Path | None = None, source: Path | None = None) -> dict | None:
    """The model for the next race as plain numbers, with every driver and their recent form.

    The drivers are in the order of the latest grid. The page works out the same chances as
    podium.predict does when everyone qualified in the order of the grid and there was no practice yet.
    """
    database, source = database or data.DATABASE, source or data.SOURCE
    if not database.exists() or not source.exists():
        return None
    upcoming = predict.next_race(datetime.now(UTC), source)
    if not upcoming:
        return None
    folder, race = upcoming
    season = int(folder.parents[1].name)
    teams = predict._teams(folder, race["round"])
    if not teams:
        return None

    history = model.load_races(database, (season, race["round"]))
    latest = {driver: place for place, driver in enumerate(history[-1]["drivers"])}
    order = sorted(teams, key=lambda driver: (latest.get(driver, len(latest)), driver))
    entries = [(driver, teams[driver], place, place, None, None, None) for place, driver in enumerate(order, 1)]
    *earlier, this_race = model.load_races(database, (season, race["round"]), entries)
    scaler, logistic = model._fit(earlier)
    with closing(sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)) as db:
        latest_races = {driver: _latest_races(db, driver, (season, race["round"]), source) for driver in order}
    about = {driver: data._read(source / "src/data/drivers" / f"{driver}.yml") for driver in order}
    # Clues on the page are not scaled first, so the scaling moves into the weights.
    weights = logistic.coef_[0] / scaler.scale_
    return {
        "race_id": race["id"],
        "name": predict.race_name(race, source),
        "start": predict._start(race).isoformat(),
        "weights": weights.tolist(),
        "intercept": float(logistic.intercept_[0] - (weights * scaler.mean_).sum()),
        "drivers": [
            {
                "driver_id": driver,
                "name": about[driver]["name"],
                "code": about[driver]["abbreviation"],
                "team_id": teams[driver],
                "driver_form": float(clues[4]),
                "team_form": float(clues[5]),
                "latest_races": latest_races[driver],
            }
            for driver, clues in zip(this_race["drivers"], this_race["x"], strict=True)
        ],
    }
