import json
import logging
from pathlib import Path
from typing import Any, Callable

import joblib
import numpy as np
import pandas as pd

log = logging.getLogger("firaza.model")

DERIVED: dict[str, tuple[tuple[str, ...], Callable[[pd.DataFrame], pd.Series]]] = {
    "views_per_follower": (("video_views", "creator_followers"),
                           lambda d: d["video_views"] / d["creator_followers"].clip(lower=1)),
}

INT_FIELDS = {"month", "day_of_week", "affiliate_flag", "creator_followers", "campaign_spend_idr",
              "video_length_seconds", "video_views", "product_views", "product_clicks"}
NUM_BOUNDS: dict[str, dict[str, float]] = {
    "month": {"ge": 1, "le": 12},
    "day_of_week": {"ge": 0, "le": 6},
    "affiliate_flag": {"ge": 0, "le": 1},
    "hook_first_3_seconds_score": {"ge": 0, "le": 100},
    "average_watch_percentage": {"ge": 0, "le": 100},
    "engagement_rate": {"ge": 0, "le": 100},
    "video_length_seconds": {"ge": 1, "le": 600},
}
DEFAULT_NUM_BOUND = {"ge": 0}


class ModelService:
    def __init__(self, model_path: str | Path, metadata_path: str | Path | None = None,
                 sample_path: str | Path | None = None):
        model_path = Path(model_path)
        if not model_path.exists():
            raise FileNotFoundError(f"File model tidak ditemukan: {model_path}")
        bundle: dict[str, Any] = joblib.load(model_path)
        for key in ("pipeline", "labels", "features"):
            if key not in bundle:
                raise ValueError(f"Bundle model tidak valid: kunci '{key}' tidak ada")

        self.pipeline = bundle["pipeline"]
        self.labels: list[str] = list(bundle["labels"])
        self.features: list[str] = list(bundle["features"])
        self.cat_features: list[str] = list(bundle.get("cat_features", []))
        self.num_features: list[str] = list(bundle.get("num_features", []))
        self.model_name: str = bundle.get("model_name", "unknown")
        self.scenario: str = bundle.get("scenario", "unknown")
        self.model_path = model_path

        self.metadata: dict[str, Any] = {}
        if metadata_path and Path(metadata_path).exists():
            self.metadata = json.loads(Path(metadata_path).read_text())
        self.sample: dict[str, Any] | None = None
        if sample_path and Path(sample_path).exists():
            rows = json.loads(Path(sample_path).read_text())
            self.sample = rows[0] if rows else None

        needed: list[str] = [f for f in self.features if f not in DERIVED]
        for f in self.features:
            if f in DERIVED:
                needed += [c for c in DERIVED[f][0] if c not in needed]
        self.input_fields: list[str] = needed
        self.derived_features = [f for f in self.features if f in DERIVED]
        self.allowed_categories = self._read_categories()
        log.info("Model dimuat: %s (%s) | %d fitur | input %d kolom",
                 self.model_name, self.scenario, len(self.features), len(self.input_fields))

    # info
    def _read_categories(self) -> dict[str, list[str]]:
        """Ambil daftar kategori yang dikenal model dari OneHotEncoder di pipeline."""
        try:
            ohe = self.pipeline.named_steps["pre"].named_transformers_["cat"].named_steps["ohe"]
            return {c: [str(v) for v in cats] for c, cats in zip(self.cat_features, ohe.categories_)}
        except Exception:
            log.warning("Tidak bisa membaca kategori dari pipeline; pengecekan kategori dinonaktifkan")
            return {}

    def is_categorical(self, field: str) -> bool:
        return field in self.cat_features

    def info(self) -> dict[str, Any]:
        return {
            "model_name": self.model_name,
            "scenario": self.scenario,
            "labels": self.labels,
            "features": self.features,
            "input_fields": self.input_fields,
            "derived_features": self.derived_features,
            "allowed_categories": self.allowed_categories,
            "test_metrics": self.metadata.get("test_metrics"),
            "imbalance_strategy": self.metadata.get("imbalance_strategy"),
            "excluded_leakage_columns": self.metadata.get("excluded_leakage_columns"),
        }

    # inference
    def _frame(self, records: list[dict[str, Any]]) -> pd.DataFrame:
        df = pd.DataFrame(records)[self.input_fields]
        for name in self.derived_features:
            df[name] = DERIVED[name][1](df)
        return df[self.features]

    def unseen_category_warnings(self, record: dict[str, Any]) -> list[str]:
        out = []
        for col, allowed in self.allowed_categories.items():
            if col in record and str(record[col]) not in allowed:
                out.append(f"Nilai '{record[col]}' pada '{col}' belum pernah dilihat model saat training "
                           f"(prediksi tetap dibuat; akurasi bisa berkurang)")
        return out

    def predict(self, records: list[dict[str, Any]]) -> list[dict[str, Any]]:
        proba = self.pipeline.predict_proba(self._frame(records))
        results = []
        for rec, p in zip(records, proba):
            idx = int(np.argmax(p))
            results.append({
                "label": self.labels[idx],
                "confidence": round(float(p[idx]), 4),
                "probabilities": {lab: round(float(v), 4) for lab, v in zip(self.labels, p)},
                "warnings": self.unseen_category_warnings(rec),
            })
        return results
