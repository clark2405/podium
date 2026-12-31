import json
import sqlite3
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from math import exp, log

import pytest
import yaml

from podium import data, games, playground, predict, scorecard

NAMES = ["aa", "bb", "cc", "dd", "ee", "ff"]
START = datetime(2027, 3, 14, 15, 0, tzinfo=UTC)


def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(yaml.safe_dump(content))


def rows(drivers):
    return [{"driverId": d, "constructorId": "team", "position": n} for n, d in enumerate(drivers, 1)]


@pytest.fixture
def world(tmp_path):
    """Four finished races in 2026 and one still to come in 2027, stored the way F1DB does."""
    source, database = tmp_path / "f1db", tmp_path / "podium.db"
    base = source / "src/data"
    write(base / "grands-prix/test.yml", {"fullName": "Test Grand Prix"})
    for name in NAMES:
        write(base / f"drivers/{name}.yml", {"name": name.title(), "abbreviation": name.upper() + "X"})
    for season, number in [(2026, 1), (2026, 2), (2026, 3), (2026, 4), (2027, 1)]:
        folder = base / f"seasons/{season}/races/{number:02}-test"
        race = {"id": season * 100 + number, "round": number, "date": date(season, 3, 13 + number),
                "time": 900, "grandPrixId": "test", "circuitId": "test"}
        write(folder / "race.yml", race)
        write(folder / "qualifying-results.yml", rows(NAMES))
        if season == 2026:
            write(folder / "starting-grid-positions.yml", rows(NAMES))
            write(folder / "race-results.yml", rows(NAMES[number % 2:] + NAMES[: number % 2]))
    data.build(source, database)
    return source, database


def upcoming(world, **typed):
    source, database = world
    folder, race = predict.next_race(START - timedelta(hours=1), source)
    return predict.predict_race(folder, race, source=source, database=database, **typed)


def test_start_times_are_read_both_ways():
    assert predict._start({"date": date(2027, 3, 14), "time": 900}) == START
    assert predict._start({"date": date(2027, 3, 14), "time": "05:00"}).hour == 5


def test_uses_the_typed_grid(world):
    prediction = upcoming(world, grid=["bbx", "AAX", "cc", "DDX", "EEX"], pit_lane=["FFX"])
    grid = {row["driver_id"]: row["grid"] for row in prediction["drivers"]}
    assert grid == {"bb": 1, "aa": 2, "cc": 3, "dd": 4, "ee": 5, "ff": None}
    assert prediction["start"] == START.isoformat()
    chances = [row["chance"] for row in prediction["drivers"]]
    assert chances == sorted(chances, reverse=True)


@pytest.mark.parametrize("typed", [{}, {"grid": ["AAX", "AAX"]}, {"grid": ["AAX", "ZZZ"]}])
def test_refuses_a_missing_or_wrong_grid(world, typed):
    with pytest.raises(predict.CannotPredict):
        upcoming(world, **typed)


def test_the_result_of_the_race_is_never_used(world):
    source, database = world
    folder, race = predict._races(source, 2026)[3]
    before = predict.predict_race(folder, race, source=source, database=database)
    write(folder / "race-results.yml", rows(NAMES[::-1]))
    data.build(source, database)
    assert predict.predict_race(folder, race, source=source, database=database) == before


def test_locks_once_and_only_before_the_start(world, tmp_path):
    prediction = upcoming(world, grid=NAMES)
    folder = tmp_path / "predictions"
    with pytest.raises(predict.CannotPredict, match="already started"):
        predict.lock(prediction, START, folder)
    path = predict.lock(prediction, START - timedelta(minutes=1), folder)
    assert all(0 < row["challenger_chance"] < 1 for row in json.loads(path.read_text())["drivers"])
    saved = path.read_text()
    with pytest.raises(predict.CannotPredict, match="already locked"):
        predict.lock(prediction, START - timedelta(minutes=1), folder)
    assert path.read_text() == saved


def test_scorecard_fills_in_after_the_race(world, tmp_path):
    source, database = world
    folder = tmp_path / "predictions"
    empty = scorecard.score(folder, database, source)
    assert empty["totals"] is None and empty["races"] == []
    assert empty["replay"]["season"] == 2026 and empty["replay"]["round"] == 4 and empty["replay"]["finished"]
    path = predict.lock(upcoming(world, grid=NAMES), START - timedelta(minutes=1), folder)
    waiting = scorecard.score(folder, database, source)
    assert waiting["totals"] is None and not waiting["races"][0]["finished"]
    assert waiting["replay"] is None

    with closing(sqlite3.connect(database)) as db, db:
        for n, driver in enumerate(["aa", "bb", "ff"], 1):
            db.execute("INSERT INTO results VALUES (202701, ?, ?, ?, 1)", (driver, n, str(n)))
    done = scorecard.score(folder, database, source)
    assert done["totals"]["races"] == 1
    assert done["totals"]["scores"]["guess"]["right"] == 2
    assert done["totals"]["scores"].keys() == {"model", "challenger", "guess"}

    late = json.loads(path.read_text()) | {"locked_at": START.isoformat()}
    path.write_text(json.dumps(late))
    assert scorecard.score(folder, database, source)["races"] == []


def test_each_contender_is_scored_on_its_own_picks():
    def row(name, grid, chance, challenger):
        return {"driver_id": name, "grid": grid, "chance": chance, "challenger_chance": challenger, "guess_chance": 0.5}

    race = {"drivers": [row("a", 1, 0.9, 0.1), row("b", 2, 0.8, 0.9), row("c", 3, 0.1, 0.8), row("d", 4, 0.7, 0.7)]}
    scorecard._mark(race, {"b", "c", "d"})
    assert {name: score["right"] for name, score in race["scores"].items()} == {"model": 2, "challenger": 3, "guess": 2}
    assert race["scores"]["guess"]["error"] == pytest.approx(0.25)


def test_the_page_gets_the_same_chances_as_a_real_prediction(world, monkeypatch):
    source, database = world
    folder, race = predict._races(source, 2027)[0]
    team = {"entrantId": "x", "constructorId": "team", "drivers": [{"driverId": name} for name in NAMES]}
    write(folder.parents[1] / "entrants.yml", [team])
    monkeypatch.setattr(predict, "next_race", lambda now, source: (folder, race))
    page = playground.playground(database, source)
    order = [driver["driver_id"] for driver in page["drivers"]]
    first = next(driver for driver in page["drivers"] if driver["driver_id"] == "aa")
    assert [race["outcome"] for race in first["latest_races"]] == ["1", "6", "1", "6"]  # Newest first.
    assert first["latest_races"][0] == {
        "season": 2026, "name": "Test Grand Prix", "grid": 1, "outcome": "1", "podium": True,
    }

    real = predict.predict_race(folder, race, grid=order, qualifying=order, source=source, database=database)
    real = {row["driver_id"]: row["chance"] for row in real["drivers"]}
    for place, driver in enumerate(page["drivers"], 1):
        clues = [place, log(place), log(place), log(place), driver["driver_form"], driver["team_form"]]
        total = page["intercept"] + sum(w * clue for w, clue in zip(page["weights"], clues, strict=True))
        assert 1 / (1 + exp(-total)) == pytest.approx(real[driver["driver_id"]], abs=1e-4)


def test_the_game_shows_what_was_known_and_what_happened(world):
    source, database = world
    write(source / "src/data/constructors/team.yml", {"name": "Team"})
    played = games.games(database, source)
    assert played["drivers"]["aa"] == "Aa" and played["teams"] == {"team": "Team"}
    assert [race["id"] for race in played["races"]] == [202602, 202603, 202604]  # Nothing to learn from before.
    # In the first two races, bb finished first and then second.
    bb = next(row for row in played["races"][1]["drivers"] if row[0] == "bb")
    assert bb[:4] == ["bb", "team", 2, 2] and bb[5] == 1
    for race in played["races"]:
        assert sorted(row[5] for row in race["drivers"] if row[5]) == [1, 2, 3]
