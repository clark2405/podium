"""Predicts a race before it starts, and locks the prediction so it cannot change afterwards.

After qualifying, type the starting grid from first to last, because F1DB only adds it after the race:

    uv run python -m podium.predict --grid VER NOR PIA ... --pit-lane STR

This only shows the prediction. Add --lock to save it in the predictions folder, then push it to GitHub
before the start. Replaying a finished race never saves anything:

    uv run python -m podium.predict --replay 2026 23
"""

import argparse
import json
import os
import subprocess
from datetime import UTC, datetime, time
from pathlib import Path

from podium import data, model

PREDICTIONS = data.ROOT / "predictions"


class CannotPredict(Exception):
    """Something is missing or wrong. The message says what to do."""


def _start(race: dict) -> datetime:
    """When the race starts, in UTC. YAML reads a time such as 15:00 as a number of minutes."""
    clock = race.get("time")
    if clock is None:
        raise CannotPredict("F1DB does not say when this race starts")
    hours, minutes = divmod(clock, 60) if isinstance(clock, int) else map(int, clock.split(":"))
    return datetime.combine(race["date"], time(hours, minutes), UTC)


def _races(source: Path, season: int) -> list[tuple[Path, dict]]:
    folders = sorted((source / "src/data/seasons" / str(season) / "races").glob("*"))
    return [(folder, data._read(folder / "race.yml")) for folder in folders]


def next_race(now: datetime, source: Path = data.SOURCE) -> tuple[Path, dict] | None:
    """The first race that has not started yet."""
    for season in (now.year, now.year + 1):
        for folder, race in _races(source, season):
            if _start(race) > now:
                return folder, race
    return None


def race_name(race: dict, source: Path = data.SOURCE) -> str:
    return data._read(source / "src/data/grands-prix" / f"{race['grandPrixId']}.yml")["fullName"]


def _session(folder: Path, column: str) -> dict[str, dict]:
    return {row["driverId"]: row for row in data._read(folder / data.PRE_RACE_FILES[column])}


def _teams(folder: Path, round_number: int) -> dict[str, str]:
    """Which team each driver races for. What happened this weekend counts more than the entry list."""
    teams = {}
    for entrant in data._read(folder.parents[1] / "entrants.yml"):
        for driver in entrant.get("drivers") or []:
            if not driver.get("testDriver"):
                rounds = str(driver.get("rounds") or "")
                spans = [part.split("-") for part in rounds.split(",") if part]
                races_now = not spans or any(int(s[0]) <= round_number <= int(s[-1]) for s in spans)
                if races_now or driver["driverId"] not in teams:
                    teams[driver["driverId"]] = entrant["constructorId"]
    for column in ("practice_1_position", "practice_2_position", "practice_3_position", "qualifying_position"):
        teams |= {driver: row["constructorId"] for driver, row in _session(folder, column).items()}
    return teams


def _resolve(typed: list[str], drivers: dict[str, dict]) -> list[str]:
    """Turns abbreviations such as VER, or F1DB ids such as max-verstappen, into ids."""
    ids = {info["abbreviation"].upper(): driver for driver, info in drivers.items()}
    ids |= {driver.upper(): driver for driver in drivers}
    unknown = [name for name in typed if name.upper() not in ids]
    if unknown:
        known = ", ".join(sorted(info["abbreviation"] for info in drivers.values()))
        raise CannotPredict(f"Unknown drivers: {', '.join(unknown)}. Known this weekend: {known}")
    found = [ids[name.upper()] for name in typed]
    if len(set(found)) != len(found):
        raise CannotPredict("A driver is listed twice")
    return found


def predict_race(
    folder: Path,
    race: dict,
    grid: list[str] = (),
    pit_lane: list[str] = (),
    qualifying: list[str] = (),
    source: Path = data.SOURCE,
    database: Path = data.DATABASE,
) -> dict:
    """Gives every driver on the grid a chance, using nothing from this race's result."""
    season = int(folder.parents[1].name)
    teams = _teams(folder, race["round"])
    drivers = {driver: data._read(source / "src/data/drivers" / f"{driver}.yml") for driver in teams}

    if grid:
        started = _resolve([*grid, *pit_lane], drivers)
        positions = {driver: place if place <= len(grid) else None for place, driver in enumerate(started, 1)}
    else:
        positions = {d: data._number(row["position"]) for d, row in _session(folder, "grid_position").items()}
    if not positions:
        raise CannotPredict("F1DB does not have the grid yet. Type it, from first to last: --grid VER NOR PIA ...")

    sessions = {
        column: {driver: data._number(row["position"]) for driver, row in _session(folder, column).items()}
        for column in list(data.PRE_RACE_FILES)[1:]
    }
    if qualifying:
        sessions["qualifying_position"] = {d: n for n, d in enumerate(_resolve(qualifying, drivers), 1)}
    if not sessions["qualifying_position"]:
        raise CannotPredict("F1DB does not have qualifying yet. Type it, from first to last: --qualifying VER NOR ...")

    entries = [
        (driver, teams[driver], place, *(session.get(driver) for session in sessions.values()))
        for driver, place in positions.items()
    ]
    races = model.load_races(database, (season, race["round"]), entries)
    chances, guesses = model.predict_next(races)
    challenges = model.challenge(races)
    predicted = [
        {
            "driver_id": driver,
            "name": drivers[driver]["name"],
            "team_id": team,
            "grid": place,
            "chance": round(float(chance), 4),
            "challenger_chance": round(float(challenge), 4),
            "guess_chance": round(float(guess), 4),
        }
        for (driver, team, place, *_), chance, challenge, guess in zip(
            entries, chances, challenges, guesses, strict=True
        )
    ]
    return {
        "race_id": race["id"],
        "season": season,
        "round": race["round"],
        "name": race_name(race, source),
        "start": _start(race).isoformat(),
        "sessions_used": ["grid", *(name.removesuffix("_position") for name, rows in sessions.items() if rows)],
        "drivers": sorted(predicted, key=lambda row: -row["chance"]),
    }


def lock(prediction: dict, now: datetime, folder: Path = PREDICTIONS) -> Path:
    """Saves a prediction once. It is refused after the start, and never overwritten."""
    if now >= datetime.fromisoformat(prediction["start"]):
        raise CannotPredict("This race has already started, so it can no longer be predicted")
    path = folder / str(prediction["season"]) / f"{prediction['round']:02}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        with path.open("x", encoding="utf-8") as file:
            json.dump({"locked_at": now.isoformat(timespec="seconds"), **prediction}, file, indent=2, ensure_ascii=False)
            file.write("\n")
    except FileExistsError:
        raise CannotPredict(f"This race is already locked in {path}") from None
    return path


def main() -> None:
    parser = argparse.ArgumentParser(description="Predict the next race")
    parser.add_argument("--grid", nargs="+", default=[], metavar="VER", help="the starting grid, first to last")
    parser.add_argument("--pit-lane", nargs="+", default=[], metavar="STR", help="drivers starting from the pit lane")
    parser.add_argument("--qualifying", nargs="+", default=[], metavar="VER", help="only if F1DB does not have it yet")
    parser.add_argument("--lock", action="store_true", help="save the prediction for the scorecard")
    parser.add_argument("--replay", nargs=2, type=int, metavar=("SEASON", "ROUND"), help="predict a finished race")
    args = parser.parse_args()
    if args.lock and args.replay:
        parser.error("a replay cannot be locked")
    if args.pit_lane and not args.grid:
        parser.error("--pit-lane needs --grid")

    try:
        data.download()
        data.build()
        if args.replay:
            season, number = args.replay
            found = next(((f, r) for f, r in _races(data.SOURCE, season) if r["round"] == number), None)
        else:
            found = next_race(datetime.now(UTC))
        if not found:
            raise CannotPredict("There is no such race")
        folder, race = found
        prediction = predict_race(folder, race, args.grid, args.pit_lane, args.qualifying)

        label = " (REPLAY, not a real prediction)" if args.replay else ""
        print(f"{prediction['name']} {prediction['season']}, starts {prediction['start']}{label}")
        print(" Model    Blend")
        for row in prediction["drivers"]:
            print(f"{row['chance']:>6.1%}  {row['challenger_chance']:>7.1%}  {row['name']:<20} grid {row['grid'] or 'pit lane'}")
        print("Used:", ", ".join(prediction["sessions_used"]))
        qualified = _session(folder, "qualifying_position")
        missing = [driver for driver in qualified if driver not in {row["driver_id"] for row in prediction["drivers"]}]
        if missing:
            print("Careful, these drivers qualified but are not on the grid:", ", ".join(missing))

        if args.lock:
            path = lock(prediction, datetime.now(UTC)).relative_to(data.ROOT)
            print(f"Locked in {path}.")
            if "GITHUB_ACTIONS" not in os.environ:  # The form on GitHub saves it by itself.
                print("Push it to GitHub before the start:")
                print(f'  cd .. && git add {path} && git commit -m "Lock the {prediction["name"]} prediction" && git push')
    except CannotPredict as problem:
        raise SystemExit(str(problem)) from None
    except subprocess.CalledProcessError:
        raise SystemExit("The race data could not be downloaded") from None


if __name__ == "__main__":
    main()
