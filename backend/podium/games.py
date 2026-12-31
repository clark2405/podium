"""Past races for the game and the time machine on the page.

Every chance comes from the same test as in podium.model, so the model had not seen the race either.
"""

import sqlite3
from collections import defaultdict, deque
from contextlib import closing
from pathlib import Path

from podium import data, model, predict

DETAILS = """
SELECT race_id, driver_id, team_id, grid_position, finish_position, COALESCE(outcome, 'DNS')
FROM pre_race
LEFT JOIN results USING (race_id, driver_id)
"""


def games(database: Path | None = None, source: Path | None = None) -> dict | None:
    """Every tested race. A driver is [id, team, grid, podiums in the last 5 races, chance, podium place,
    outcome], where the outcome is the final position or a code such as DNF.
    """
    database, source = database or data.DATABASE, source or data.SOURCE
    if not database.exists() or not source.exists():
        return None
    with closing(sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)) as db:
        details = {(race, driver): rest for race, driver, *rest in db.execute(DETAILS)}
        grands_prix = dict(db.execute("SELECT race_id, grand_prix_id FROM races"))

    history = model.load_races(database)
    chances = {p["race"]["race_id"]: p["model"] for p in model.predict(history)}
    recent = defaultdict(lambda: deque(maxlen=model.RECENT_RACES))
    drivers, teams, races = set(), set(), []
    for race in history:
        race_id = race["race_id"]
        if race_id in chances:
            rows = []
            for driver, chance in zip(race["drivers"], chances[race_id], strict=True):
                team, grid, finish, outcome = details[race_id, driver]
                place = finish if finish and finish <= 3 else 0
                rows.append([driver, team, grid, sum(recent[driver]), round(float(chance), 4), place, outcome])
                drivers.add(driver)
                teams.add(team)
            name = predict.race_name({"grandPrixId": grands_prix[race_id]}, source)
            races.append({"id": race_id, "season": race["season"], "name": name, "drivers": rows})
        for driver, podium in zip(race["drivers"], race["y"], strict=True):
            recent[driver].append(int(podium))

    def names(folder: str, ids: set[str]) -> dict[str, str]:
        return {i: data._read(source / "src/data" / folder / f"{i}.yml")["name"] for i in sorted(ids)}

    return {"drivers": names("drivers", drivers), "teams": names("constructors", teams), "races": races}
