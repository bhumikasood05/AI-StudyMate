"""Real AI providers. Both use plain HTTPS calls, so no extra SDK is needed."""
import httpx

from .base import LLMError, LLMProvider


class GeminiProvider(LLMProvider):
    name = "gemini"

    def __init__(self, api_key: str, model: str):
        if not api_key:
            raise LLMError("GEMINI_API_KEY is not set.")
        self.api_key, self.model = api_key, model

    def complete(self, system: str, prompt: str, json_mode: bool = False) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2},
        }
        if json_mode:
            body["generationConfig"]["responseMimeType"] = "application/json"
        try:
            resp = httpx.post(url, params={"key": self.api_key}, json=body, timeout=60)
            resp.raise_for_status()
            return resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        except httpx.HTTPStatusError as exc:
            raise LLMError(f"Gemini returned an error ({exc.response.status_code}). Check your API key and quota.")
        except Exception as exc:
            raise LLMError(f"Could not reach Gemini: {exc}")


class GroqProvider(LLMProvider):
    name = "groq"

    def __init__(self, api_key: str, model: str):
        if not api_key:
            raise LLMError("GROQ_API_KEY is not set.")
        self.api_key, self.model = api_key, model

    def complete(self, system: str, prompt: str, json_mode: bool = False) -> str:
        body = {
            "model": self.model,
            "temperature": 0.2,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
        }
        if json_mode:
            body["response_format"] = {"type": "json_object"}
        try:
            resp = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json=body,
                timeout=60,
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"]
        except httpx.HTTPStatusError as exc:
            raise LLMError(f"Groq returned an error ({exc.response.status_code}). Check your API key and quota.")
        except Exception as exc:
            raise LLMError(f"Could not reach Groq: {exc}")
