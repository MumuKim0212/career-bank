from langchain_core.language_models.chat_models import BaseChatModel
from langchain_google_genai import ChatGoogleGenerativeAI

from app.config import settings

# Single place that picks the LLM provider. To switch providers, change only this file.
MODEL_NAME = settings.llm_model


def get_model() -> BaseChatModel:
    # temperature is ignored by gemini-3.5-flash-lite (fixed sampling), so runs differ; it matters for other models.
    # max_retries=1 means one attempt: runner.py already retries from the last checkpoint.
    return ChatGoogleGenerativeAI(
        model=MODEL_NAME,
        temperature=0,
        google_api_key=settings.google_api_key,
        base_url=settings.google_gemini_base_url or None,
        max_retries=1,
        timeout=60,
    )
