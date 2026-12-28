"""What the page needs to run the model itself, so that visitors can try their own starting grid."""

from datetime import UTC, datetime
from pathlib import Path

from podium import data, model, predict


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
                "name": data._read(source / "src/data/drivers" / f"{driver}.yml")["name"],
                "team_id": teams[driver],
                "driver_form": float(clues[4]),
                "team_form": float(clues[5]),
            }
            for driver, clues in zip(this_race["drivers"], this_race["x"], strict=True)
        ],
    }
