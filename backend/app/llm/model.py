from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatResult
from langchain_google_genai import ChatGoogleGenerativeAI

from app.config import settings
from app.lib.mask import mask_contacts

# Single place that picks the LLM provider. To switch providers, change only this file.
MODEL_NAME = settings.llm_model


# Every LLM call passes here, so contacts are masked for all prompts. Only invoke() is covered: streaming and async skip _generate.
class _MaskedGemini(ChatGoogleGenerativeAI):
    def _generate(self, messages: list[BaseMessage], *args, **kwargs) -> ChatResult:
        masked = [m.model_copy(update={"content": mask_contacts(m.content)}) for m in messages]
        return super()._generate(masked, *args, **kwargs)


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
