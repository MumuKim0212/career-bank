"""Import and cover-letter flows through the API, with a fake model and real Postgres checkpoints."""

import pytest
from langchain_core.exceptions import OutputParserException
from sqlalchemy import select, text

from app.llm import runner
from app.models import CoverLetter, ErrorLog, Experience, ExperienceTag, FieldProvenance, NumericClaim, Source, Story, User
from tests.conftest import sign_in
from tests.fake_llm import install

BLANK = dict.fromkeys(("organization", "project", "startMonth", "endMonth", "role", "situation", "actions", "results"), "")
FULL = {"startMonth": "2024-03", "role": "백엔드", "situation": "느렸다", "actions": "인덱스를 추가했다"}


@pytest.fixture
def llm(monkeypatch):
    return install(monkeypatch)


@pytest.fixture
def user(client, db):
    uid = sign_in(client, db)
    client.post("/api/me/consent")
    return uid


def draft(**fields):
    return {**BLANK, "title": "주문 API 개선", "keywords": [], **fields}


def start(client, content="주문 API를 개선했다. 응답이 30% 빨라졌다."):
    res = client.post("/api/imports", json={"content": content, "fileName": "cv.pdf"})
    assert res.status_code == 201, res.text
    return f"/api/imports/{res.json()['id']}"


def test_import_asks_for_blanks_then_saves_drafts(client, db, user, llm):
    answer = draft(**{**FULL, "role": ""}, results="응답 40% 개선", keywords=["스프링", "성능 개선"])
    llm.queue("Decomposed", {"experiences": [answer]})
    url = start(client)
    state = client.get(url).json()
    assert state["status"] == "questions"
    assert [(q["key"], q["field"]) for q in state["questions"]] == [("0:role", "role")]
    assert db.scalar(select(Experience)) is None  # nothing is saved before the answers

    assert client.post(f"{url}/answers", json={"answers": {"0:role": " 백엔드 개발 "}}).status_code == 204
    state = client.get(url).json()
    assert state["status"] == "done" and [e["title"] for e in state["experiences"]] == ["주문 API 개선"]
    exp = db.scalar(select(Experience))
    assert (exp.role, exp.start_month, exp.organization) == ("백엔드 개발", "2024-03", None)
    prov = {p.field: p.prompt_version for p in db.scalars(select(FieldProvenance))}
    assert "role" not in prov and prov["results"] == "ingest-v6"  # the user's answer is not an AI draft
    assert [(c.field, c.claim) for c in db.scalars(select(NumericClaim))] == [("results", "40%")]  # not in the source
    assert {(t.name, t.kind) for t in db.scalars(select(ExperienceTag))} == {("Spring", "tech"), ("성능 개선", "free")}
    assert (db.scalar(select(Source.kind)), db.scalar(select(Source.file_name))) == ("resume", "cv.pdf")
    assert db.scalar(select(Source)).content.endswith(
        "[추가 답변]\nQ: '주문 API 개선'에서 맡은 역할은 무엇이었나요?\nA: 백엔드 개발"
    )

    # A repeated submit must not save the experiences twice.
    assert client.post(f"{url}/answers", json={"answers": {}}).status_code == 409
    assert client.post(f"{url}/retry").status_code == 409


def test_import_failure_is_kept_on_the_row_and_retry_recovers(client, db, user, llm):
    quota = RuntimeError("quota")
    quota.code = 429
    llm.queue("Decomposed", *[quota] * 3)
    url = start(client)
    assert client.get(url).json()["status"] == "failed"
    assert db.scalar(select(Source.last_error)) == "quota"
    assert len(llm.calls) == 3

    llm.queue("Decomposed", {"experiences": [draft(**FULL, results="빨라졌다")]})
    assert client.post(f"{url}/retry").status_code == 204
    assert client.get(url).json()["status"] == "done"
    db.expire_all()
    assert db.scalar(select(Source.last_error)) is None
    log = db.scalars(select(ErrorLog)).one()  # the history outlives the retry
    assert (log.user_id, log.kind, log.target_id, log.error) == (user, "import", url.rsplit("/", 1)[1], "quota")


def test_last_error_does_not_keep_model_output(client, db, user, llm):
    llm.queue("Decomposed", *[OutputParserException("Failed to parse from completion {홍길동의 이력}")] * 3)
    start(client)
    assert db.scalar(select(Source.last_error)) == "OutputParserException"
    assert db.scalar(select(ErrorLog.error)) == "OutputParserException"


def test_import_left_over_from_the_nextjs_app(client, db, user, llm):
    done, stuck = Source(user_id=user, kind="resume", content="a"), Source(user_id=user, kind="resume", content="b")
    db.add_all([done, stuck])
    db.flush()
    db.add(Experience(user_id=user, source_id=done.id, title="기존 경험"))
    db.commit()
    assert client.get(f"/api/imports/{done.id}").json()["status"] == "done"
    assert client.post(f"/api/imports/{done.id}/retry").status_code == 409
    # No readable checkpoint: retry starts over from the saved text.
    assert client.get(f"/api/imports/{stuck.id}").json()["status"] == "failed"
    llm.queue("Decomposed", {"experiences": []})
    client.post(f"/api/imports/{stuck.id}/retry")
    assert client.get(f"/api/imports/{stuck.id}").json() == {"status": "done", "questions": [], "experiences": []}


def test_unfinished_imports_are_listed_until_they_are_done(client, db, user, llm):
    llm.queue("Decomposed", {"experiences": [draft(**{**FULL, "role": ""}, results="빨라졌다")]}, *[RuntimeError("down")] * 3)
    llm.queue("Decomposed", {"experiences": []})
    waiting, failed, _empty = start(client), start(client), start(client)

    def listed():
        return [(f"/api/imports/{i['id']}", i["name"], i["status"]) for i in client.get("/api/imports").json()]

    assert listed() == [(failed, "cv.pdf", "failed"), (waiting, "cv.pdf", "questions")]  # done without experiences: not listed
    client.post(f"{waiting}/answers", json={"answers": {"0:role": ""}})
    assert [i[0] for i in listed()] == [failed]
    client.cookies.clear()
    sign_in(client, db, "b@example.com")
    assert listed() == []


def cover_setup(db, uid):
    exp = Experience(
        user_id=uid, title="주문 API 개선", project="주문 2기", role="백엔드", actions="인덱스를 추가했다", results="40% 빨라졌다"
    )
    db.add(exp)
    db.flush()
    db.add_all(NumericClaim(experience_id=exp.id, field=f, claim=c) for f, c in (("results", "40%"), ("project", "2")))
    done = Story(user_id=uid, experience_id=exp.id, angle="협업", actions="리뷰로 40% 빨라졌다", best_for="협업 문항")
    db.add_all([done, Story(user_id=uid, experience_id=exp.id, angle="초안")])
    db.commit()
    return exp


CLAIM = {"text": "인덱스", "type": "기술", "source": "E", "quote": "인덱스를 추가했다", "supported": True}


def test_cover_letter_from_question_to_verified_answer(client, db, user, llm):
    exp = cover_setup(db, user)
    db.add(ExperienceTag(experience_id=exp.id, name="MySQL", kind="tech"))
    db.commit()
    llm.queue("Analyzed", {"requirements": [" DB 튜닝 ", ""]})
    picks = [
        {
            "id": f"[{exp.id}]",
            "reason": "인덱스로 개선함",
            "requirements": ["DB 튜닝", "없는 요구"],
            "keywords": ["MySQL", "Kafka"],
        },
        {"id": "E:unknown", "reason": "x", "requirements": [], "keywords": []},
    ]
    llm.queue("Recommended", {"picks": picks})
    res = client.post("/api/cover-letters", json={"question": " 문제 해결 경험 ", "charLimit": 500, "posting": "DB 튜닝 우대"})
    url = f"/api/cover-letters/{res.json()['id']}"
    pending = client.get(f"{url}/pending").json()
    assert pending["status"] == "choose"
    assert pending["choice"]["picks"] == [
        {
            "id": f"E:{exp.id}",
            "reason": "인덱스로 개선함",
            "requirements": ["DB 튜닝"],
            "keywords": ["MySQL"],  # Kafka is not this experience's tag
            "evidence": "인덱스를 추가했다",
        }
    ]
    assert [o["label"] for o in pending["choice"]["options"]] == ["주문 API 개선", "주문 API 개선 — 협업"]  # no draft story
    candidates = llm.calls[-1][1][1][1]
    assert "결과: (미확인 수치) 빨라졌다" in candidates and "한 일: 리뷰로 (미확인 수치) 빨라졌다" in candidates
    assert "프로젝트: 주문 (미확인 수치)기" in candidates and "40%" not in candidates and "2기" not in candidates

    # Answers cannot be posted while the thread waits for a choice.
    assert client.post(f"{url}/answers", json={"answers": ["x"]}).status_code == 409
    llm.queue("FollowUps", {"questions": ["왜 인덱스였나요?", "어려움은?"]})
    assert client.post(f"{url}/choose", json={"ids": [f"E:{exp.id}", "E:nope"]}).status_code == 204
    assert client.get(f"{url}/pending").json()["questions"] == ["왜 인덱스였나요?", "어려움은?"]

    llm.queue("text", " 인덱스를 추가했습니다. 팀을 이끌었습니다. 많이 배웠습니다. ")
    bad = {**CLAIM, "text": "리더", "source": f"E:{exp.id}", "quote": "팀을 이끌었다"}
    results = [
        {"id": "s1", "claims": [{**CLAIM, "source": f"E:{exp.id}"}]},
        {"id": "s2", "claims": [bad]},
        {"id": "s3", "claims": []},
    ]
    llm.queue("Verified", {"results": results})
    llm.queue("Classified", {"results": [{"id": "s3", "hasFact": False}]})
    assert client.post(f"{url}/answers", json={"answers": ["조회가 많아서"]}).status_code == 204

    cover = client.get(url).json()
    assert client.get(f"{url}/pending").json()["status"] == "done"
    assert [v["grounded"] for v in cover["verification"]] == [True, False, True]
    assert cover["selection"] == {
        "picked": [f"E:{exp.id}"],
        "picks": [{"id": f"E:{exp.id}", "requirements": ["DB 튜닝"], "keywords": ["MySQL"]}],
        "selected": [f"E:{exp.id}"],
        "requirements": ["DB 튜닝"],
    }
    assert cover["followUp"] == [
        {"question": "왜 인덱스였나요?", "answer": "조회가 많아서"},
        {"question": "어려움은?", "answer": ""},
    ]
    generate = next(p for k, p in llm.calls if k == "text")[1][1]
    assert "[A:answers]\n질문: 왜 인덱스였나요?\n답: 조회가 많아서" in generate and "어려움은?" not in generate
    assert "리뷰로" not in generate  # the story was not selected
    row = db.scalar(select(CoverLetter))
    assert row.prompt_version == "cover-generate-v6"
    assert (cover["charLimitUnit"], "[글자수]\n공백 포함 500자 이내\n" in generate) == ("with_spaces", True)


@pytest.mark.parametrize(
    ("limit", "unit", "expected"), [(500, "without_spaces", "공백 제외 500자 이내"), (1001, "bytes", "공백 포함 500자 이내")]
)
def test_limit_unit_reaches_the_prompt(client, db, user, llm, limit, unit, expected):
    exp = cover_setup(db, user)
    llm.queue("Recommended", {"picks": []})
    body = {"question": "q", "charLimit": limit, "charLimitUnit": unit}
    url = f"/api/cover-letters/{client.post('/api/cover-letters', json=body).json()['id']}"
    llm.queue("FollowUps", {"questions": []})
    llm.queue("text", "많이 배웠습니다.")
    llm.queue("Verified", {"results": []})
    client.post(f"{url}/choose", json={"ids": [f"E:{exp.id}"]})
    assert client.get(url).json()["charLimitUnit"] == unit
    assert f"[글자수]\n{expected}\n" in next(p for k, p in llm.calls if k == "text")[1][1]


@pytest.mark.parametrize(
    ("limit", "unit", "ok"),
    [
        (100, "with_spaces", True),
        (5001, "without_spaces", False),
        (199, "bytes", False),
        (10_000, "bytes", True),
        (500, "x", False),
    ],
)
def test_limit_range_depends_on_the_unit(client, user, llm, limit, unit, ok):
    body = {"question": "q", "charLimit": limit, "charLimitUnit": unit}
    assert client.post("/api/cover-letters", json=body).status_code == (201 if ok else 422)


def test_cover_letter_retry_continues_from_the_failed_step(client, db, user, llm):
    exp = cover_setup(db, user)
    llm.queue("Recommended", {"picks": []})
    url = f"/api/cover-letters/{client.post('/api/cover-letters', json={'question': 'q', 'charLimit': 500}).json()['id']}"
    llm.queue("FollowUps", {"questions": []})
    llm.queue("text", *[RuntimeError("down")] * 3)
    client.post(f"{url}/choose", json={"ids": [f"E:{exp.id}"]})
    assert client.get(f"{url}/pending").json()["status"] == "failed"

    llm.queue("text", "많이 배웠습니다.")
    llm.queue("Verified", {"results": []})
    assert client.post(f"{url}/retry").status_code == 204
    assert client.get(url).json()["content"] == "많이 배웠습니다."
    assert llm.kinds() == ["Recommended", "FollowUps", *["text"] * 4, "Verified"]  # earlier steps did not run again


def test_guides_need_a_login_and_are_not_read_as_an_id(client, db):
    assert client.get("/api/cover-letters/guides").status_code == 401
    sign_in(client, db)
    guides = client.get("/api/cover-letters/guides").json()
    assert len(guides) == 6 and set(guides[0]) == {"type", "asks", "flow", "tip", "avoid"}


def test_a_letter_started_without_experiences_can_use_ones_added_later(client, db, user, llm):
    res = client.post("/api/cover-letters", json={"question": "q", "charLimit": 500, "posting": "공고"})
    url = f"/api/cover-letters/{res.json()['id']}"
    pending = client.get(f"{url}/pending").json()
    assert pending["status"] == "choose" and pending["choice"]["options"] == []
    assert llm.calls == []

    exp = cover_setup(db, user)
    db.add_all(FieldProvenance(experience_id=exp.id, field=f, model="m", prompt_version="v") for f in ("role", "results"))
    db.commit()
    options = client.get(f"{url}/pending").json()["choice"]["options"]
    assert [(o["label"], o["drafts"]) for o in options] == [("주문 API 개선", 2), ("주문 API 개선 — 협업", 0)]
    assert client.post(f"{url}/choose", json={"ids": ["E:deleted"]}).status_code == 409
    llm.queue("FollowUps", {"questions": []})
    llm.queue("text", "많이 배웠습니다.")
    llm.queue("Verified", {"results": []})
    assert client.post(f"{url}/choose", json={"ids": [f"E:{exp.id}"]}).status_code == 204
    assert client.get(url).json()["content"] == "많이 배웠습니다."
    assert "인덱스를 추가했다" in next(p for k, p in llm.calls if k == "text")[1][1]


def test_a_deleted_experience_is_not_offered(client, db, user, llm):
    exp = cover_setup(db, user)
    llm.queue("Recommended", {"picks": [{"id": f"E:{exp.id}", "reason": "x", "requirements": [], "keywords": []}]})
    url = f"/api/cover-letters/{client.post('/api/cover-letters', json={'question': 'q', 'charLimit': 500}).json()['id']}"
    client.delete(f"/api/experiences/{exp.id}")
    choice = client.get(f"{url}/pending").json()["choice"]
    assert (choice["picks"], choice["options"]) == ([], [])


def test_llm_endpoints_need_consent_and_ownership(client, db, llm):
    sign_in(client, db, "a@example.com")
    assert client.post("/api/imports", json={"content": "x"}).status_code == 403
    assert client.post("/api/cover-letters", json={"question": "q", "charLimit": 500}).status_code == 403
    client.post("/api/me/consent")
    llm.queue("Decomposed", {"experiences": [draft()]})
    url = start(client)
    cover = f"/api/cover-letters/{client.post('/api/cover-letters', json={'question': 'q', 'charLimit': 500}).json()['id']}"

    client.cookies.clear()
    sign_in(client, db, "b@example.com")
    client.post("/api/me/consent")
    assert client.get(url).status_code == 404
    assert client.post(f"{url}/answers", json={"answers": {}}).status_code == 404
    assert client.get(f"{cover}/pending").status_code == 404
    assert client.post(f"{cover}/choose", json={"ids": ["x"]}).status_code == 404


@pytest.mark.parametrize("body", [{"content": "  "}, {"content": "x" * 50_001}])
def test_import_input_limits(client, user, body):
    assert client.post("/api/imports", json=body).status_code == 422


def test_one_user_runs_three_steps_at_once(client, db, user, llm):
    threads = {f"{user}:ingest:1", f"{user}:ingest:2", f"{user}:cover:3"}
    runner._running.update(threads)
    try:
        for path, body in ("imports", {"content": "이력"}), ("cover-letters", {"question": "q", "charLimit": 500}):
            res = client.post(f"/api/{path}", json=body)
            assert res.status_code == 429 and "3개" in res.json()["detail"]
        assert not db.scalars(select(Source)).all() and not db.scalars(select(CoverLetter)).all()  # nothing saved
        client.cookies.clear()
        sign_in(client, db, "b@example.com")
        client.post("/api/me/consent")
        llm.queue("Decomposed", {"experiences": []})
        start(client)  # another user is not held up
    finally:
        runner._running.difference_update(threads)


def test_running_thread_is_reported_and_cannot_be_started_again(client, db, user, llm):
    llm.queue("Decomposed", {"experiences": [draft()]})
    url = start(client)
    thread = f"{user}:ingest:{url.rsplit('/', 1)[1]}"
    runner._running.add(thread)
    try:
        assert client.get(url).json()["status"] == "running"
        assert client.post(f"{url}/answers", json={"answers": {}}).status_code == 409
        assert client.request("DELETE", "/api/me", json={"confirm": True}).status_code == 409
    finally:
        runner._running.discard(thread)


def test_delete_account_removes_checkpoints(client, db, user, llm):
    llm.queue("Decomposed", {"experiences": [draft()]})
    start(client)
    count = text("select count(*) from langgraph_py.checkpoints where starts_with(thread_id, :p)")
    assert db.scalar(count, {"p": user}) > 0
    assert client.request("DELETE", "/api/me", json={"confirm": True}).status_code == 204
    for table in ("checkpoints", "checkpoint_blobs", "checkpoint_writes"):
        assert db.scalar(text(f"select count(*) from langgraph_py.{table} where starts_with(thread_id, :p)"), {"p": user}) == 0
    assert db.scalar(select(User)) is None
