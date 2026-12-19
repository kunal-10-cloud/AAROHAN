"""LLMPort: the one seam to a language model. LLM_BACKEND picks the adapter.

- "bedrock": Claude through the Bedrock Converse API (adapters/bedrock.py).
- "templates": no model at all; get_llm() returns None and callers use their deterministic template path.
"""
from typing import Protocol

from aarohan_core.config import settings


class LLMPort(Protocol):
    def converse(self, system: str, messages: list[dict], tools: list[dict]) -> dict:
        """Bedrock Converse shapes: messages/content blocks in, {"stopReason", "output": {"message"}} out."""
        ...


def get_llm() -> LLMPort | None:
    if settings()["LLM_BACKEND"] == "bedrock":
        from aarohan_core.adapters.bedrock import BedrockLLM
        return BedrockLLM()
    return None


def speak(text: str, lang: str) -> str | None:
    """Audio for a reply as a data: URL, or None so the browser's speechSynthesis reads it out."""
    if settings().get("TTS_BACKEND") != "polly":
        return None
    from aarohan_core.adapters.bedrock import synthesize
    try:
        return synthesize(text, lang)
    except Exception:  # voice is best effort; the text reply still goes out
        return None
