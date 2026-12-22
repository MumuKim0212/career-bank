"""The real LangChain Gemini client against a local stand-in for the Gemini API: no key and no network needed."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from app.llm import model, runner
from app.llm.prompts import Decomposed, Verified, decompose_prompt, verify_prompt


@pytest.fixture
def gemini(monkeypatch):
    state = {"status": 200, "text": "{}", "requests": []}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            state["requests"].append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            part = {"content": {"role": "model", "parts": [{"text": state["text"]}]}, "finishReason": "STOP"}
            ok = state["status"] == 200
            body = {"candidates": [part]} if ok else {"error": {"code": state["status"], "message": "no", "status": "X"}}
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
    real = model.ChatGoogleGenerativeAI
    base = f"http://127.0.0.1:{server.server_port}"
    monkeypatch.setattr(model, "ChatGoogleGenerativeAI", lambda **kw: real(**{**kw, "google_api_key": "test", "base_url": base}))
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


@pytest.mark.parametrize(("status", "calls"), [(401, 1), (429, 3), (503, 3)])
def test_only_transient_api_errors_are_retried(gemini, status, calls):
    gemini["status"] = status

    def call():
        model.get_model().invoke("hi")

    with pytest.raises(Exception, match=str(status)):
        runner.run_with_retry(call, call)
    assert len(gemini["requests"]) == calls
