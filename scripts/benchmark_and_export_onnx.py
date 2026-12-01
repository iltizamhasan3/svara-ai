#!/usr/bin/env python3
"""Benchmark Indonesian sentiment Transformers + Ensemble across 4 domains and export ONNX."""

from __future__ import annotations

import csv
import hashlib
import json
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
import torch
from sklearn.metrics import accuracy_score, f1_score
from tokenizers import Tokenizer
from transformers import AutoModel, AutoModelForSequenceClassification, AutoTokenizer

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services/ml"))

from app.preprocessing import CANONICAL_LABELS, normalize_for_model  # noqa: E402

BENCHMARK_RAW_DIR = ROOT / "data/raw/benchmarks"
BENCHMARK_META_DIR = ROOT / "data/benchmarks"
MODELS_DIR = ROOT / "models"

EMBEDDING_MODEL_ID = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
INDOBERT_ID = "mdhugol/indonesia-bert-sentiment-classification"
INDOBERTWEET_ID = "Aardiiiiy/indobertweet-base-Indonesian-sentiment-analysis"
INDOBERT_15G_ID = "ayameRushia/bert-base-indonesian-1.5G-sentiment-analysis-smsa"

SENTIMENT_CANDIDATES = [
    INDOBERT_ID,
    INDOBERTWEET_ID,
    INDOBERT_15G_ID,
]
HUMAN_DOMAINS = ("smsa", "hoasa", "prdect_id")
ALL_DOMAINS = ("smsa", "hoasa", "prdect_id", "igar")
ENSEMBLE_WEIGHT_GRID = ((0.5, 0.5), (0.6, 0.4), (0.4, 0.6))
MAX_LENGTH = 128


class EmbeddingOnnxWrapper(torch.nn.Module):
    def __init__(self, model: torch.nn.Module) -> None:
        super().__init__()
        self.model = model

    def forward(self, input_ids: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
        return self.model(input_ids=input_ids, attention_mask=attention_mask).last_hidden_state


class SentimentOnnxWrapper(torch.nn.Module):
    def __init__(self, model: torch.nn.Module) -> None:
        super().__init__()
        self.model = model

    def forward(self, input_ids: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
        return self.model(input_ids=input_ids, attention_mask=attention_mask).logits


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def softmax_np(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


def mean_pool_and_normalize(last_hidden_state: np.ndarray, attention_mask: np.ndarray) -> np.ndarray:
    mask = attention_mask[:, :, None].astype(np.float32)
    summed = np.sum(last_hidden_state * mask, axis=1)
    counts = np.clip(np.sum(mask, axis=1), a_min=1e-9, a_max=None)
    pooled = summed / counts
    norms = np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), a_min=1e-9, a_max=None)
    return (pooled / norms).astype(np.float32)


def load_benchmark_csv(path: Path) -> tuple[list[str], list[str]]:
    texts: list[str] = []
    labels: list[str] = []
    with path.open("r", encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            norm = normalize_for_model(row["text"]) or row["text"]
            texts.append(norm)
            labels.append(row["label"])
    return texts, labels


def resolve_and_verify_label_map(
    model: AutoModelForSequenceClassification,
    tokenizer: Any,
    device: torch.device,
) -> dict[int, str]:
    raw_map = getattr(model.config, "id2label", {}) or {}
    normalized: dict[int, str] = {}
    for idx_key, label_val in raw_map.items():
        idx = int(idx_key)
        text = str(label_val).strip().lower()
        if text in {"positive", "positif", "pos"}:
            normalized[idx] = "positive"
        elif text in {"neutral", "netral", "neut", "neu"}:
            normalized[idx] = "neutral"
        elif text in {"negative", "negatif", "neg"}:
            normalized[idx] = "negative"

    if set(normalized.values()) != set(CANONICAL_LABELS):
        # Standard IndoNLU SmSA ordering: 0=positive, 1=neutral, 2=negative
        normalized = {0: "positive", 1: "neutral", 2: "negative"}

    sanity_samples = [
        ("Sangat bagus, memuaskan sekali, pelayanannya ramah dan cepat!", "positive"),
        ("Sangat buruk, rusak parah, lambat, dan sangat mengecewakan!", "negative"),
    ]
    encoded = tokenizer(
        [s[0] for s in sanity_samples],
        padding=True,
        truncation=True,
        max_length=MAX_LENGTH,
        return_tensors="pt",
    )
    with torch.no_grad():
        logits = model(
            input_ids=encoded["input_ids"].to(device),
            attention_mask=encoded["attention_mask"].to(device),
        ).logits.cpu().numpy()
    preds = [normalized[int(i)] for i in np.argmax(logits, axis=-1)]
    expected = [s[1] for s in sanity_samples]
    if preds != expected:
        raise RuntimeError(
            f"Label mapping sanity check failed for {model.config._name_or_path}: "
            f"got {preds}, expected {expected}, map={normalized}"
        )
    return normalized


def align_probs_to_canonical(raw_probs: np.ndarray, label_map: dict[int, str]) -> np.ndarray:
    """Reorder columns of probability matrix to canonical (positive, neutral, negative)."""
    label_to_col = {label: idx for idx, label in label_map.items()}
    order = [label_to_col[label] for label in CANONICAL_LABELS]
    return raw_probs[:, order]


def predict_canonical_probs(
    model: AutoModelForSequenceClassification,
    tokenizer: Any,
    texts: list[str],
    label_map: dict[int, str],
    device: torch.device,
    batch_size: int = 32,
) -> np.ndarray:
    all_probs: list[np.ndarray] = []
    for start in range(0, len(texts), batch_size):
        batch = texts[start : start + batch_size]
        encoded = tokenizer(
            batch,
            padding=True,
            truncation=True,
            max_length=MAX_LENGTH,
            return_tensors="pt",
        )
        with torch.no_grad():
            logits = model(
                input_ids=encoded["input_ids"].to(device),
                attention_mask=encoded["attention_mask"].to(device),
            ).logits.cpu().numpy()
        all_probs.append(align_probs_to_canonical(softmax_np(logits), label_map))
    return np.vstack(all_probs)


def score_domain_predictions(probs: np.ndarray, gold_labels: list[str]) -> dict[str, Any]:
    pred_labels = [CANONICAL_LABELS[int(i)] for i in np.argmax(probs, axis=-1)]
    present_labels = [l for l in CANONICAL_LABELS if l in set(gold_labels)]
    acc = float(accuracy_score(gold_labels, pred_labels))
    macro_f1 = float(
        f1_score(gold_labels, pred_labels, labels=present_labels, average="macro", zero_division=0)
    )
    per_class = {
        label: round(
            float(f1_score(gold_labels, pred_labels, labels=[label], average="macro", zero_division=0)),
            4,
        )
        for label in present_labels
    }
    return {
        "rows": len(gold_labels),
        "present_labels": present_labels,
        "accuracy": round(acc, 4),
        "macro_f1": round(macro_f1, 4),
        "per_class_f1": per_class,
    }


def evaluate_candidate(
    model_id: str,
    datasets: dict[str, tuple[list[str], list[str]]],
    device: torch.device,
) -> tuple[dict[str, Any], dict[str, np.ndarray]]:
    print(f"\n[benchmark] loading {model_id} on {device} ...")
    tokenizer = AutoTokenizer.from_pretrained(model_id, use_fast=True)
    model = AutoModelForSequenceClassification.from_pretrained(model_id)
    model.eval()
    model.to(device)

    label_map = resolve_and_verify_label_map(model, tokenizer, device)
    domain_results: dict[str, Any] = {}
    domain_probs: dict[str, np.ndarray] = {}

    for domain_name in ALL_DOMAINS:
        texts, gold_labels = datasets[domain_name]
        probs = predict_canonical_probs(model, tokenizer, texts, label_map, device=device)
        domain_probs[domain_name] = probs
        metrics = score_domain_predictions(probs, gold_labels)
        domain_results[domain_name] = metrics
        print(
            f"  - {domain_name}: acc={metrics['accuracy']:.4f}, "
            f"macro_f1={metrics['macro_f1']:.4f}, per_class={metrics['per_class_f1']}"
        )

    human_mean = float(np.mean([domain_results[d]["macro_f1"] for d in HUMAN_DOMAINS]))
    all_mean = float(np.mean([domain_results[d]["macro_f1"] for d in ALL_DOMAINS]))
    print(
        f"[benchmark] {model_id} human_mean_macro_f1={human_mean:.4f}, "
        f"all_mean_macro_f1={all_mean:.4f}"
    )
    return (
        {
            "model_id": model_id,
            "label_map": {str(k): v for k, v in label_map.items()},
            "human_mean_macro_f1": round(human_mean, 4),
            "all_mean_macro_f1": round(all_mean, 4),
            "domains": domain_results,
        },
        domain_probs,
    )


def tokenize_with_fast_tokenizer(tok: Tokenizer, texts: list[str], max_length: int) -> tuple[np.ndarray, np.ndarray]:
    tok.enable_truncation(max_length=max_length)
    encodings = tok.encode_batch(texts)
    input_ids = np.array([enc.ids for enc in encodings], dtype=np.int64)
    attention_mask = np.array([enc.attention_mask for enc in encodings], dtype=np.int64)
    return input_ids, attention_mask


def export_embedding_onnx() -> dict[str, Any]:
    out_dir = MODELS_DIR / "embedding"
    out_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = out_dir / "model.onnx"

    print(f"\n[export] embedding model: {EMBEDDING_MODEL_ID}")
    hf_tok = AutoTokenizer.from_pretrained(EMBEDDING_MODEL_ID, use_fast=True)
    base_model = AutoModel.from_pretrained(EMBEDDING_MODEL_ID)
    base_model.eval()
    wrapper = EmbeddingOnnxWrapper(base_model).eval()

    sample_texts = [
        "Toilet umum kotor dan bau tidak sedap.",
        "Kamar mandi di taman tidak bersih.",
        "Makanannya enak sekali tetapi pelayanannya lama.",
        "OTP tidak pernah masuk saat login aplikasi.",
        "Parkiran motor sempit dan tarifnya mahal.",
        "Kamar hotel luas, bersih, dan stafnya ramah.",
        "Harga paket makan siang cukup terjangkau.",
        "Aplikasi sering crash ketika membuka menu pembayaran.",
        "Taman kota sangat rindang dan nyaman untuk jogging.",
        "Pengiriman barang cepat dan pengemasan sangat aman.",
    ]
    encoded = hf_tok(
        sample_texts,
        padding=True,
        truncation=True,
        max_length=MAX_LENGTH,
        return_tensors="pt",
    )
    with torch.no_grad():
        torch_out = wrapper(encoded["input_ids"], encoded["attention_mask"]).numpy()
    torch_emb = mean_pool_and_normalize(torch_out, encoded["attention_mask"].numpy())

    torch.onnx.export(
        wrapper,
        (encoded["input_ids"][:2], encoded["attention_mask"][:2]),
        str(onnx_path),
        input_names=["input_ids", "attention_mask"],
        output_names=["last_hidden_state"],
        dynamic_axes={
            "input_ids": {0: "batch_size", 1: "sequence_length"},
            "attention_mask": {0: "batch_size", 1: "sequence_length"},
            "last_hidden_state": {0: "batch_size", 1: "sequence_length"},
        },
        opset_version=14,
        do_constant_folding=True,
        dynamo=False,
    )
    hf_tok.save_pretrained(str(out_dir))
    base_model.config.save_pretrained(str(out_dir))

    pad_id = hf_tok.pad_token_id if hf_tok.pad_token_id is not None else 0
    pad_tok = hf_tok.pad_token or "<pad>"
    tok = Tokenizer.from_file(str(out_dir / "tokenizer.json"))
    tok.enable_padding(pad_id=pad_id, pad_token=pad_tok)
    tok.enable_truncation(max_length=MAX_LENGTH)

    ort_ids, ort_mask = tokenize_with_fast_tokenizer(tok, sample_texts, MAX_LENGTH)
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    ort_out = session.run(None, {"input_ids": ort_ids, "attention_mask": ort_mask})[0]
    ort_emb = mean_pool_and_normalize(ort_out, ort_mask)

    min_cos = float(np.min(np.sum(torch_emb * ort_emb, axis=1)))
    max_diff = float(np.max(np.abs(torch_emb - ort_emb)))
    print(f"[parity] embedding min_cosine={min_cos:.6f}, max_abs_diff={max_diff:.6f}")
    if min_cos < 0.999 or max_diff >= 1e-3:
        raise RuntimeError(f"Embedding ONNX parity failed: min_cos={min_cos}, max_diff={max_diff}")

    return {
        "model_id": EMBEDDING_MODEL_ID,
        "onnx_file": "embedding/model.onnx",
        "tokenizer_file": "embedding/tokenizer.json",
        "pad_id": int(pad_id),
        "pad_token": str(pad_tok),
        "sha256": sha256_file(onnx_path),
        "size_mb": round(onnx_path.stat().st_size / (1024 * 1024), 2),
        "max_length": MAX_LENGTH,
        "embedding_dim": int(ort_emb.shape[1]),
        "parity_cosine_min": round(min_cos, 6),
        "parity_max_abs_diff": round(max_diff, 6),
    }


def export_sentiment_member_onnx(
    member_name: str,
    model_id: str,
    weight: float,
    label_map: dict[str, str],
    parity_texts: list[str],
) -> dict[str, Any]:
    rel_dir = Path("sentiment") / member_name
    out_dir = MODELS_DIR / rel_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = out_dir / "model.onnx"

    print(f"\n[export] sentiment member '{member_name}' ({model_id}, weight={weight})")
    hf_tok = AutoTokenizer.from_pretrained(model_id, use_fast=True)
    base_model = AutoModelForSequenceClassification.from_pretrained(model_id)
    base_model.eval()
    wrapper = SentimentOnnxWrapper(base_model).eval()

    encoded = hf_tok(
        parity_texts,
        padding=True,
        truncation=True,
        max_length=MAX_LENGTH,
        return_tensors="pt",
    )
    with torch.no_grad():
        torch_logits = wrapper(encoded["input_ids"], encoded["attention_mask"]).numpy()
    torch_probs = softmax_np(torch_logits)

    torch.onnx.export(
        wrapper,
        (encoded["input_ids"][:2], encoded["attention_mask"][:2]),
        str(onnx_path),
        input_names=["input_ids", "attention_mask"],
        output_names=["logits"],
        dynamic_axes={
            "input_ids": {0: "batch_size", 1: "sequence_length"},
            "attention_mask": {0: "batch_size", 1: "sequence_length"},
            "logits": {0: "batch_size"},
        },
        opset_version=14,
        do_constant_folding=True,
        dynamo=False,
    )
    hf_tok.save_pretrained(str(out_dir))
    base_model.config.save_pretrained(str(out_dir))
    (out_dir / "label_map.json").write_text(
        json.dumps(label_map, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    pad_id = hf_tok.pad_token_id if hf_tok.pad_token_id is not None else 0
    pad_tok = hf_tok.pad_token or "[PAD]"
    tok = Tokenizer.from_file(str(out_dir / "tokenizer.json"))
    tok.enable_padding(pad_id=pad_id, pad_token=pad_tok)
    tok.enable_truncation(max_length=MAX_LENGTH)

    ort_ids, ort_mask = tokenize_with_fast_tokenizer(tok, parity_texts, MAX_LENGTH)
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    ort_logits = session.run(None, {"input_ids": ort_ids, "attention_mask": ort_mask})[0]
    ort_probs = softmax_np(ort_logits)

    label_agreement = float(np.mean(np.argmax(torch_probs, axis=-1) == np.argmax(ort_probs, axis=-1)))
    max_prob_diff = float(np.max(np.abs(torch_probs - ort_probs)))
    print(f"[parity] {member_name} label_agreement={label_agreement:.4f}, max_prob_diff={max_prob_diff:.6f}")
    if label_agreement < 1.0 or max_prob_diff >= 1e-3:
        raise RuntimeError(
            f"Sentiment ONNX parity failed for {member_name}: "
            f"agreement={label_agreement}, max_prob_diff={max_prob_diff}"
        )

    bench_texts = (parity_texts * 2)[:32]
    b_ids, b_mask = tokenize_with_fast_tokenizer(tok, bench_texts, MAX_LENGTH)
    session.run(None, {"input_ids": b_ids, "attention_mask": b_mask})
    t0 = time.perf_counter()
    for _ in range(3):
        session.run(None, {"input_ids": b_ids, "attention_mask": b_mask})
    cpu_ms_per_32 = round(((time.perf_counter() - t0) / 3.0) * 1000.0, 1)
    print(f"[perf] {member_name} CPU latency: {cpu_ms_per_32} ms per 32 texts")

    return {
        "name": member_name,
        "weight": float(weight),
        "model_id": model_id,
        "onnx_file": str(rel_dir / "model.onnx"),
        "tokenizer_file": str(rel_dir / "tokenizer.json"),
        "label_map_file": str(rel_dir / "label_map.json"),
        "pad_id": int(pad_id),
        "pad_token": str(pad_tok),
        "labels": [label_map[str(i)] for i in sorted(int(k) for k in label_map)],
        "sha256": sha256_file(onnx_path),
        "size_mb": round(onnx_path.stat().st_size / (1024 * 1024), 2),
        "max_length": MAX_LENGTH,
        "parity_label_agreement": round(label_agreement, 4),
        "parity_max_prob_diff": round(max_prob_diff, 6),
        "cpu_ms_per_32": cpu_ms_per_32,
    }


def main() -> None:
    datasets = {
        "smsa": load_benchmark_csv(BENCHMARK_RAW_DIR / "smsa_valid_300.csv"),
        "hoasa": load_benchmark_csv(BENCHMARK_RAW_DIR / "hoasa_valid_test.csv"),
        "prdect_id": load_benchmark_csv(BENCHMARK_RAW_DIR / "prdect_id_test_300.csv"),
        "igar": load_benchmark_csv(BENCHMARK_RAW_DIR / "igar_test_300.csv"),
    }

    device = torch.device("mps") if torch.backends.mps.is_available() else torch.device("cpu")
    single_results: list[dict[str, Any]] = []
    probs_by_model: dict[str, dict[str, np.ndarray]] = {}

    for cid in SENTIMENT_CANDIDATES:
        res, dom_probs = evaluate_candidate(cid, datasets, device)
        single_results.append(res)
        probs_by_model[cid] = dom_probs

    # Evaluate soft-voting ensemble (IndoBERT Base + IndoBERTweet)
    ensemble_results: list[dict[str, Any]] = []
    for w_bert, w_tweet in ENSEMBLE_WEIGHT_GRID:
        dom_metrics: dict[str, Any] = {}
        for domain_name in ALL_DOMAINS:
            blended = (
                w_bert * probs_by_model[INDOBERT_ID][domain_name]
                + w_tweet * probs_by_model[INDOBERTWEET_ID][domain_name]
            )
            dom_metrics[domain_name] = score_domain_predictions(blended, datasets[domain_name][1])
        human_mean = float(np.mean([dom_metrics[d]["macro_f1"] for d in HUMAN_DOMAINS]))
        all_mean = float(np.mean([dom_metrics[d]["macro_f1"] for d in ALL_DOMAINS]))
        ens_entry = {
            "name": f"ensemble_indobert_{w_bert:.1f}_indobertweet_{w_tweet:.1f}",
            "weights": {INDOBERT_ID: w_bert, INDOBERTWEET_ID: w_tweet},
            "human_mean_macro_f1": round(human_mean, 4),
            "all_mean_macro_f1": round(all_mean, 4),
            "domains": dom_metrics,
        }
        ensemble_results.append(ens_entry)
        print(
            f"[ensemble] w=({w_bert:.1f},{w_tweet:.1f}) "
            f"human_mean_macro_f1={human_mean:.4f}, "
            f"smsa={dom_metrics['smsa']['macro_f1']:.4f}, "
            f"hoasa={dom_metrics['hoasa']['macro_f1']:.4f}, "
            f"prdect={dom_metrics['prdect_id']['macro_f1']:.4f}, "
            f"igar(sealed)={dom_metrics['igar']['macro_f1']:.4f}"
        )

    best_single = max(single_results, key=lambda r: r["human_mean_macro_f1"])
    best_ensemble = max(ensemble_results, key=lambda r: r["human_mean_macro_f1"])

    use_ensemble = (
        best_ensemble["human_mean_macro_f1"] >= best_single["human_mean_macro_f1"] - 0.005
    )

    if use_ensemble:
        selected_mode = "ensemble"
        selected_summary = best_ensemble
        selected_id = best_ensemble["name"]
    else:
        selected_mode = "single"
        selected_summary = best_single
        selected_id = best_single["model_id"]

    benchmark_report = {
        "max_length": MAX_LENGTH,
        "normalization": "normalize_for_model (slang + elongation + html/url/mention cleanup)",
        "selection_policy": "human_annotated_mean_macro_f1 (smsa + hoasa + prdect_id); igar strictly sealed",
        "selected_mode": selected_mode,
        "winner_model_id": selected_id,
        "winner_human_mean_macro_f1": selected_summary["human_mean_macro_f1"],
        "winner_all_mean_macro_f1": selected_summary["all_mean_macro_f1"],
        "candidates": single_results,
        "ensembles": ensemble_results,
    }
    BENCHMARK_META_DIR.mkdir(parents=True, exist_ok=True)
    report_path = BENCHMARK_META_DIR / "sentiment_benchmark.json"
    report_path.write_text(json.dumps(benchmark_report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\n[ok] wrote {report_path.relative_to(ROOT)} (selected_mode={selected_mode}, winner={selected_id})")

    parity_texts = (
        datasets["smsa"][0][:10] + datasets["hoasa"][0][:10] + datasets["igar"][0][:10]
    )
    embedding_meta = export_embedding_onnx()

    label_maps_by_id = {r["model_id"]: r["label_map"] for r in single_results}
    sentiment_members: list[dict[str, Any]] = []
    if selected_mode == "ensemble":
        w_bert = best_ensemble["weights"][INDOBERT_ID]
        w_tweet = best_ensemble["weights"][INDOBERTWEET_ID]
        sentiment_members.append(
            export_sentiment_member_onnx("indobert", INDOBERT_ID, w_bert, label_maps_by_id[INDOBERT_ID], parity_texts)
        )
        sentiment_members.append(
            export_sentiment_member_onnx(
                "indobertweet", INDOBERTWEET_ID, w_tweet, label_maps_by_id[INDOBERTWEET_ID], parity_texts
            )
        )
    else:
        sentiment_members.append(
            export_sentiment_member_onnx(
                "primary", best_single["model_id"], 1.0, label_maps_by_id[best_single["model_id"]], parity_texts
            )
        )

    manifest = {
        "version": "onnx-v2",
        "embedding": embedding_meta,
        "sentiment": {
            "mode": selected_mode,
            "labels": list(CANONICAL_LABELS),
            "members": sentiment_members,
        },
        "benchmark_summary": {
            "selected_mode": selected_mode,
            "winner_model_id": selected_id,
            "human_mean_macro_f1": selected_summary["human_mean_macro_f1"],
            "all_mean_macro_f1": selected_summary["all_mean_macro_f1"],
            "domains": {
                name: {
                    "accuracy": metrics["accuracy"],
                    "macro_f1": metrics["macro_f1"],
                }
                for name, metrics in selected_summary["domains"].items()
            },
        },
    }
    manifest_path = MODELS_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\n[ok] wrote {manifest_path.relative_to(ROOT)}")
    print(json.dumps(manifest, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
