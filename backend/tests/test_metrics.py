from app.metrics import PER_USER, summarize
from tests.conftest import sign_in


def test_summarize_rates():
    rows = [
        {"completed": 1, "flagged": 4, "decided": 2, "accepted": 1, "asked": 3, "answered": 1},
        {"completed": 0, "flagged": 0, "decided": 0, "accepted": 0, "asked": 0, "answered": 0},
    ]
    selections = [{"picked": ["E:1", "S:2"], "selected": ["S:2"]}, {"picked": ["E:3"], "selected": ["E:3"]}]
    assert summarize(rows, selections, {"S:2"}) == {
        "users": 2, "usersWithCompleted": 1, "completedLetters": 1, "flaggedSentences": 4, "decided": 2,
        "acceptanceRate": 0.5, "pickHitRate": 0.67, "bestForPickHitRate": 1.0, "followUpAnswerRate": 0.33,
    }  # fmt: skip


def test_summarize_without_data_gives_none():
    assert summarize([], [], set())["pickHitRate"] is None


def test_per_user_query_runs(client, db):
    sign_in(client, db)
    rows = db.execute(PER_USER).mappings().all()
    assert len(rows) == 1 and rows[0]["experiences"] == 0 and rows[0]["flagged"] == 0
