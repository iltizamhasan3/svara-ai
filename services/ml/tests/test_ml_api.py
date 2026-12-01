"""Integration tests for FastAPI ML microservice across 3 real Indonesian domains."""

from __future__ import annotations

import csv
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

ROOT = Path(__file__).resolve().parents[3]
MODELS_DIR = ROOT / "models"
DEMO_DIR = ROOT / "data/demo"


@pytest.fixture(scope="module")
def client() -> TestClient:
    if not (MODELS_DIR / "manifest.json").exists():
        pytest.skip("Local ONNX models not available")
    app = create_app(models_dir=MODELS_DIR)
    with TestClient(app) as test_client:
        yield test_client


def test_health_endpoint_reports_loaded_models(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["models_loaded"] is True
    assert "MiniLM" in body["embedding_model"]
    assert body["sentiment_mode"] in {"single", "ensemble"}
    assert len(body["sentiment_models"]) >= 1


@pytest.mark.parametrize(
    "demo_file",
    [
        "demo_igar_aplikasi.csv",
        "demo_restoran.csv",
        "demo_taman_kota.csv",
    ],
)
def test_end_to_end_discover_review_and_sentiment_across_domains(
    client: TestClient,
    demo_file: str,
) -> None:
    with (DEMO_DIR / demo_file).open("r", encoding="utf-8", newline="") as handle:
        raw_rows = list(csv.DictReader(handle))[:25]

    discover_payload = {
        "rows": [
            {"source_row_number": idx, "text": row["feedback"]}
            for idx, row in enumerate(raw_rows, start=1)
        ],
        "min_aspects": 3,
        "max_aspects": 6,
    }
    disc_resp = client.post("/ml/discover-aspects", json=discover_payload)
    assert disc_resp.status_code == 200
    disc_body = disc_resp.json()
    assert disc_body["valid_units"] >= len(raw_rows)
    assert len(disc_body["candidate_aspects"]) >= 2

    # Simulate Human-in-the-Loop review: keep top 2 aspects, rename 1, add 1 manual aspect
    confirmed = []
    for idx, cand in enumerate(disc_body["candidate_aspects"][:2], start=1):
        confirmed.append(
            {
                "id": f"confirmed_{idx}",
                "name": f"Reviewed {cand['name']}",
                "keywords": cand["keywords"],
            }
        )
    confirmed.append(
        {
            "id": "manual_harga",
            "name": "Harga & Biaya",
            "keywords": ["harga", "tarif", "mahal", "murah", "biaya"],
        }
    )

    analyze_payload = {
        "units": [
            {
                "unit_id": u["unit_id"],
                "source_row_number": u["source_row_number"],
                "unit_index": u["unit_index"],
                "text": u["text"],
            }
            for u in disc_body["units"]
        ],
        "aspects": confirmed,
        "similarity_threshold": 0.25,
    }
    ana_resp = client.post("/ml/analyze-sentiment", json=analyze_payload)
    assert ana_resp.status_code == 200
    ana_body = ana_resp.json()
    assert len(ana_body["predictions"]) == len(disc_body["units"])
    sentiments_seen = {p["sentiment"] for p in ana_body["predictions"]}
    assert sentiments_seen.issubset({"positive", "neutral", "negative"})
    assert len(sentiments_seen) >= 2
