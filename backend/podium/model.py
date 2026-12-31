"""The first model: a logistic regression, tested fairly against the simple guess.

Run it with: uv run python -m podium.model

For every race it learns only from earlier races, just as it would have to in real life, and then
gives each driver a chance of a podium.
"""

import json
import sqlite3
from collections import defaultdict, deque
from contextlib import closing
from math import log
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

from podium.data import DATABASE

SCORES = DATABASE.with_name("model_scores.json")
FIRST_TEST_SEASON = 2014  # The seasons before it are only used to learn from.
RECENT_RACES = 5
CHANCE_GROUPS = [0.0, 0.1, 0.3, 0.5, 0.7, 0.9, 1.01]
CLUES = ["grid", "grid (log)", "qualifying (log)", "practice (log)", "driver's recent podiums", "team's recent podiums"]

FINISHED_RACES = """
SELECT season, race_id, driver_id, team_id, grid_position, qualifying_position,
       practice_1_position, practice_2_position, practice_3_position, finish_position, COALESCE(podium, 0)
FROM races
JOIN pre_race USING (race_id)
LEFT JOIN results USING (race_id, driver_id)
WHERE race_id IN (SELECT race_id FROM results) AND (season, round) < (?, ?)
ORDER BY season, round, COALESCE(grid_position, 99), driver_id
"""


def _mean(values, otherwise: float = 0.0) -> float:
    return sum(values) / len(values) if values else otherwise


def load_races(database: Path = DATABASE, before: tuple[int, int] = (9999, 0), upcoming: list[tuple] = ()) -> list[dict]:
    """Every finished race in order, with the clues for each driver (x) and who got a podium (y).

    form holds the extra clues of the challenger: the average finish and grid position of the driver and
    the best finish of the team in the last 5 races, and the driver's podiums in the last 20.

    Races from the season and round in before on are left out. upcoming adds one race at the end that
    has no result yet: a (driver, team, grid, qualifying, practice 1, 2, 3) for each driver in it.
    """
    grouped: dict[int, list[tuple]] = {}
    with closing(sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)) as db:
        for season, race_id, *entry in db.execute(FINISHED_RACES, before):
            grouped.setdefault(race_id, []).append((season, *entry))
    if upcoming:
        grouped[-1] = [(before[0], *entry, None, 0) for entry in upcoming]

    driver_form = defaultdict(lambda: deque(maxlen=RECENT_RACES))
    team_form = defaultdict(lambda: deque(maxlen=RECENT_RACES))
    driver_finishes = defaultdict(lambda: deque(maxlen=RECENT_RACES))
    driver_grids = defaultdict(lambda: deque(maxlen=RECENT_RACES))
    driver_podiums = defaultdict(lambda: deque(maxlen=20))
    team_finishes = defaultdict(lambda: deque(maxlen=RECENT_RACES))
    races = []
    for race_id, entries in grouped.items():
        last = len(entries)
        clues, form, grids = [], [], []
        for _, driver, team, grid, qualifying, *practice, _, _ in entries:
            grid = grid or last  # A start from the pit lane counts as last.
            practice = [position for position in practice if position]
            clues.append([
                grid,
                log(grid),
                log(qualifying or last),
                log(_mean(practice) or grid),
                _mean(driver_form[driver]),
                _mean(team_form[team]),
            ])
            # A driver or team without earlier races starts with a place towards the back.
            form.append([
                _mean(driver_finishes[driver], 15.0),
                _mean(driver_grids[driver], 15.0),
                _mean(team_finishes[team], 12.0),
                _mean(driver_podiums[driver]),
            ])
            grids.append(grid)
        podiums = [entry[-1] for entry in entries]
        races.append({
            "race_id": race_id,
            "season": entries[0][0],
            "drivers": [entry[1] for entry in entries],
            "grid": np.array(grids),
            "x": np.array(clues),
            "form": np.array(form),
            "y": np.array(podiums),
        })

        # Only now, with this race's clues finished, does its result count as recent form.
        by_team = defaultdict(list)
        finishes_by_team = defaultdict(list)
        for (_, driver, team, *_, finish, podium), grid in zip(entries, grids, strict=True):
            finish = finish or last  # Not classified counts as last.
            driver_form[driver].append(podium)
            driver_podiums[driver].append(podium)
            driver_finishes[driver].append(finish)
            driver_grids[driver].append(grid)
            by_team[team].append(podium)
            finishes_by_team[team].append(finish)
        for team, team_podiums in by_team.items():
            team_form[team].append(_mean(team_podiums))
            team_finishes[team].append(min(finishes_by_team[team]))
    return races


def _fit(earlier: list[dict]):
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    return model.fit(np.concatenate([r["x"] for r in earlier]), np.concatenate([r["y"] for r in earlier]))


def _grid_chances(earlier: list[dict], grid: np.ndarray) -> np.ndarray:
    """The simple guess as a chance: how often each grid position reached the podium before."""
    grids = np.concatenate([r["grid"] for r in earlier])
    podiums = np.concatenate([r["y"] for r in earlier])
    return np.array([podiums[grids == g].mean() if (grids == g).any() else 0.0 for g in grid])


def predict_next(races: list[dict]) -> tuple[np.ndarray, np.ndarray]:
    """The model's and the simple guess's chances for the last race, learning only from the others."""
    *earlier, race = races
    return _fit(earlier).predict_proba(race["x"])[:, 1], _grid_chances(earlier, race["grid"])


def _add_up_to_three(chances: np.ndarray) -> np.ndarray:
    """Moves all chances up or down together, because exactly three drivers reach the podium."""
    odds = np.log(chances / (1 - chances))
    low, high = -10.0, 10.0
    for _ in range(50):
        middle = (low + high) / 2
        if (1 / (1 + np.exp(-odds - middle))).sum() > 3:
            high = middle
        else:
            low = middle
    return 1 / (1 + np.exp(-odds - low))


def challenge(races: list[dict]) -> np.ndarray:
    """The challenger's chances for the last race. It is locked next to the model during 2027.

    It is the average of a logistic regression and XGBoost, both with the extra clues in form.
    Do not change it during the season: that would make the comparison unfair.
    """
    *earlier, race = races
    x = np.concatenate([np.hstack([r["x"], r["form"]]) for r in earlier])
    y = np.concatenate([r["y"] for r in earlier])
    logistic = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    trees = XGBClassifier(
        n_estimators=200,
        learning_rate=0.03,
        max_depth=3,
        min_child_weight=5,
        reg_lambda=1,
        subsample=0.8,
        colsample_bytree=0.8,
        # In the order of CLUES and then form: a worse position never raises the chance, and more
        # podiums never lower it.
        monotone_constraints=(-1, -1, -1, -1, 1, 1, -1, -1, -1, 1),
        random_state=0,
        n_jobs=1,
    )
    clues = np.hstack([race["x"], race["form"]])
    return _add_up_to_three(sum(m.fit(x, y).predict_proba(clues)[:, 1] for m in (logistic, trees)) / 2)


def predict(races: list[dict], first_season: int = FIRST_TEST_SEASON) -> list[dict]:
    """Predicts each race from first_season on, learning only from the races before it."""
    predictions = []
    for index, race in enumerate(races):
        if index > 0 and race["season"] >= first_season:  # The very first race has nothing to learn from.
            model, guess = predict_next(races[: index + 1])
            predictions.append({"race": race, "model": model, "guess": guess})
    return predictions


def _summary(predictions: list[dict]) -> dict:
    model_right = guess_right = 0
    for p in predictions:
        y = p["race"]["y"]
        model_right += int(y[np.argsort(-p["model"], kind="stable")[:3]].sum())
        guess_right += int(y[p["race"]["grid"] <= 3].sum())
    y = np.concatenate([p["race"]["y"] for p in predictions])
    error = {name: float(np.mean((np.concatenate([p[name] for p in predictions]) - y) ** 2)) for name in ("model", "guess")}
    return {
        "races": len(predictions),
        "model_hit_rate": model_right / (3 * len(predictions)),
        "guess_hit_rate": guess_right / (3 * len(predictions)),
        # Brier score: the average squared gap between the chance and what happened. Lower is better.
        "model_error": error["model"],
        "guess_error": error["guess"],
    }


def _calibration(predictions: list[dict]) -> list[dict]:
    """Whether the chances can be trusted: what the model said, next to how often it happened."""
    said = np.concatenate([p["model"] for p in predictions])
    happened = np.concatenate([p["race"]["y"] for p in predictions])
    groups = []
    for low, high in zip(CHANCE_GROUPS, CHANCE_GROUPS[1:], strict=False):
        inside = (said >= low) & (said < high)
        if inside.any():
            groups.append({
                "low": low,
                "high": min(high, 1.0),
                "count": int(inside.sum()),
                "said": float(said[inside].mean()),
                "happened": float(happened[inside].mean()),
            })
    return groups


def evaluate(database: Path = DATABASE, first_season: int = FIRST_TEST_SEASON) -> dict:
    races = load_races(database)
    predictions = predict(races, first_season)
    if not predictions:
        raise ValueError("There are no races to test on")
    seasons = sorted({p["race"]["season"] for p in predictions})
    return {
        # One example is one driver in one race.
        "examples": sum(len(race["y"]) for race in races),
        "learned_from": len(races),
        "calibration": _calibration(predictions),
        "overall": _summary(predictions),
        "seasons": [
            {"season": season, **_summary([p for p in predictions if p["race"]["season"] == season])}
            for season in seasons
        ],
    }


if __name__ == "__main__":
    scores = evaluate()
    SCORES.write_text(json.dumps(scores, indent=2))
    print("Season  Races  Model right  Guess right  Model error  Guess error")
    for row in [*scores["seasons"], {"season": "All", **scores["overall"]}]:
        print(
            f"{row['season']:<6}  {row['races']:>5}  {row['model_hit_rate']:>11.1%}  {row['guess_hit_rate']:>11.1%}"
            f"  {row['model_error']:>11.4f}  {row['guess_error']:>11.4f}"
        )
