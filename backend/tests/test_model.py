"""The real LangChain Gemini client against a local stand-in for the Gemini API: no key and no network needed."""

import json
import threading
from functools import partial
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from sqlalchemy import select

from app.llm import model, runner
from app.llm.prompts import Decomposed, Verified, decompose_prompt, verify_prompt
from app.models import AiCall, Source
from tests.conftest import sign_in


@pytest.fixture
def gemini(monkeypatch):
    state = {"status": 200, "text": "{}", "usage": {}, "requests": []}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            state["requests"].append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            part = {"content": {"role": "model", "parts": [{"text": state["text"]}]}, "finishReason": "STOP"}
            ok = state["status"] == 200
            body = (
                {"candidates": [part], "usageMetadata": state["usage"]}
                if ok
                else {"error": {"code": state["status"], "message": "no", "status": "X"}}
            )
            data = json.dumps(body).encode()
            self.send_response(state["status"])
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *_):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(model.settings, "google_api_key", "test")
    stand_in = partial(model._MaskedGemini, base_url=f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setattr(model, "_MaskedGemini", stand_in)
    monkeypatch.setattr(runner.time, "sleep", lambda _: None)
    yield state
    server.shutdown()


def test_structured_output_round_trip(gemini):
    gemini["text"] = json.dumps({"results": [{"id": "s1", "claims": []}]})
    prompt = verify_prompt([{"id": "S1", "text": "원문"}], [{"id": "s1", "text": "문장"}])
    out = model.get_model().with_structured_output(Verified).invoke(prompt)
    assert out.results[0].id == "s1"
    req = gemini["requests"][0]
    # Rules travel as the system instruction, user text as the user turn.
    assert "검증기입니다" in req["systemInstruction"]["parts"][0]["text"]
    assert [c["role"] for c in req["contents"]] == ["user"] and "[검증할 문장]" in req["contents"][0]["parts"][0]["text"]
    assert req["generationConfig"]["responseMimeType"] == "application/json"


def test_schema_sent_to_gemini_has_no_nullable_fields(gemini):
    gemini["text"] = json.dumps({"experiences": []})
    model.get_model().with_structured_output(Decomposed).invoke(decompose_prompt("원문"))
    schema = json.dumps(gemini["requests"][0]["generationConfig"], ensure_ascii=False)
    assert "경험을 한 줄로 부르는 이름" in schema
    assert "null" not in schema


def test_contacts_never_reach_the_api(gemini):
    gemini["text"] = json.dumps({"experiences": []})
    model.get_model().with_structured_output(Decomposed).invoke(decompose_prompt("홍길동 010-1234-5678 a@example.com 주문 API"))
    model.get_model().invoke("010-1234-5678 a@example.com")
    sent = json.dumps(gemini["requests"], ensure_ascii=False)
    assert len(gemini["requests"]) == 2 and "홍길동 (전화번호) (이메일) 주문 API" in sent
    assert "1234" not in sent and "example.com" not in sent


@pytest.mark.parametrize(("status", "calls"), [(401, 1), (429, 3), (503, 3)])
def test_only_transient_api_errors_are_retried(gemini, status, calls):
    gemini["status"] = status

    def call():
        model.get_model().invoke("hi")

    with pytest.raises(Exception, match=str(status)):
        runner.run_with_retry(call, call)
    assert len(gemini["requests"]) == calls


USAGE = {"promptTokenCount": 1000, "cachedContentTokenCount": 400, "candidatesTokenCount": 150, "thoughtsTokenCount": 50}


def run_import(client, db) -> str:
    uid = sign_in(client, db)
    client.post("/api/me/consent")
    client.post("/api/imports", json={"content": "홍길동의 이력"})
    return uid


def test_a_call_inside_a_graph_is_recorded(gemini, client, db):
    gemini |= {"text": json.dumps({"experiences": []}), "usage": {**USAGE, "totalTokenCount": 1200}}
    uid = run_import(client, db)
    row = db.scalars(select(AiCall)).one()
    assert (row.user_id, row.step, row.model, row.error) == (uid, "decompose", "gemini-3.5-flash-lite", None)
    assert (row.input_tokens, row.output_tokens) == (1000, 200)
    assert row.cost_usd == pytest.approx((600 * 0.30 + 400 * 0.03 + 200 * 2.50) / 1_000_000)


def test_failed_calls_are_recorded_without_the_users_text(gemini, client, db):
    gemini["status"] = 429
    run_import(client, db)
    rows = db.scalars(select(AiCall)).all()
    assert len(rows) == 3 and all("429" in r.error and "홍길동" not in r.error for r in rows)
    assert {(r.input_tokens, r.cost_usd) for r in rows} == {(None, None)}


def test_a_call_outside_a_graph_is_not_recorded(gemini, db):
    model.get_model().invoke("hi")
    assert db.scalars(select(AiCall)).all() == []


def test_a_failed_save_does_not_fail_the_ai_step(gemini, client, db, monkeypatch):
    monkeypatch.setattr(model, "insert", lambda _: 1 / 0)
    gemini["text"] = json.dumps({"experiences": []})
    run_import(client, db)
    assert len(gemini["requests"]) == 1 and db.scalar(select(Source.last_error)) is None
    assert db.scalars(select(AiCall)).all() == []


def test_a_model_without_a_known_price_has_no_cost():
    assert model._cost("unknown", {"input_tokens": 1, "output_tokens": 1}) is None


def test_a_model_is_tried_with_structured_output_and_not_recorded(gemini, db):
    gemini["text"] = json.dumps({"answer": 2})
    model.try_model("gemini-3.8-flash")
    assert len(gemini["requests"]) == 1 and db.scalars(select(AiCall)).all() == []
    gemini["status"] = 403
    with pytest.raises(Exception, match="403"):
        model.try_model("gemini-3.8-flash")
