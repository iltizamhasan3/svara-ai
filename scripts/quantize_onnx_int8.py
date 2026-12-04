#!/usr/bin/env python3
"""Dynamic INT8 quantization of active SVARA AI ONNX v3 models + head-to-head FP32 vs INT8 benchmark."""

from __future__ import annotations

import csv
import hashlib
import json
import shutil
import sys
import time
from pathlib import Path

import numpy as np
from onnxruntime.quantization import QuantType, quantize_dynamic
from sklearn.metrics import accuracy_score, f1_score

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "services" / "ml"))

from app.embedding_engine import OnnxEmbeddingEngine  # noqa: E402
from app.sentiment_engine import OnnxSentimentEngine  # noqa: E402

FP32_DIR = REPO_ROOT / "models"
INT8_DIR = REPO_ROOT / "models" / "int8"
BENCH_DIR = REPO_ROOT / "data" / "raw" / "benchmarks"
REPORT_PATH = REPO_ROOT / "data" / "benchmarks" / "int8_quantization_report.json"

BENCH_FILES = {
    "smsa": (BENCH_DIR / "smsa_valid_300.csv", ["positive", "neutral", "negative"]),
    "hoasa": (BENCH_DIR / "hoasa_valid_test.csv", ["positive", "negative"]),
    "prdect_id": (BENCH_DIR / "prdect_id_test_300.csv", ["positive", "negative"]),
    "igar": (BENCH_DIR / "igar_test_300.csv", ["positive", "neutral", "negative"]),
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_bench(path: Path) -> tuple[list[str], list[str]]:
    texts, labels = [], []
    with path.open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            texts.append(row["text"])
            labels.append(row["label"])
    return texts, labels


def quantize_all() -> dict:
    manifest = json.loads((FP32_DIR / "manifest.json").read_text(encoding="utf-8"))
    INT8_DIR.mkdir(parents=True, exist_ok=True)

    new_manifest = json.loads(json.dumps(manifest))
    new_manifest["version"] = "onnx-v3-int8"

    size_report: dict[str, dict[str, float]] = {}

    # 1. Quantize Embedding (MiniLM)
    emb_rel = manifest["embedding"]["onnx_file"]
    emb_src = FP32_DIR / emb_rel
    emb_dst = INT8_DIR / emb_rel
    emb_dst.parent.mkdir(parents=True, exist_ok=True)
    for aux in ["tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "config.json"]:
        src_aux = emb_src.parent / aux
        if src_aux.exists():
            shutil.copy2(src_aux, emb_dst.parent / aux)

    print(f"Quantizing {emb_rel} -> INT8...")
    t0 = time.perf_counter()
    quantize_dynamic(
        model_input=str(emb_src),
        model_output=str(emb_dst),
        weight_type=QuantType.QInt8,
    )
    print(f"  done in {time.perf_counter() - t0:.1f}s ({emb_src.stat().st_size/1e6:.1f} MB -> {emb_dst.stat().st_size/1e6:.1f} MB)")
    new_manifest["embedding"]["size_mb"] = round(emb_dst.stat().st_size / (1024 * 1024), 2)
    new_manifest["embedding"]["sha256"] = sha256_file(emb_dst)
    size_report["embedding"] = {
        "fp32_mb": round(emb_src.stat().st_size / (1024 * 1024), 2),
        "int8_mb": new_manifest["embedding"]["size_mb"],
    }

    # 2. Quantize Sentiment Ensemble Members
    for idx, member in enumerate(manifest["sentiment"]["members"]):
        rel = member["onnx_file"]
        src = FP32_DIR / rel
        dst = INT8_DIR / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        for aux in ["tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "config.json", "label_map.json", "vocab.txt"]:
            src_aux = src.parent / aux
            if src_aux.exists():
                shutil.copy2(src_aux, dst.parent / aux)

        print(f"Quantizing {rel} -> INT8...")
        t0 = time.perf_counter()
        quantize_dynamic(
            model_input=str(src),
            model_output=str(dst),
            weight_type=QuantType.QInt8,
        )
        print(f"  done in {time.perf_counter() - t0:.1f}s ({src.stat().st_size/1e6:.1f} MB -> {dst.stat().st_size/1e6:.1f} MB)")
        new_manifest["sentiment"]["members"][idx]["size_mb"] = round(dst.stat().st_size / (1024 * 1024), 2)
        new_manifest["sentiment"]["members"][idx]["sha256"] = sha256_file(dst)
        size_report[member["name"]] = {
            "fp32_mb": round(src.stat().st_size / (1024 * 1024), 2),
            "int8_mb": new_manifest["sentiment"]["members"][idx]["size_mb"],
        }

    (INT8_DIR / "manifest.json").write_text(json.dumps(new_manifest, indent=2), encoding="utf-8")
    return size_report


def eval_embedding_parity() -> dict:
    sample_texts = [
        "Makanannya enak sekali tapi pelayanannya sangat lambat saat jam makan siang.",
        "Kamar hotel bersih dan nyaman namun AC kurang dingin.",
        "Aplikasi sering error pas mau login dan kode OTP tidak masuk.",
        "Bus berhenti terlalu lama ngetem di terminal bayangan padahal penumpang sudah penuh.",
        "Harga tiket masuk terjangkau dan fasilitas toilet cukup terawat.",
    ]
    eng_fp32 = OnnxEmbeddingEngine(FP32_DIR)
    t0 = time.perf_counter()
    v_fp32 = eng_fp32.encode(sample_texts)
    ms_fp32 = (time.perf_counter() - t0) * 1000

    eng_int8 = OnnxEmbeddingEngine(INT8_DIR)
    t0 = time.perf_counter()
    v_int8 = eng_int8.encode(sample_texts)
    ms_int8 = (time.perf_counter() - t0) * 1000

    cosines = np.sum(v_fp32 * v_int8, axis=1) / (
        np.linalg.norm(v_fp32, axis=1) * np.linalg.norm(v_int8, axis=1) + 1e-12
    )
    return {
        "cosine_min": round(float(np.min(cosines)), 6),
        "cosine_mean": round(float(np.mean(cosines)), 6),
        "fp32_ms": round(ms_fp32, 1),
        "int8_ms": round(ms_int8, 1),
    }


def eval_sentiment(models_dir: Path, tag: str) -> dict:
    eng = OnnxSentimentEngine(models_dir)
    results: dict[str, dict] = {}
    total_time = 0.0
    total_rows = 0

    for domain, (csv_path, target_labels) in BENCH_FILES.items():
        texts, y_true = load_bench(csv_path)
        t0 = time.perf_counter()
        preds = eng.predict(texts, batch_size=32)
        elapsed = time.perf_counter() - t0
        total_time += elapsed
        total_rows += len(texts)

        y_pred = [p["sentiment"] for p in preds]
        acc = accuracy_score(y_true, y_pred)
        mf1 = f1_score(y_true, y_pred, labels=target_labels, average="macro", zero_division=0)
        results[domain] = {
            "accuracy": round(float(acc), 4),
            "macro_f1": round(float(mf1), 4),
            "seconds": round(elapsed, 2),
        }
        print(f"  [{tag}] {domain:10s} | macro_f1={mf1:.4f} | acc={acc:.4f} | {elapsed:.2f}s")

    human_mean = np.mean([results["smsa"]["macro_f1"], results["hoasa"]["macro_f1"], results["prdect_id"]["macro_f1"]])
    all_mean = np.mean([results[d]["macro_f1"] for d in BENCH_FILES])
    return {
        "human_mean_macro_f1": round(float(human_mean), 4),
        "all_mean_macro_f1": round(float(all_mean), 4),
        "total_seconds": round(total_time, 2),
        "ms_per_row": round((total_time / total_rows) * 1000, 1),
        "domains": results,
    }


def main() -> None:
    size_report = quantize_all()
    print("\n--- Embedding Parity (MiniLM FP32 vs INT8) ---")
    emb_report = eval_embedding_parity()
    print(json.dumps(emb_report, indent=2))

    print("\n--- Sentiment Benchmark: FP32 (Active v3) ---")
    fp32_res = eval_sentiment(FP32_DIR, "FP32")
    print(f"  => FP32 Human Mean Macro-F1: {fp32_res['human_mean_macro_f1']} ({fp32_res['total_seconds']}s)")

    print("\n--- Sentiment Benchmark: INT8 (Dynamic Quantized) ---")
    int8_res = eval_sentiment(INT8_DIR, "INT8")
    print(f"  => INT8 Human Mean Macro-F1: {int8_res['human_mean_macro_f1']} ({int8_res['total_seconds']}s)")

    delta = round(int8_res["human_mean_macro_f1"] - fp32_res["human_mean_macro_f1"], 4)
    speedup = round(fp32_res["total_seconds"] / max(int8_res["total_seconds"], 1e-6), 2)
    fp32_total_mb = round(sum(v["fp32_mb"] for v in size_report.values()), 2)
    int8_total_mb = round(sum(v["int8_mb"] for v in size_report.values()), 2)

    summary = {
        "disk_size": {
            "per_model": size_report,
            "fp32_total_mb": fp32_total_mb,
            "int8_total_mb": int8_total_mb,
            "reduction_pct": round((1 - int8_total_mb / fp32_total_mb) * 100, 1),
        },
        "embedding_parity": emb_report,
        "sentiment_fp32": fp32_res,
        "sentiment_int8": int8_res,
        "delta_human_macro_f1": delta,
        "cpu_speedup_x": speedup,
    }
    REPORT_PATH.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("\n=== SUMMARY ===")
    print(f"Disk: {fp32_total_mb} MB -> {int8_total_mb} MB (-{summary['disk_size']['reduction_pct']}%)")
    print(f"Embedding Cosine Min: {emb_report['cosine_min']} | Mean: {emb_report['cosine_mean']}")
    print(f"Human Mean Macro-F1: {fp32_res['human_mean_macro_f1']} -> {int8_res['human_mean_macro_f1']} (delta {delta:+.4f})")
    print(f"CPU Speedup: {speedup}x ({fp32_res['total_seconds']}s -> {int8_res['total_seconds']}s)")


if __name__ == "__main__":
    main()
