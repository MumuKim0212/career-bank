from sqlalchemy import select, text

from app.config import settings
from app.models import Experience, FieldProvenance, NumericClaim, User
from tests.conftest import sign_in


def make_experience(client, **extra):
    res = client.post("/api/experiences", json={"title": "주문 API 개선", **extra})
    assert res.status_code == 201, res.text
    return res.json()


def test_experience_crud_and_validation(client, db):
    sign_in(client, db)
    assert client.post("/api/experiences", json={"title": "  "}).status_code == 422
    assert client.post("/api/experiences", json={"title": "x", "startMonth": "2024.03"}).status_code == 422
    exp = make_experience(client, startMonth="2024-03", role=" 백엔드 ", actions="")
    assert exp["role"] == "백엔드" and exp["actions"] is None
    assert [e["id"] for e in client.get("/api/experiences").json()] == [exp["id"]]
    assert client.get(f"/api/experiences/{exp['id']}").json()["title"] == "주문 API 개선"
    assert client.delete(f"/api/experiences/{exp['id']}").status_code == 204
    assert client.get(f"/api/experiences/{exp['id']}").status_code == 404


def test_bulk_create_and_export(client, db):
    sign_in(client, db)
    full = {
        "title": "주문 API 개선", "organization": "가상회사", "project": "주문", "startMonth": "2024-03", "endMonth": "2024-06",
        "role": "백엔드", "situation": "느린 조회\n## 원인", "actions": "인덱스 추가", "results": "310ms",
    }  # fmt: skip
    bulk = "/api/experiences/bulk"
    assert client.post(bulk, json={"experiences": [full, {"title": "x", "startMonth": "2024.03"}]}).status_code == 422
    assert client.post(bulk, json={"experiences": []}).status_code == 422
    assert client.get("/api/experiences/export").json() == []  # one bad item: nothing is saved
    assert client.post(bulk, json={"experiences": [full, {"title": "제목만"}]}).status_code == 204
    rows = {e.pop("title"): e for e in client.get("/api/experiences/export").json()}
    assert {"title": "주문 API 개선", **rows["주문 API 개선"]} == {**full, "id": rows["주문 API 개선"]["id"]}
    assert rows["제목만"]["role"] is None

    client.cookies.clear()
    assert client.get("/api/experiences/export").status_code == 401
    assert client.post(bulk, json={"experiences": [full]}).status_code == 401
    sign_in(client, db, "b@example.com")
    assert client.get("/api/experiences/export").json() == []


def test_users_cannot_see_or_change_each_others_data(client, db):
    sign_in(client, db, "a@example.com")
    exp = make_experience(client)
    story = client.post(f"/api/experiences/{exp['id']}/stories", json={"angle": "협업"}).json()

    client.cookies.clear()
    sign_in(client, db, "b@example.com")
    assert client.get("/api/experiences").json() == []
    assert client.get(f"/api/experiences/{exp['id']}").status_code == 404
    assert client.put(f"/api/experiences/{exp['id']}", json={"title": "해킹"}).status_code == 404
    assert client.delete(f"/api/experiences/{exp['id']}").status_code == 204  # silently a no-op, like the Next.js action
    assert client.get(f"/api/stories/{story['id']}").status_code == 404
    assert client.post(f"/api/experiences/{exp['id']}/stories", json={"angle": "x"}).status_code == 404
    assert db.get(Experience, exp["id"]) is not None


def test_editing_an_ai_field_drops_its_provenance_and_claims_and_confirm_keeps_them(client, db):
    sign_in(client, db)
    exp = make_experience(client, role="백엔드 리드", results="지연 30% 감소")
    for f in ("role", "results"):
        db.add(FieldProvenance(experience_id=exp["id"], field=f, model="m", prompt_version="v"))
    db.add(NumericClaim(experience_id=exp["id"], field="results", claim="30%"))
    db.commit()

    res = client.put(
        f"/api/experiences/{exp['id']}",
        json={"title": exp["title"], "role": "백엔드 개발", "results": "지연 30% 감소", "confirm": ["results"]},
    )
    assert res.status_code == 200
    prov = {p["field"]: p["confirmedAt"] for p in res.json()["provenance"]}
    assert list(prov) == ["results"] and prov["results"] is not None  # role edited -> dropped, results confirmed
    assert db.scalar(select(NumericClaim)) is not None  # results was not edited

    def save(results):
        client.put(f"/api/experiences/{exp['id']}", json={"title": exp["title"], "role": "백엔드 개발", "results": results})
        db.expire_all()
        return [c["sentence"] for c in client.get("/api/claims").json()]

    # Rewording does not confirm a number, and "130%" is another one. The claim goes once its number is gone.
    assert save("지연 130% 증가. 지연을 30% 줄임") == ["지연을 30% 줄임"]
    story = client.post(f"/api/experiences/{exp['id']}/stories", json={"angle": "협업", "results": "30% 줄임"}).json()
    assert save("지연 절반") == [""]  # still in a story
    client.delete(f"/api/stories/{story['id']}")
    assert save("지연 130%") == []


def test_tags(client, db):
    sign_in(client, db)
    exp = make_experience(client)
    url = f"/api/experiences/{exp['id']}/tags"
    tags = client.put(url, json={"add": "nodejs, 성능 개선, Node.js"}).json()["tags"]
    assert {(t["name"], t["kind"]) for t in tags} == {("Node.js", "tech"), ("성능 개선", "free")}
    tags = client.put(url, json={"important": ["Node.js"], "remove": ["성능 개선"]}).json()["tags"]
    assert [(t["name"], t["important"]) for t in tags] == [("Node.js", True)]
    assert client.get("/api/experiences/tags").json() == [{"experienceId": exp["id"], "name": "Node.js"}]


def test_stories(client, db):
    sign_in(client, db)
    exp = make_experience(client)
    story = client.post(f"/api/experiences/{exp['id']}/stories", json={"angle": " 협업 ", "actions": ""}).json()
    assert story["angle"] == "협업" and story["actions"] is None
    assert (
        client.put(f"/api/stories/{story['id']}", json={"angle": "협업", "actions": "리뷰 문화 도입"}).json()["actions"]
        == "리뷰 문화 도입"
    )
    assert len(client.get(f"/api/experiences/{exp['id']}/stories").json()) == 1
    assert client.post(f"/api/experiences/{exp['id']}/stories", json={"angle": ""}).status_code == 422
    assert client.delete(f"/api/stories/{story['id']}").status_code == 204
    assert client.get(f"/api/stories/{story['id']}").status_code == 404


def test_claims(client, db):
    sign_in(client, db)
    exp = make_experience(client, actions="30% 목표", results="28%에서 30%로, 130명 중 5명이 3배")
    story = client.post(f"/api/experiences/{exp['id']}/stories", json={"angle": "성과", "actions": "30%로 개선"}).json()
    db.add_all([NumericClaim(experience_id=exp["id"], field="results", claim=c) for c in ("28%", "30%", "5명", "3배")])
    db.commit()
    ids = {c["claim"]: c["id"] for c in client.get("/api/claims").json()}
    answers = [
        {"id": ids["28%"], "status": "exact_value", "exactValue": "25%"},
        {"id": ids["30%"], "status": "exact_value", "exactValue": "28%"},
        {"id": ids["5명"], "status": "correct", "exactValue": "ignored"},
        {"id": ids["3배"], "status": "exact_value"},  # no value -> skipped
    ]
    mine = client.cookies.get(settings.session_cookie)
    client.cookies.clear()
    sign_in(client, db, "b@example.com")
    assert client.put("/api/claims", json=answers).status_code == 204  # someone else's claims: nothing changes
    client.cookies.clear()
    client.cookies.set(settings.session_cookie, mine)
    assert {c["status"] for c in client.get("/api/claims").json()} == {"unconfirmed"}

    assert client.put("/api/claims", json=answers).status_code == 204
    got = {c["claim"]: (c["status"], c["exactValue"]) for c in client.get("/api/claims").json()}
    assert got == {"5명": ("correct", None), "3배": ("unconfirmed", None)}
    # Exact values are in the text now. Other fields keep their number: only the claim's own field had it unconfirmed.
    after = client.get(f"/api/experiences/{exp['id']}").json()
    assert (after["actions"], after["results"]) == ("30% 목표", "25%에서 28%로, 130명 중 5명이 3배")
    assert after["updatedAt"] != exp["updatedAt"]
    assert client.get(f"/api/stories/{story['id']}").json()["actions"] == "28%로 개선"
    assert client.put("/api/claims", json=[{"id": ids["5명"], "status": "bogus"}]).status_code == 422


def test_cover_letter_decisions_and_completion(client, db):
    from app.models import CoverLetter

    uid = sign_in(client, db)
    verification = [
        {"text": "응답이 빨라졌습니다.", "grounded": True, "claims": []},
        {"text": "리더십을 발휘했습니다.", "grounded": False, "claims": []},
        {"text": "협업했습니다.", "grounded": False, "claims": []},
    ]
    cover = CoverLetter(
        user_id=uid,
        question="q",
        char_limit=500,
        content="응답이 빨라졌습니다. 리더십을 발휘했습니다. 협업했습니다.",
        verification=verification,
    )
    db.add(cover)
    db.commit()
    url = f"/api/cover-letters/{cover.id}"

    res = client.post(
        f"{url}/decisions",
        json={"decisions": {"0": {"decision": "delete"}, "1": {"decision": "delete"}, "2": {"decision": "evidence"}}},
    )
    body = res.json()
    assert (
        body["content"] == "응답이 빨라졌습니다. 협업했습니다."
    )  # grounded sentence untouched; "evidence" without text is ignored
    assert [v.get("decision") for v in body["verification"]] == [None, "delete", None]

    res = client.post(f"{url}/decisions", json={"decisions": {"2": {"decision": "evidence", "evidence": " 팀 회고 기록 "}}})
    assert res.json()["verification"][2] | {} == {**verification[2], "decision": "evidence", "evidence": "팀 회고 기록"}
    again = client.post(f"{url}/decisions", json={"decisions": {"1": {"decision": "keep"}}}).json()
    assert again["verification"][1]["decision"] == "delete"  # a recorded decision is final

    assert client.put(f"{url}/completed", json={"done": True}).json()["completedAt"] is not None
    assert client.get("/api/cover-letters").json()[0]["completedAt"] is not None
    assert client.put(f"{url}/completed", json={"done": False}).json()["completedAt"] is None
    assert [c["id"] for c in client.get("/api/cover-letters").json()] == [cover.id]


def test_unused_keywords(client, db):
    from app.models import CoverLetter

    uid = sign_in(client, db)
    exps = [make_experience(client, title=t) for t in ("가", "나")]
    for e in exps:
        client.put(f"/api/experiences/{e['id']}/tags", json={"add": "Redis, MySQL, 협업"})
    refs = [{"id": e["id"], "title": e["title"]} for e in exps]

    def unused(selection, content="MySQL 인덱스를 추가했습니다."):
        row = CoverLetter(user_id=uid, question="q", char_limit=500, content=content, selection=selection)
        db.add(row)
        db.commit()
        return client.get(f"/api/cover-letters/{row.id}/unused")

    requirements = {"requirements": ["Redis·MySQL 운영", "Kafka"]}  # Kafka: the user does not have it
    assert unused(requirements).json() == [{"name": "Redis", "experiences": refs, "requirements": ["Redis·MySQL 운영"]}]
    assert unused({"picked": [], "selected": []}).json() == []  # saved before requirements were kept
    assert unused({"requirements": []}).json() == []  # no posting
    assert unused(None).json() == unused(requirements, content=None).json() == []

    url = f"/api/cover-letters/{db.scalar(select(CoverLetter.id))}/unused"
    client.cookies.clear()
    assert client.get(url).status_code == 401
    sign_in(client, db, "b@example.com")
    assert client.get(url).status_code == 404


def test_unused_follows_the_recommendation_to_a_broader_requirement(client, db):
    from app.models import CoverLetter, Story

    uid = sign_in(client, db)
    queue = make_experience(client, title="주문 이벤트 처리")
    other = make_experience(client, title="정산 배치")
    client.put(f"/api/experiences/{queue['id']}/tags", json={"add": "Kafka, MySQL, Docker"})
    client.put(f"/api/experiences/{other['id']}/tags", json={"add": "RabbitMQ"})
    story = Story(user_id=uid, experience_id=queue["id"], angle="장애 대응", actions="재처리")
    db.add(story)
    db.commit()
    reqs = ["메시지 큐 경험", "MySQL 운영"]

    def unused(picks, content="MySQL 인덱스를 추가했습니다."):
        selection = {"requirements": reqs, **({"picks": picks} if picks is not None else {})}
        row = CoverLetter(user_id=uid, question="q", char_limit=500, content=content, selection=selection)
        db.add(row)
        db.commit()
        return [(u["name"], u["requirements"]) for u in client.get(f"/api/cover-letters/{row.id}/unused").json()]

    # Before picks were kept: no tag is named "메시지 큐", and MySQL is in the answer.
    assert unused(None) == []
    # The pick says the Kafka experience supports "메시지 큐 경험": its unused tags are listed (Docker too, since a pick
    # without keywords cannot say which tag), RabbitMQ (another experience) is not.
    both = [("Docker", ["메시지 큐 경험"]), ("Kafka", ["메시지 큐 경험"])]
    assert sorted(unused([{"id": f"E:{queue['id']}", "requirements": ["메시지 큐 경험"]}])) == both
    assert sorted(unused([{"id": f"S:{story.id}", "requirements": ["메시지 큐 경험"]}])) == both
    # A pick that supports nothing, a deleted experience, or a tag the answer already uses lists nothing.
    assert unused([{"id": f"E:{queue['id']}", "requirements": []}]) == []
    assert unused([{"id": "E:gone", "requirements": ["메시지 큐 경험"]}]) == []
    assert unused([{"id": f"E:{queue['id']}", "requirements": ["메시지 큐 경험"]}], "Kafka, MySQL, Docker를 썼습니다.") == []
    # cover-recommend-v6 keeps the keywords the model tied to the requirement: only those are listed.
    narrowed = {"id": f"E:{queue['id']}", "requirements": ["메시지 큐 경험"], "keywords": ["Kafka"]}
    assert unused([narrowed], "Spring으로 만들었습니다.") == [("MySQL", ["MySQL 운영"]), ("Kafka", ["메시지 큐 경험"])]
    assert unused([{**narrowed, "keywords": []}]) == []


def test_delete_account_removes_the_user_and_their_langgraph_threads(client, db):
    uid = sign_in(client, db)
    make_experience(client)
    db.execute(text("create schema if not exists langgraph"))
    for t in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
        db.execute(text(f"create table if not exists langgraph.{t} (thread_id text)"))
        db.execute(text(f"delete from langgraph.{t}"))
        db.execute(
            text(f"insert into langgraph.{t} values (:mine), (:other)"),
            {"mine": f"{uid}:cover:1", "other": "someone-else:cover:1"},
        )
    db.commit()

    assert client.request("DELETE", "/api/me", json={"confirm": False}).status_code == 400
    assert client.request("DELETE", "/api/me", json={"confirm": True}).status_code == 204
    db.expire_all()
    assert db.get(User, uid) is None
    assert db.scalar(select(Experience)) is None  # cascade
    for t in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
        assert db.scalars(text(f"select thread_id from langgraph.{t}")).all() == ["someone-else:cover:1"]
    db.execute(text("drop schema langgraph cascade"))
    db.commit()
