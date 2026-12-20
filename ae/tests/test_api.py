"""Tes API. Payload dibangun dari /model/info + models/sample_input.json, sehingga tes valid untuk model apa pun.

Jalankan:  pytest -q
Model lain: MODEL_PATH=... METADATA_PATH=... SAMPLE_PATH=... pytest -q
"""
import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app, service

client = TestClient(app)
SAMPLE_PATH = Path(os.getenv("SAMPLE_PATH", "models/sample_input.json"))


@pytest.fixture(scope="module")
def sample():
    rows = json.loads(SAMPLE_PATH.read_text())
    return {k: v for k, v in rows[0].items() if k in service.input_fields}


@pytest.fixture(scope="module")
def numeric_field():
    return next(f for f in service.input_fields if not service.is_categorical(f) and f not in ("month", "day_of_week", "affiliate_flag"))


@pytest.fixture(scope="module")
def cat_field():
    return service.cat_features[0]


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["model_loaded"] is True


def test_model_info_lists_fields_and_labels():
    body = client.get("/model/info").json()
    assert body["labels"] == ["Low", "Medium", "High"]
    assert set(body["input_fields"]) >= {"video_views"} or body["input_fields"]
    assert body["features"]


def test_predict_valid(sample):
    r = client.post("/predict", json=sample)
    assert r.status_code == 200
    b = r.json()
    assert b["label"] in {"Low", "Medium", "High"}
    assert abs(sum(b["probabilities"].values()) - 1) < 1e-3
    assert b["confidence"] == max(b["probabilities"].values())


def test_predict_is_deterministic(sample):
    labels = {client.post("/predict", json=sample).json()["label"] for _ in range(5)}
    assert len(labels) == 1


def test_extra_columns_are_ignored(sample):
    r = client.post("/predict", json={**sample, "orders": 5, "gmv_idr": 1000, "kolom_lain": "x"})
    assert r.status_code == 200


def test_missing_field_rejected(sample, numeric_field):
    bad = {k: v for k, v in sample.items() if k != numeric_field}
    r = client.post("/predict", json=bad)
    assert r.status_code == 422
    assert any(numeric_field in d["loc"] for d in r.json()["detail"])


def test_null_value_rejected(sample, numeric_field):
    assert client.post("/predict", json={**sample, numeric_field: None}).status_code == 422


def test_string_in_numeric_rejected(sample, numeric_field):
    assert client.post("/predict", json={**sample, numeric_field: "abc"}).status_code == 422


def test_negative_and_out_of_range_rejected(sample, numeric_field):
    assert client.post("/predict", json={**sample, numeric_field: -5}).status_code == 422
    if "engagement_rate" in sample:
        assert client.post("/predict", json={**sample, "engagement_rate": 150}).status_code == 422


def test_nan_rejected(sample, numeric_field):
    # JSON standar tidak punya NaN; klien nakal bisa mengirim literal NaN
    r = client.post("/predict", content=json.dumps({**sample, numeric_field: "PLACEHOLDER"}).replace('"PLACEHOLDER"', "NaN"),
                    headers={"content-type": "application/json"})
    assert r.status_code == 422


def test_empty_category_rejected(sample, cat_field):
    assert client.post("/predict", json={**sample, cat_field: ""}).status_code == 422


def test_unseen_category_gives_warning_not_error(sample, cat_field):
    if not service.allowed_categories:
        pytest.skip("kategori tidak bisa dibaca dari pipeline")
    r = client.post("/predict", json={**sample, cat_field: "Kategori Baru XYZ"})
    assert r.status_code == 200
    assert r.json()["warnings"]


def test_batch_matches_single_and_summary(sample, numeric_field):
    other = {**sample, numeric_field: sample[numeric_field] * 3 + 7}
    batch = client.post("/predict/batch", json={"records": [sample, other, sample]})
    assert batch.status_code == 200
    b = batch.json()
    assert b["count"] == 3 and sum(b["summary"].values()) == 3
    single = [client.post("/predict", json=x).json()["label"] for x in (sample, other, sample)]
    assert [r["label"] for r in b["results"]] == single


def test_batch_invalid_record_reports_index(sample, numeric_field):
    r = client.post("/predict/batch", json={"records": [sample, {**sample, numeric_field: "x"}]})
    assert r.status_code == 422
    assert any(d["loc"][:2] == ["body", "records"] and d["loc"][2] == 1 for d in r.json()["detail"])


def test_batch_empty_and_too_large_rejected(sample):
    assert client.post("/predict/batch", json={"records": []}).status_code == 422
    from app.main import MAX_BATCH
    assert client.post("/predict/batch", json={"records": [sample] * (MAX_BATCH + 1)}).status_code == 422


def test_api_key_enforced_when_set(sample, monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "API_KEY", "rahasia")
    assert client.post("/predict", json=sample).status_code == 401
    assert client.post("/predict", json=sample, headers={"X-API-Key": "salah"}).status_code == 401
    assert client.post("/predict", json=sample, headers={"X-API-Key": "rahasia"}).status_code == 200
    assert client.get("/health").status_code == 200          # health tetap terbuka
