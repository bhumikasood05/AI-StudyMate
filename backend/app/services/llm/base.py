"""The contract every AI provider must follow.

To add a new provider (OpenAI, Claude, Ollama...), create a class with a
`complete()` method and register it in `factory.py`. Nothing else changes.
"""
from abc import ABC, abstractmethod


class LLMError(Exception):
    """Raised when the AI provider fails (bad key, network, rate limit...)."""


class LLMProvider(ABC):
    name = "base"

    @abstractmethod
    def complete(self, system: str, prompt: str, json_mode: bool = False) -> str:
        """Send a prompt and return the model's text reply."""
