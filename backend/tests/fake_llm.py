"""Stands in for get_model(): answers are queued per output schema (or "text"), prompts are recorded."""

from types import SimpleNamespace


class FakeModel:
    def __init__(self):
        self.answers: dict[str, list] = {}
        self.calls: list[tuple[str, list]] = []

    def queue(self, kind: str, *answers) -> None:
        self.answers.setdefault(kind, []).extend(answers)

    def _next(self, kind: str, prompt: list):
        self.calls.append((kind, prompt))
        answer = self.answers[kind].pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    def with_structured_output(self, schema):
        def invoke(prompt):
            answer = self._next(schema.__name__, prompt)
            return schema.model_validate(answer)

        return SimpleNamespace(invoke=invoke)

    def invoke(self, prompt):
        return SimpleNamespace(text=self._next("text", prompt))

    def kinds(self) -> list[str]:
        return [k for k, _ in self.calls]


def install(monkeypatch) -> FakeModel:
    from app.llm import cover_letter, ingest, runner, verify

    fake = FakeModel()
    for module in (cover_letter, ingest, verify):
        monkeypatch.setattr(module, "get_model", lambda *_: fake)
    monkeypatch.setattr(runner.time, "sleep", lambda _: None)
    return fake
