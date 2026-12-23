import logging
from time import monotonic

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatResult
from langchain_google_genai import ChatGoogleGenerativeAI
from sqlalchemy import insert

from app.config import settings
from app.db import engine
from app.lib.mask import mask_contacts
from app.llm.runner import error_message
from app.models import AiCall

log = logging.getLogger(__name__)

# Single place that picks the LLM provider. To switch providers, change only this file.
MODEL_NAME = settings.llm_model

# USD per million tokens: input, output (thinking included), cached input. https://aistudio.google.com/docs/pricing, 2026-12-23
PRICES = {"gemini-3.5-flash-lite": (0.30, 2.50, 0.03)}


# Input tokens include the cached ones, which have their own price.
def _cost(model: str, usage: dict) -> float | None:
    if model not in PRICES:
        return None
    input_price, output_price, cached_price = PRICES[model]
    cached = (usage.get("input_token_details") or {}).get("cache_read", 0)
    fresh = usage["input_tokens"] - cached
    return (fresh * input_price + cached * cached_price + usage["output_tokens"] * output_price) / 1_000_000


# Calls outside a graph (evaluation runs) have no thread_id and are not kept. A failed save must not fail the AI step.
def _record(metadata: dict, model: str, started: float, usage: dict | None = None, error: str | None = None) -> None:
    if "thread_id" not in metadata:
        return
    row = {
        "user_id": metadata["thread_id"].split(":")[0],
        "step": metadata["langgraph_node"],
        "model": model,
        "ms": round((monotonic() - started) * 1000),
        "estimated": bool(settings.google_gemini_base_url),
        "error": error,
    }
    if usage:
        tokens = {"input_tokens": usage["input_tokens"], "output_tokens": usage["output_tokens"]}
        row |= {**tokens, "cost_usd": _cost(model, usage)}
    try:
        # Autocommit: one round trip to the database instead of three.
        with engine.execution_options(isolation_level="AUTOCOMMIT").connect() as conn:
            conn.execute(insert(AiCall).values(row))
    except Exception:
        log.exception("ai_call not saved")


# Every LLM call passes here, so contacts are masked and usage is recorded for all prompts.
# Only invoke() is covered: streaming and async skip _generate.
class _MaskedGemini(ChatGoogleGenerativeAI):
    # LangChain passes run_manager only to a signature that names it.
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kwargs) -> ChatResult:
        masked = [m.model_copy(update={"content": mask_contacts(m.content)}) for m in messages]
        metadata, started = (run_manager.metadata if run_manager else {}), monotonic()
        try:
            result = super()._generate(masked, stop=stop, run_manager=run_manager, **kwargs)
        except Exception as e:
            _record(metadata, self.model, started, error=error_message(e))
            raise
        _record(metadata, self.model, started, result.generations[0].message.usage_metadata)
        return result


def get_model() -> BaseChatModel:
    # temperature is ignored by gemini-3.5-flash-lite (fixed sampling), so runs differ; it matters for other models.
    # max_retries=1 means one attempt: runner.py already retries from the last checkpoint.
    return _MaskedGemini(
        model=MODEL_NAME,
        temperature=0,
        google_api_key=settings.google_api_key,
        base_url=settings.google_gemini_base_url or None,
        max_retries=1,
        timeout=60,
    )
