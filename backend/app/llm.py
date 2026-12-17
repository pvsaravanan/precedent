"""Groq chat completions with tool calling, retries and a fallback model (FR-4)."""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from typing import Any, Protocol

from . import config

log = logging.getLogger("precedent.llm")


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: dict


@dataclass
class LLMReply:
    content: str
    tool_calls: list[ToolCall] = field(default_factory=list)
    raw_message: dict = field(default_factory=dict)
    model: str = ""


class LLMError(Exception):
    pass


class ChatModel(Protocol):
    async def chat(self, messages: list[dict], tools: list[dict] | None = None, json_mode: bool = False) -> LLMReply: ...


def strip_think(text: str) -> str:
    return re.sub(r"<think>.*?</think>", "", text or "", flags=re.DOTALL).strip()


class GroqChat:
    def __init__(self) -> None:
        if not config.GROQ_API_KEY:
            raise LLMError("GROQ_API_KEY is not set. Add it to .env (see .env.example).")
        from groq import AsyncGroq

        self.client = AsyncGroq(api_key=config.GROQ_API_KEY)
        self.models = [config.GROQ_MODEL, config.GROQ_FALLBACK_MODEL]

    async def chat(self, messages: list[dict], tools: list[dict] | None = None, json_mode: bool = False) -> LLMReply:
        """Up to 2 retries per model on errors (malformed tool calls included), then the fallback
        model; if tools keep failing, one last attempt without tools."""
        last: Exception | None = None
        attempts = [(m, tools) for m in self.models for _ in range(3 if m == self.models[0] else 2)]
        if tools:
            attempts.append((self.models[0], None))
        for model, use_tools in attempts:
            try:
                kwargs: dict[str, Any] = {"model": model, "messages": messages, "temperature": 0.2,
                                          "max_completion_tokens": 2048}
                if use_tools:
                    kwargs["tools"] = use_tools
                    kwargs["tool_choice"] = "auto"
                if json_mode:
                    kwargs["response_format"] = {"type": "json_object"}
                resp = await self.client.chat.completions.create(**kwargs)
                msg = resp.choices[0].message
                calls = []
                for tc in msg.tool_calls or []:
                    args = json.loads(tc.function.arguments or "{}")  # malformed JSON -> retry
                    if not isinstance(args, dict):
                        raise ValueError("tool arguments are not an object")
                    calls.append(ToolCall(tc.id, tc.function.name, args))
                raw = {"role": "assistant", "content": msg.content or ""}
                if msg.tool_calls:
                    raw["tool_calls"] = [{"id": tc.id, "type": "function",
                                          "function": {"name": tc.function.name, "arguments": tc.function.arguments}}
                                         for tc in msg.tool_calls]
                return LLMReply(strip_think(msg.content or ""), calls, raw, model)
            except Exception as exc:  # groq.BadRequestError (tool_use_failed), rate limits, bad JSON
                last = exc
                log.warning("LLM call failed on %s (tools=%s): %s", model, bool(use_tools), exc)
        raise LLMError(f"LLM failed after retries: {last}")


def parse_json(text: str) -> dict | None:
    text = strip_think(text)
    m = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if not m:
        return None
    try:
        data = json.loads(m.group(0))
        return data if isinstance(data, dict) else None
    except json.JSONDecodeError:
        return None


_model: ChatModel | None = None


def get_model() -> ChatModel:
    global _model
    if _model is None:
        _model = GroqChat()
    return _model


def set_model(model: ChatModel | None) -> None:
    """Used by tests to inject a fake model."""
    global _model
    _model = model
