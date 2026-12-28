"""Downloads the race data and stores it in one database file. Run it with: uv run python -m podium.data

The database keeps what was known before the start apart from what happened in the race:

- races      one row per race, including the 2027 races still to come
- pre_race   one row per driver in a race: only things known before the start
- results    one row per driver in a race: how it ended. Never use this table to make a prediction
             for the same race.
"""

import sqlite3
import subprocess
from contextlib import closing
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "data" / "f1db"
DATABASE = ROOT / "data" / "podium.db"
SOURCE_URL = "https://github.com/f1db/f1db"
FIRST_SEASON = 2010

SCHEMA = """
CREATE TABLE races (
    race_id INTEGER PRIMARY KEY,
    season INTEGER NOT NULL,
    round INTEGER NOT NULL,
    date TEXT NOT NULL,
    grand_prix_id TEXT NOT NULL,
    circuit_id TEXT NOT NULL,
    UNIQUE (season, round)
);
CREATE TABLE pre_race (
    race_id INTEGER NOT NULL REFERENCES races,
    driver_id TEXT NOT NULL,
    team_id TEXT NOT NULL,
    grid_position INTEGER,        -- empty for a start from the pit lane
    qualifying_position INTEGER,  -- empty if the driver set no classified time
    practice_1_position INTEGER,
    practice_2_position INTEGER,
    practice_3_position INTEGER,
    PRIMARY KEY (race_id, driver_id)
);
CREATE TABLE results (
    race_id INTEGER NOT NULL,
    driver_id TEXT NOT NULL,
    finish_position INTEGER,      -- empty if the driver was not classified
    outcome TEXT NOT NULL,        -- the position, or a code such as DNF or DSQ
    podium INTEGER NOT NULL,      -- 1 for a top-three finish, otherwise 0
    PRIMARY KEY (race_id, driver_id),
    FOREIGN KEY (race_id, driver_id) REFERENCES pre_race
);
"""

# Where each pre_race column comes from. Every one of these sessions ends before the race starts.
PRE_RACE_FILES = {
    "grid_position": "starting-grid-positions.yml",
    "qualifying_position": "qualifying-results.yml",
    "practice_1_position": "free-practice-1-results.yml",
    "practice_2_position": "free-practice-2-results.yml",
    "practice_3_position": "free-practice-3-results.yml",
}


def download(target: Path = SOURCE) -> None:
    """Gets the newest F1DB data, or updates the copy that is already there."""
    if (target / ".git").exists():
        subprocess.run(["git", "-C", target, "pull", "--quiet", "--ff-only"], check=True)
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["git", "clone", "--quiet", "--depth", "1", SOURCE_URL, target], check=True)


def _read(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8") as file:
        return yaml.load(file, getattr(yaml, "CSafeLoader", yaml.SafeLoader)) or []


def _number(position: object) -> int | None:
    """Positions can also be codes, such as PL (pit lane) or DNF (did not finish)."""
    return position if isinstance(position, int) else None


def build(source: Path = SOURCE, database: Path = DATABASE, first_season: int = FIRST_SEASON) -> None:
    """Makes the database again from scratch."""
    database.parent.mkdir(parents=True, exist_ok=True)
    unfinished = database.with_suffix(".tmp")
    unfinished.unlink(missing_ok=True)

    with closing(sqlite3.connect(unfinished)) as db, db:
        db.execute("PRAGMA foreign_keys = ON")
        db.executescript(SCHEMA)
        seasons = source / "src" / "data" / "seasons"
        for season in sorted(int(folder.name) for folder in seasons.iterdir() if folder.is_dir()):
            if season >= first_season:
                for folder in sorted((seasons / str(season) / "races").iterdir()):
                    _add_race(db, season, folder)

    unfinished.replace(database)  # Only replace the old database once the new one is complete.


def _add_race(db: sqlite3.Connection, season: int, folder: Path) -> None:
    race = _read(folder / "race.yml")
    race_id = race["id"]
    db.execute(
        "INSERT INTO races VALUES (?, ?, ?, ?, ?, ?)",
        (race_id, season, race["round"], str(race["date"]), race["grandPrixId"], race["circuitId"]),
    )

    sessions = {
        column: {row["driverId"]: row for row in _read(folder / name)}
        for column, name in PRE_RACE_FILES.items()
    }
    results = {row["driverId"]: row for row in _read(folder / "race-results.yml")}

    # Drivers who only took part in practice are left out: they are not in the race. The result is
    # used here only to list a driver who qualified but is missing from the grid.
    entered = sessions["grid_position"] | sessions["qualifying_position"] | results
    for driver_id, entry in entered.items():
        positions = [_number(rows.get(driver_id, {}).get("position")) for rows in sessions.values()]
        db.execute(
            "INSERT INTO pre_race VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (race_id, driver_id, entry["constructorId"], *positions),
        )
    for driver_id, row in results.items():
        finish = _number(row["position"])
        db.execute(
            "INSERT INTO results VALUES (?, ?, ?, ?, ?)",
            (race_id, driver_id, finish, str(row["position"]), finish is not None and finish <= 3),
        )


if __name__ == "__main__":
    print("Downloading the race data…")
    download()
    print("Building the database…")
    build()
    print(f"Done: {DATABASE}")
