import json

from podium import baseline, export, games, model, playground, scorecard


def test_saves_a_file_for_each_question(tmp_path, monkeypatch):
    monkeypatch.setattr(baseline, "measure", lambda: {"from": "baseline"})
    monkeypatch.setattr(model, "evaluate", lambda: {"from": "model"})
    monkeypatch.setattr(scorecard, "score", lambda: {"from": "scorecard"})
    monkeypatch.setattr(playground, "playground", lambda: {"from": "playground"})
    monkeypatch.setattr(games, "games", lambda: {"from": "games"})
    export.export(tmp_path / "api")
    for name in ("baseline", "model", "scorecard", "playground", "games"):
        assert json.loads((tmp_path / "api" / f"{name}.json").read_text()) == {"from": name}
