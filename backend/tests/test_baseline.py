import sqlite3

import pytest
import yaml
from fastapi.testclient import TestClient

from podium import baseline, data
from podium.api import app


def add_race(source, season, number, grid, finish):
    """Writes one race the way F1DB does. grid and finish map a driver to a position or a code."""
    folder = source / "src" / "data" / "seasons" / str(season) / "races" / f"{number:02}-test"
    folder.mkdir(parents=True)
    race = {
        "id": season * 100 + number,
        "round": number,
        "date": f"{season}-03-{number:02}",
        "grandPrixId": "test",
        "circuitId": "test",
    }
    (folder / "race.yml").write_text(yaml.safe_dump(race))
    for name, positions in (("starting-grid-positions", grid), ("race-results", finish)):
        if positions:
            rows = [
                {"driverId": driver, "constructorId": "team", "position": position}
                for driver, position in positions.items()
            ]
            (folder / f"{name}.yml").write_text(yaml.safe_dump(rows))


@pytest.fixture
def database(tmp_path):
    source = tmp_path / "f1db"
    grid = {"a": 1, "b": 2, "c": 3, "d": 4, "e": "PL"}
    add_race(source, 2009, 1, grid, {"d": 1, "e": 2, "a": 3})  # Too old: left out
    add_race(source, 2025, 1, grid, {"c": 1, "a": 2, "b": 3, "d": 4, "e": 5})  # 3 of 3
    add_race(source, 2025, 2, grid, {"d": 1, "e": 2, "a": 3, "b": "DNF", "c": 4})  # 1 of 3
    add_race(source, 2026, 1, grid, {"d": 1, "e": 2, "f": 3, "a": "DSQ", "b": 4})  # 0 of 3, c absent
    add_race(source, 2027, 1, {}, {})  # Still to come
    path = tmp_path / "podium.db"
    data.build(source, path)
    return path


def test_measures_each_season_and_all_races(database):
    measured = baseline.measure(database)
    assert measured["overall"] == {"races": 3, "hit_rate": pytest.approx(4 / 9), "all_three_right": 1}
    assert measured["seasons"] == [
        {"season": 2025, "races": 2, "hit_rate": pytest.approx(4 / 6), "all_three_right": 1},
        {"season": 2026, "races": 1, "hit_rate": 0, "all_three_right": 0},
    ]


def test_codes_are_not_positions(database):
    db = sqlite3.connect(database)
    assert db.execute("SELECT DISTINCT grid_position FROM pre_race WHERE driver_id = 'e'").fetchall() == [(None,)]
    assert db.execute("SELECT finish_position, podium FROM results WHERE outcome = 'DNF'").fetchall() == [(None, 0)]


def test_future_races_are_stored_without_a_result(database):
    db = sqlite3.connect(database)
    assert db.execute("SELECT COUNT(*) FROM races WHERE season = 2027").fetchone() == (1,)
    assert db.execute("SELECT COUNT(*) FROM results WHERE race_id = 202701").fetchone() == (0,)


def test_nothing_from_the_result_is_in_the_pre_race_table(database):
    columns = {row[1] for row in sqlite3.connect(database).execute("PRAGMA table_info(pre_race)")}
    assert columns == {"race_id", "driver_id", "team_id", *data.PRE_RACE_FILES}


def test_api(database, monkeypatch):
    monkeypatch.setattr(data, "DATABASE", database)
    response = TestClient(app).get("/api/baseline")
    assert response.status_code == 200
    assert response.json()["overall"]["races"] == 3


def test_api_without_data(tmp_path, monkeypatch):
    monkeypatch.setattr(data, "DATABASE", tmp_path / "missing.db")
    response = TestClient(app).get("/api/baseline")
    assert response.status_code == 503
    assert "podium.data" in response.json()["detail"]
