import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.insights import InsightRequest, generate_insight
from app.llm import GeminiClient, LLMError 

key = os.getenv("GEMINI_API_KEY", "")
models = [m.strip() for m in os.getenv("GEMINI_MODELS", "gemini-3.8-flash,gemini-3.5-flash-lite").split(",") if m.strip()]
req = InsightRequest.model_validate(json.loads((Path(__file__).parent.parent / "sample_payloads" / "insights_request.json").read_text()))
try:
    res = generate_insight(req, GeminiClient(key, models), fallback_on_error=False)
except LLMError as e:
    sys.exit(f"GAGAL [{e.code}] {e.message}")

print(f"source={res.source} model={res.model} validasi={res.validation.model_dump()}\n")
print("RINGKASAN:\n", res.summary, "\n\nTEMUAN:")
for f in res.key_findings:
    print(f" - {f.text}  {f.fact_ids}")
print("\nREKOMENDASI:")
for r in res.recommendations:
    print(f" - [{r.priority}] {r.action}\n     alasan: {r.rationale}  {r.fact_ids}")
print("\nCATATAN:", res.caveats)
if res.source != "gemini" or not res.validation.passed:
    sys.exit("PERINGATAN: narasi bukan dari Gemini / tidak lolos validasi angka (lihat ungrounded_numbers di atas)")
print("\nOK: Gemini bekerja dan semua angka terverifikasi.")
