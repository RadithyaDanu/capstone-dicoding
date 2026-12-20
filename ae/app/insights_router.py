import logging
import os
from functools import lru_cache
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.insights import InsightRequest, InsightResponse, TTLCache, generate_insight
from app.llm import GeminiClient, LLMClient, LLMError

log = logging.getLogger("firaza.insights.api")
router = APIRouter(tags=["Gen AI"])

PROVIDER = os.getenv("INSIGHTS_PROVIDER", "gemini").lower()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODELS = [m.strip() for m in os.getenv("GEMINI_MODELS", "gemini-3.8-flash,gemini-3.5-flash-lite").split(",") if m.strip()]
LLM_TIMEOUT = float(os.getenv("LLM_TIMEOUT_SECONDS", "30"))
cache = TTLCache(ttl=float(os.getenv("INSIGHT_CACHE_TTL", "3600")))


@lru_cache(maxsize=1)
def _client() -> Optional[LLMClient]:
    if PROVIDER != "gemini" or not GEMINI_API_KEY:
        return None
    return GeminiClient(GEMINI_API_KEY, GEMINI_MODELS, timeout_s=LLM_TIMEOUT)


def get_llm_client() -> Optional[LLMClient]:
    return _client()


@router.post("/insights", response_model=InsightResponse,
             responses={401: {"description": "API key salah"}, 422: {"description": "Input tidak valid"},
                        429: {"description": "Kuota LLM habis (hanya bila fallback_on_error=false)"},
                        502: {"description": "Gemini bermasalah (hanya bila fallback_on_error=false)"}})
def create_insight(payload: InsightRequest,
                   fallback_on_error: bool = Query(True, description="True: bila Gemini gagal, kembalikan ringkasan template "
                                                   "(HTTP 200, lihat `notice`/`llm_error`). False: kembalikan error HTTP."),
                   client: Optional[LLMClient] = Depends(get_llm_client)):
    """Buat ringkasan dan rekomendasi dari data dashboard + hasil klasifikasi.

    Semua angka dihitung oleh server dan diverifikasi pada narasi; narasi dengan angka di luar data ditolak."""
    try:
        return generate_insight(payload, client, cache=cache, provider=PROVIDER, fallback_on_error=fallback_on_error)
    except LLMError as e:
        raise HTTPException(status_code=e.http_status, detail={"error": e.code, "message": e.message})


@router.get("/insights/status")
def insights_status(client: Optional[LLMClient] = Depends(get_llm_client)):
    """Status konfigurasi Gen AI (tanpa membocorkan API key)."""
    return {"provider": PROVIDER, "llm_configured": client is not None, "models": GEMINI_MODELS,
            "cache_ttl_seconds": cache.ttl}
