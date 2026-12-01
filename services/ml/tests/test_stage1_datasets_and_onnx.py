"""Validation tests for Stage 1 multi-domain datasets and exported ONNX models."""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pytest
from tokenizers import Tokenizer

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


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


def _mean_pool_normalize(last_hidden_state: np.ndarray, attention_mask: np.ndarray) -> np.ndarray:
    mask = attention_mask[:, :, None].astype(np.float32)
    summed = np.sum(last_hidden_state * mask, axis=1)
    counts = np.clip(np.sum(mask, axis=1), a_min=1e-9, a_max=None)
    pooled = summed / counts
    norms = np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), a_min=1e-9, a_max=None)
    return (pooled / norms).astype(np.float32)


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


def test_dataset_manifest_and_benchmark_report_cover_three_domains() -> None:
    assert DATASET_MANIFEST.exists()
    ds_manifest = json.loads(DATASET_MANIFEST.read_text(encoding="utf-8"))
    assert ds_manifest["igar_policy"] == "sealed_testing_and_demo_only"
    assert set(ds_manifest["demo_checksums"].keys()) == set(EXPECTED_DEMO_FILES)

    assert BENCHMARK_REPORT.exists()
    report = json.loads(BENCHMARK_REPORT.read_text(encoding="utf-8"))
    assert report["winner_model_id"]
    assert report["winner_mean_macro_f1"] >= report["min_mean_macro_f1_threshold"]
    assert len(report["candidates"]) >= 2
    for candidate in report["candidates"]:
        assert {"igar", "hoasa", "prdect_id"}.issubset(candidate["domains"].keys())


@pytest.mark.skipif(not MODEL_MANIFEST.exists(), reason="Local ONNX models not exported yet")
def test_onnx_manifest_checksums_and_standalone_inference() -> None:
    manifest = json.loads(MODEL_MANIFEST.read_text(encoding="utf-8"))

    emb_meta = manifest["embedding"]
    sent_meta = manifest["sentiment"]
    emb_path = MODELS_DIR / emb_meta["onnx_file"]
    sent_path = MODELS_DIR / sent_meta["onnx_file"]

    assert _sha256(emb_path) == emb_meta["sha256"]
    assert _sha256(sent_path) == sent_meta["sha256"]

    # 1. Standalone Embedding ONNX inference (no torch, no transformers)
    emb_tok = Tokenizer.from_file(str(MODELS_DIR / emb_meta["tokenizer_file"]))
    emb_tok.enable_truncation(max_length=emb_meta["max_length"])
    emb_tok.enable_padding(pad_id=emb_meta["pad_id"], pad_token=emb_meta["pad_token"])

    emb_texts = [
        "toilet umum kotor dan bau menyengat",
        "kamar mandi tidak bersih dan jorok",
        "tarif parkir motor di pintu masuk terlalu mahal",
    ]
    encs = emb_tok.encode_batch(emb_texts)
    ids = np.array([e.ids for e in encs], dtype=np.int64)
    mask = np.array([e.attention_mask for e in encs], dtype=np.int64)

    emb_session = ort.InferenceSession(str(emb_path), providers=["CPUExecutionProvider"])
    hidden = emb_session.run(None, {"input_ids": ids, "attention_mask": mask})[0]
    vecs = _mean_pool_normalize(hidden, mask)

    assert vecs.shape == (3, emb_meta["embedding_dim"])
    assert np.allclose(np.linalg.norm(vecs, axis=1), 1.0, atol=1e-4)
    sim_related = float(np.dot(vecs[0], vecs[1]))
    sim_unrelated = float(np.dot(vecs[0], vecs[2]))
    assert sim_related > sim_unrelated + 0.15

    # 2. Standalone Sentiment ONNX inference (no torch, no transformers)
    sent_tok = Tokenizer.from_file(str(MODELS_DIR / sent_meta["tokenizer_file"]))
    sent_tok.enable_truncation(max_length=sent_meta["max_length"])
    sent_tok.enable_padding(pad_id=sent_meta["pad_id"], pad_token=sent_meta["pad_token"])
    label_map = json.loads((MODELS_DIR / sent_meta["label_map_file"]).read_text(encoding="utf-8"))

    sent_cases = [
        ("Makanannya enak sekali dan pelayanannya sangat ramah.", "positive"),
        ("Taman kota ini buka setiap hari mulai pukul delapan pagi.", "neutral"),
        ("Aplikasi sering crash dan sangat mengecewakan sekali.", "negative"),
    ]
    s_encs = sent_tok.encode_batch([c[0] for c in sent_cases])
    s_ids = np.array([e.ids for e in s_encs], dtype=np.int64)
    s_mask = np.array([e.attention_mask for e in s_encs], dtype=np.int64)

    sent_session = ort.InferenceSession(str(sent_path), providers=["CPUExecutionProvider"])
    logits = sent_session.run(None, {"input_ids": s_ids, "attention_mask": s_mask})[0]
    probs = _softmax(logits)

    assert probs.shape == (3, 3)
    assert np.allclose(np.sum(probs, axis=1), 1.0, atol=1e-4)
    preds = [label_map[str(int(i))] for i in np.argmax(probs, axis=-1)]
    assert preds == [c[1] for c in sent_cases]
