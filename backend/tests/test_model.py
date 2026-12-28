import json
import sqlite3

import numpy as np
import pytest
from fastapi.testclient import TestClient

from podium import data, model
from podium.api import app


@pytest.fixture
def database(tmp_path):
    """Three seasons of four races with eight drivers. The podium moves around a little."""
    path = tmp_path / "podium.db"
    db = sqlite3.connect(path)
    db.executescript(data.SCHEMA)
    for index in range(12):
        season, number = 2012 + index // 4, index % 4 + 1
        db.execute("INSERT INTO races VALUES (?, ?, ?, '', 'test', 'test')", (index, season, number))
        for grid in range(1, 9):
            finish = (grid - 1 + index % 3) % 8 + 1
            db.execute(
                "INSERT INTO pre_race VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)",
                (index, f"d{grid}", f"t{(grid + 1) // 2}", grid, grid, grid),
            )
            db.execute("INSERT INTO results VALUES (?, ?, ?, ?, ?)", (index, f"d{grid}", finish, str(finish), finish <= 3))
    db.commit()
    db.close()
    return path


def chances(database):
    return [p["model"] for p in model.predict(model.load_races(database), 2014)]


def test_a_prediction_never_uses_its_own_or_a_later_result(database):
    before = chances(database)
    db = sqlite3.connect(database)
    db.execute("UPDATE results SET podium = 1 - podium WHERE race_id >= 9")  # The second 2014 race on.
    db.commit()
    after = chances(database)
    assert len(before) == 4
    np.testing.assert_array_equal(before[0], after[0])
    np.testing.assert_array_equal(before[1], after[1])
    assert not np.array_equal(before[2], after[2])  # The third race may learn from the second.


def test_scores_only_the_test_seasons(database):
    scores = model.evaluate(database, 2014)
    assert [row["season"] for row in scores["seasons"]] == [2014]
    assert scores["overall"]["races"] == 4
    assert (scores["learned_from"], scores["examples"]) == (12, 96)
    assert sum(group["count"] for group in scores["calibration"]) == 4 * 8
    assert all(group["low"] <= group["said"] <= group["high"] for group in scores["calibration"])
    # Of the first three on the grid, 1, 3, 2 and 1 reach the podium in these four races.
    assert scores["overall"]["guess_hit_rate"] == pytest.approx(7 / 12)


def test_api(tmp_path, monkeypatch):
    monkeypatch.setattr(model, "SCORES", tmp_path / "scores.json")
    client = TestClient(app)
    assert client.get("/api/model").status_code == 503
    model.SCORES.write_text(json.dumps({"overall": {}, "seasons": []}))
    assert client.get("/api/model").json() == {"overall": {}, "seasons": []}


def test_the_challenger_shares_out_three_places_without_peeking(database):
    before = model.challenge(model.load_races(database, (2014, 4)))
    assert before.sum() == pytest.approx(3)
    db = sqlite3.connect(database)
    db.execute("UPDATE results SET podium = 1 - podium, finish_position = 9 - finish_position WHERE race_id >= 10")
    db.commit()
    np.testing.assert_array_equal(model.challenge(model.load_races(database, (2014, 4))), before)
