import logging
import os
import secrets
from collections import Counter
from contextlib import asynccontextmanager
from typing import Annotated, Any, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, create_model

from app.model_service import DEFAULT_NUM_BOUND, INT_FIELDS, NUM_BOUNDS, ModelService

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"),
                    format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("firaza.api")

MODEL_PATH = os.getenv("MODEL_PATH", "models/model.joblib")
METADATA_PATH = os.getenv("METADATA_PATH", "models/model_metadata.json")
SAMPLE_PATH = os.getenv("SAMPLE_PATH", "models/sample_input.json")
API_KEY = os.getenv("API_KEY", "")
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
MAX_BATCH = int(os.getenv("MAX_BATCH", "5000"))
API_VERSION = "1.0.0"

# model & skema
service = ModelService(MODEL_PATH, METADATA_PATH, SAMPLE_PATH)


def _build_input_model(svc: ModelService) -> type[BaseModel]:
    fields: dict[str, Any] = {}
    for name in svc.input_fields:
        if svc.is_categorical(name):
            allowed = svc.allowed_categories.get(name)
            desc = "Kategori" + (f" (dikenal model: {', '.join(allowed)})" if allowed else "")
            fields[name] = (str, Field(..., min_length=1, description=desc))
        else:
            bounds = dict(NUM_BOUNDS.get(name, DEFAULT_NUM_BOUND))
            typ = int if name in INT_FIELDS else float
            fields[name] = (typ, Field(..., allow_inf_nan=False, description="Numerik", **bounds)
                            if typ is float else Field(..., description="Numerik (bilangan bulat)", **bounds))
    example = {k: v for k, v in (svc.sample or {}).items() if k in svc.input_fields}
    cfg = ConfigDict(extra="ignore",
                     json_schema_extra={"examples": [example]} if example else {})
    return create_model("PredictionInput", __config__=cfg, **fields)


PredictionInput = _build_input_model(service)
BatchInput = create_model(
    "BatchPredictionInput",
    records=(list[PredictionInput], Field(..., min_length=1, max_length=MAX_BATCH,
                                          description=f"1 sampai {MAX_BATCH} record")),
)


class PredictionResult(BaseModel):
    label: str = Field(..., description="Kelas prediksi: High / Medium / Low")
    confidence: float = Field(..., description="Probabilitas kelas terpilih (0-1)")
    probabilities: dict[str, float] = Field(..., description="Probabilitas tiap kelas")
    warnings: list[str] = Field(default_factory=list, description="Catatan non-fatal, mis. kategori baru")


class BatchResponse(BaseModel):
    model_name: str
    count: int
    summary: dict[str, int] = Field(..., description="Jumlah record per label")
    results: list[PredictionResult] = Field(..., description="Urutan sama dengan input")


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_name: str
    scenario: str
    api_version: str


class ErrorResponse(BaseModel):
    detail: Any


# auth
def require_api_key(x_api_key: Annotated[Optional[str], Header(description="Wajib bila API_KEY diset di server")] = None):
    if API_KEY and not (x_api_key and secrets.compare_digest(x_api_key, API_KEY)):
        raise HTTPException(status_code=401, detail="API key tidak valid atau tidak ada (header X-API-Key)")


# app
@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("API siap | model=%s | skenario=%s", service.model_name, service.scenario)
    yield


app = FastAPI(
    title="Firaza Model API",
    version=API_VERSION,
    description=(
        "Klasifikasi performa konten TikTok Shop (**High / Medium / Low**) untuk UMKM Firaza.\n\n"
        "Backend mengirim kolom mentah dari laporan; fitur turunan (mis. `views_per_follower`) dihitung di sini. "
        "Semua field wajib & tidak boleh null; nilai tidak valid ditolak dengan **HTTP 422**."
    ),
    lifespan=lifespan,
)
if CORS_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    """422 ringkas: hanya lokasi, pesan, dan tipe error. `input` sengaja tidak diulang
    (bisa berisi NaN/Inf yang tidak bisa diserialisasi JSON, atau payload besar)."""
    detail = [{"loc": list(e["loc"]), "msg": e["msg"], "type": e["type"]} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    log.exception("Kesalahan tak terduga: %s", exc)
    return JSONResponse(status_code=500, content={"detail": "Terjadi kesalahan internal pada layanan model"})


from app.insights_router import router as insights_router

app.include_router(insights_router, dependencies=[Depends(require_api_key)])


@app.get("/health", response_model=HealthResponse, tags=["System"])
def health():
    return HealthResponse(status="ok", model_loaded=True, model_name=service.model_name,
                          scenario=service.scenario, api_version=API_VERSION)


@app.get("/model/info", tags=["System"], dependencies=[Depends(require_api_key)])
def model_info():
    """Fitur yang dibutuhkan, label, kategori yang dikenal model, dan metrik uji."""
    return service.info()


@app.post("/predict", response_model=PredictionResult, tags=["Prediction"],
          responses={401: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
          dependencies=[Depends(require_api_key)])
def predict(payload: PredictionInput):
    """Klasifikasikan **satu** konten."""
    return service.predict([payload.model_dump()])[0]


@app.post("/predict/batch", response_model=BatchResponse, tags=["Prediction"],
          responses={401: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
          dependencies=[Depends(require_api_key)])
def predict_batch(payload: BatchInput):
    """Klasifikasikan **banyak** konten sekaligus. Jika satu record tidak valid, seluruh request ditolak (422)
    dan `detail[].loc` menunjukkan indeks record yang bermasalah."""
    records = [r.model_dump() for r in payload.records]
    results = service.predict(records)
    counts = Counter(r["label"] for r in results)
    return BatchResponse(model_name=service.model_name, count=len(results),
                         summary={lab: counts.get(lab, 0) for lab in service.labels}, results=results)
