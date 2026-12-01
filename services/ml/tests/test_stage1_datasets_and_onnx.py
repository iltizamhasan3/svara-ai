"""Validation tests for multi-domain datasets and exported ONNX models (onnx-v2)."""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

from app.embedding_engine import OnnxEmbeddingEngine
from app.sentiment_engine import OnnxSentimentEngine

ROOT = Path(__file__).resolve().parents[3]
DEMO_DIR = ROOT / "data/demo"
BENCHMARK_REPORT = ROOT / "data/benchmarks/sentiment_benchmark.json"
DATASET_MANIFEST = ROOT / "data/benchmarks/dataset_manifest.json"
MODELS_DIR = ROOT / "models"
MODEL_MANIFEST = MODELS_DIR / "manifest.json"

EXPECTED_DEMO_FILES = (
    "demo_igar_aplikasi.csv",
    "demo_hoasa_hotel.csv",
    "demo_restoran.csv",
    "demo_taman_kota.csv",
)


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


@pytest.mark.parametrize("filename", EXPECTED_DEMO_FILES)
def test_demo_csv_files_are_valid_non_empty_and_unique(filename: str) -> None:
    path = DEMO_DIR / filename
    assert path.exists(), f"missing demo file: {path}"

    with path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        assert reader.fieldnames is not None
        assert "feedback" in reader.fieldnames
        rows = list(reader)

    assert len(rows) >= 50
    seen: set[str] = set()
    for row in rows:
        text = (row.get("feedback") or "").strip()
        assert text, f"empty feedback row in {filename}"
        key = text.casefold()
        assert key not in seen, f"duplicate feedback in {filename}: {text}"
        seen.add(key)


def test_dataset_manifest_and_benchmark_report_cover_four_domains() -> None:
    assert DATASET_MANIFEST.exists()
    ds_manifest = json.loads(DATASET_MANIFEST.read_text(encoding="utf-8"))
    assert ds_manifest["igar_policy"] == "sealed_testing_and_demo_only"
    assert set(ds_manifest["demo_checksums"].keys()) == set(EXPECTED_DEMO_FILES)
    assert "smsa" in ds_manifest["datasets"]

    assert BENCHMARK_REPORT.exists()
    report = json.loads(BENCHMARK_REPORT.read_text(encoding="utf-8"))
    assert report["winner_model_id"]
    assert report["winner_human_mean_macro_f1"] >= 0.75
    assert len(report["candidates"]) >= 3
    for candidate in report["candidates"]:
        assert {"smsa", "hoasa", "prdect_id", "igar"}.issubset(candidate["domains"].keys())


@pytest.mark.skipif(not MODEL_MANIFEST.exists(), reason="Local ONNX models not exported yet")
def test_onnx_manifest_checksums_and_standalone_inference() -> None:
    manifest = json.loads(MODEL_MANIFEST.read_text(encoding="utf-8"))

    emb_meta = manifest["embedding"]
    assert _sha256(MODELS_DIR / emb_meta["onnx_file"]) == emb_meta["sha256"]

    sent_meta = manifest["sentiment"]
    members = sent_meta.get("members") or [sent_meta]
    for member in members:
        assert _sha256(MODELS_DIR / member["onnx_file"]) == member["sha256"]

    emb_engine = OnnxEmbeddingEngine(MODELS_DIR)
    vecs = emb_engine.encode(
        [
            "toilet umum kotor dan bau menyengat",
            "kamar mandi tidak bersih dan jorok",
            "tarif parkir motor di pintu masuk terlalu mahal",
        ]
    )
    assert vecs.shape == (3, emb_meta["embedding_dim"])
    assert np.allclose(np.linalg.norm(vecs, axis=1), 1.0, atol=1e-4)
    assert float(np.dot(vecs[0], vecs[1])) > float(np.dot(vecs[0], vecs[2])) + 0.15

    sent_engine = OnnxSentimentEngine(MODELS_DIR)
    preds = sent_engine.predict(
        [
            "Makanannya enak sekali dan pelayanannya sangat ramah.",
            "Taman kota ini buka setiap hari mulai pukul delapan pagi.",
            "Aplikasinya lemottttt bgt gk bs login mulu!!!",
        ]
    )
    assert [p["sentiment"] for p in preds] == ["positive", "neutral", "negative"]
    for p in preds:
        assert abs(sum(p["probabilities"].values()) - 1.0) < 1e-2
