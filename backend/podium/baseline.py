"""The simple guess every model has to beat: the first three on the grid finish in the first three.

Run it with: uv run python -m podium.baseline
"""

import sqlite3
from contextlib import closing
from pathlib import Path

from podium.data import DATABASE

# Each finished race, with how many of the first three on the grid reached the podium.
RACES = """
SELECT races.season, SUM(results.podium) AS correct
FROM races
JOIN pre_race USING (race_id)
LEFT JOIN results USING (race_id, driver_id)
WHERE pre_race.grid_position <= 3
  AND race_id IN (SELECT race_id FROM results)
GROUP BY race_id
"""


def _summary(correct: list[int]) -> dict:
    return {
        "races": len(correct),
        "hit_rate": sum(correct) / (3 * len(correct)),
        "all_three_right": sum(count == 3 for count in correct),
    }


def measure(database: Path = DATABASE) -> dict:
    """Scores the simple guess, for all races together and for each season.

    hit_rate is the share of the three picks per race that reached the podium.
    """
    seasons: dict[int, list[int]] = {}
    with closing(sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)) as db:
        for season, correct in db.execute(RACES):
            seasons.setdefault(season, []).append(correct or 0)
    if not seasons:
        raise ValueError("There are no finished races in the database")
    return {
        "overall": _summary([count for races in seasons.values() for count in races]),
        "seasons": [{"season": year, **_summary(races)} for year, races in sorted(seasons.items())],
    }


if __name__ == "__main__":
    measured = measure()
    print("Season  Races  Picks right  All three right")
    for row in [*measured["seasons"], {"season": "All", **measured["overall"]}]:
        print(f"{row['season']:<6}  {row['races']:>5}  {row['hit_rate']:>11.1%}  {row['all_three_right']:>15}")
