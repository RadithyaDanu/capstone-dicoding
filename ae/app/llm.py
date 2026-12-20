import logging
from typing import Any, Protocol

log = logging.getLogger("firaza.llm")


class LLMError(Exception):
    """Error LLM yang sudah dipetakan: `code` stabil untuk frontend, `message` ramah pengguna."""

    def __init__(self, code: str, message: str, http_status: int = 502):
        super().__init__(message)
        self.code, self.message, self.http_status = code, message, http_status

    def as_dict(self) -> dict[str, str]:
        return {"code": self.code, "message": self.message}


class LLMClient(Protocol):
    def generate(self, system: str, user: str, json_schema: dict[str, Any]) -> tuple[str, str]: ...


MSG = {
    "not_configured": "Layanan AI belum dikonfigurasi di server (GEMINI_API_KEY kosong).",
    "quota_exceeded": "Kuota Gemini API sedang habis atau terlalu banyak permintaan. Coba lagi beberapa menit lagi.",
    "auth_error": "API key Gemini tidak valid atau tidak punya akses. Hubungi admin layanan.",
    "model_unavailable": "Model Gemini yang dikonfigurasi tidak tersedia. Hubungi admin layanan.",
    "timeout": "Layanan Gemini terlalu lama merespons. Coba lagi.",
    "llm_unavailable": "Layanan Gemini sedang tidak tersedia. Coba lagi nanti.",
    "bad_request": "Permintaan ke Gemini ditolak (format tidak diterima).",
    "empty_response": "Gemini tidak mengembalikan jawaban (kemungkinan diblokir oleh filter keamanan).",
    "llm_error": "Terjadi kesalahan saat menghubungi Gemini.",
}
STATUS = {"not_configured": 503, "quota_exceeded": 429, "auth_error": 502, "model_unavailable": 502, "timeout": 504,
          "llm_unavailable": 503, "bad_request": 502, "empty_response": 502, "llm_error": 502}


def make_error(code: str) -> LLMError:
    return LLMError(code, MSG[code], STATUS[code])


def map_exception(exc: Exception) -> LLMError:
    """Petakan exception SDK/HTTP ke LLMError. Pesan asli SDK hanya masuk log (bisa memuat detail sensitif)."""
    status = getattr(exc, "code", None)
    text = str(exc).lower()
    name = type(exc).__name__.lower()
    if "timeout" in name or "timed out" in text:
        return make_error("timeout")
    if any(t in name for t in ("connect", "proxy", "network")) or "connection" in text:
        return make_error("llm_unavailable")
    if status == 429 or "resource_exhausted" in text or "quota" in text:
        return make_error("quota_exceeded")
    if status in (401, 403) or "api key not valid" in text or "permission_denied" in text:
        return make_error("auth_error")
    if status == 404 or "not found" in text and "model" in text:
        return make_error("model_unavailable")
    if isinstance(status, int) and status >= 500:
        return make_error("llm_unavailable")
    if status == 400:
        return make_error("auth_error" if "api key" in text else "bad_request")
    return make_error("llm_error")


class GeminiClient:
    """Mencoba daftar model berurutan; lanjut ke model berikutnya bila kuota habis (429) atau model tidak ada (404)."""

    def __init__(self, api_key: str, models: list[str], timeout_s: float = 30.0,
                 temperature: float = 0.2, max_output_tokens: int = 2048):
        if not api_key:
            raise make_error("not_configured")
        from google import genai

        self._types = __import__("google.genai.types", fromlist=["types"])
        self._client = genai.Client(api_key=api_key)
        self.models = [m for m in models if m]
        self.timeout_s, self.temperature, self.max_output_tokens = timeout_s, temperature, max_output_tokens

    def generate(self, system: str, user: str, json_schema: dict[str, Any]) -> tuple[str, str]:
        t = self._types
        config = t.GenerateContentConfig(
            system_instruction=system, temperature=self.temperature, max_output_tokens=self.max_output_tokens,
            response_mime_type="application/json", response_json_schema=json_schema,
            http_options=t.HttpOptions(timeout=int(self.timeout_s * 1000)),
        )
        last: LLMError | None = None
        for model in self.models:
            try:
                resp = self._client.models.generate_content(model=model, contents=user, config=config)
            except Exception as exc:
                err = map_exception(exc)
                log.warning("Gemini gagal (model=%s, kode=%s): %s: %s", model, err.code, type(exc).__name__, str(exc)[:300])
                last = err
                if err.code in ("quota_exceeded", "model_unavailable"):
                    continue
                raise err from exc
            text = (getattr(resp, "text", None) or "").strip()
            if not text:
                last = make_error("empty_response")
                continue
            return text, model
        raise last or make_error("llm_error")
