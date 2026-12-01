#!/usr/bin/env python3
"""Benchmark baseline vs fine-tuned IndoBERT + Temperature-Scaled Logit Blending and export ONNX v3."""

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
from scipy.optimize import minimize_scalar
from sklearn.metrics import accuracy_score, classification_report, f1_score
from tokenizers import Tokenizer
from transformers import AutoModel, AutoModelForSequenceClassification, AutoTokenizer

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services/ml"))

from app.preprocessing import CANONICAL_LABELS, normalize_for_model  # noqa: E402

BENCHMARK_RAW_DIR = ROOT / "data/raw/benchmarks"
BENCHMARK_META_DIR = ROOT / "data/benchmarks"
MODELS_DIR = ROOT / "models"
FINETUNED_CKPT_DIR = MODELS_DIR / "checkpoints/indobert_multidomain"

EMBEDDING_MODEL_ID = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
INDOBERT_BASE_ID = "mdhugol/indonesia-bert-sentiment-classification"
INDOBERTWEET_ID = "Aardiiiiy/indobertweet-base-Indonesian-sentiment-analysis"

HUMAN_DOMAINS = ("smsa", "hoasa", "prdect_id")
ALL_DOMAINS = ("smsa", "hoasa", "prdect_id", "igar")
LABEL_TO_IDX = {label: i for i, label in enumerate(CANONICAL_LABELS)}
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
        normalized = {0: "positive", 1: "neutral", 2: "negative"}

    sanity = [
        ("Sangat bagus, memuaskan sekali, pelayanannya ramah dan cepat!", "positive"),
        ("Sangat buruk, rusak parah, lambat, dan sangat mengecewakan!", "negative"),
    ]
    encoded = tokenizer([s[0] for s in sanity], padding=True, truncation=True, max_length=MAX_LENGTH, return_tensors="pt")
    with torch.no_grad():
        logits = model(
            input_ids=encoded["input_ids"].to(device),
            attention_mask=encoded["attention_mask"].to(device),
        ).logits.cpu().numpy()
    preds = [normalized[int(i)] for i in np.argmax(logits, axis=-1)]
    if preds != [s[1] for s in sanity]:
        raise RuntimeError(f"Sanity check failed for {model.config._name_or_path}: {preds}")
    return normalized


def predict_canonical_logits(
    model: AutoModelForSequenceClassification,
    tokenizer: Any,
    texts: list[str],
    label_map: dict[int, str],
    device: torch.device,
    batch_size: int = 32,
) -> np.ndarray:
    label_to_col = {label: idx for idx, label in label_map.items()}
    order = [label_to_col[label] for label in CANONICAL_LABELS]
    chunks: list[np.ndarray] = []
    for start in range(0, len(texts), batch_size):
        batch = texts[start : start + batch_size]
        encoded = tokenizer(batch, padding=True, truncation=True, max_length=MAX_LENGTH, return_tensors="pt")
        with torch.no_grad():
            logits = model(
                input_ids=encoded["input_ids"].to(device),
                attention_mask=encoded["attention_mask"].to(device),
            ).logits.cpu().numpy()
        chunks.append(logits[:, order].astype(np.float64))
    return np.vstack(chunks)


def fit_temperature(logits: np.ndarray, gold_labels: list[str]) -> float:
    y = np.array([LABEL_TO_IDX[l] for l in gold_labels], dtype=np.int64)

    def nll(temp: float) -> float:
        probs = softmax_np(logits / temp)
        chosen = np.clip(probs[np.arange(len(y)), y], 1e-12, 1.0)
        return float(-np.mean(np.log(chosen)))

    res = minimize_scalar(nll, bounds=(0.5, 5.0), method="bounded")
    return round(float(res.x), 4)


def fit_class_bias(blended_calib_logits: np.ndarray, gold_labels: list[str]) -> list[float]:
    best_bias = [0.0, 0.0, 0.0]
    best_f1 = -1.0
    for neu_b in (0.0, 0.15, 0.30, 0.45):
        for neg_b in (0.0, 0.10, 0.20):
            bias = np.array([0.0, neu_b, neg_b], dtype=np.float64)
            preds = [CANONICAL_LABELS[int(i)] for i in np.argmax(blended_calib_logits + bias[None, :], axis=-1)]
            score = float(f1_score(gold_labels, preds, labels=list(CANONICAL_LABELS), average="macro", zero_division=0))
            if score > best_f1 + 1e-4:
                best_f1 = score
                best_bias = [0.0, neu_b, neg_b]
    return best_bias


def score_probs(probs: np.ndarray, gold_labels: list[str]) -> dict[str, Any]:
    preds = [CANONICAL_LABELS[int(i)] for i in np.argmax(probs, axis=-1)]
    present = [l for l in CANONICAL_LABELS if l in set(gold_labels)]
    rep = classification_report(gold_labels, preds, labels=present, output_dict=True, zero_division=0)
    return {
        "rows": len(gold_labels),
        "present_labels": present,
        "accuracy": round(float(accuracy_score(gold_labels, preds)), 4),
        "macro_f1": round(float(rep["macro avg"]["f1-score"]), 4),
        "per_class_f1": {l: round(float(rep[l]["f1-score"]), 4) for l in present},
        "per_class_precision": {l: round(float(rep[l]["precision"]), 4) for l in present},
        "per_class_recall": {l: round(float(rep[l]["recall"]), 4) for l in present},
    }


def summarize_strategy(
    name: str,
    domain_probs: dict[str, np.ndarray],
    datasets: dict[str, tuple[list[str], list[str]]],
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    domains = {d: score_probs(domain_probs[d], datasets[d][1]) for d in ALL_DOMAINS}
    human_mean = round(float(np.mean([domains[d]["macro_f1"] for d in HUMAN_DOMAINS])), 4)
    all_mean = round(float(np.mean([domains[d]["macro_f1"] for d in ALL_DOMAINS])), 4)
    print(
        f"  [{name:32s}] human_f1={human_mean:.4f} | "
        f"smsa={domains['smsa']['macro_f1']:.4f} (neu_R={domains['smsa']['per_class_recall']['neutral']:.2f}, neu_F1={domains['smsa']['per_class_f1']['neutral']:.2f}) | "
        f"hoasa={domains['hoasa']['macro_f1']:.4f} (neg_R={domains['hoasa']['per_class_recall']['negative']:.2f}) | "
        f"prdect={domains['prdect_id']['macro_f1']:.4f} | "
        f"igar={domains['igar']['macro_f1']:.4f}"
    )
    out: dict[str, Any] = {
        "name": name,
        "human_mean_macro_f1": human_mean,
        "all_mean_macro_f1": all_mean,
        "domains": domains,
    }
    if extra:
        out.update(extra)
    return out


def tokenize_fast(tok: Tokenizer, texts: list[str], max_length: int) -> tuple[np.ndarray, np.ndarray]:
    tok.enable_truncation(max_length=max_length)
    encs = tok.encode_batch(texts)
    return (
        np.array([e.ids for e in encs], dtype=np.int64),
        np.array([e.attention_mask for e in encs], dtype=np.int64),
    )


def ensure_embedding_onnx() -> dict[str, Any]:
    manifest_path = MODELS_DIR / "manifest.json"
    emb_onnx = MODELS_DIR / "embedding/model.onnx"
    if manifest_path.exists() and emb_onnx.exists():
        old = json.loads(manifest_path.read_text(encoding="utf-8")).get("embedding", {})
        if old.get("sha256") == sha256_file(emb_onnx):
            print("[skip] embedding ONNX already verified & up-to-date")
            return old

    out_dir = MODELS_DIR / "embedding"
    out_dir.mkdir(parents=True, exist_ok=True)
    hf_tok = AutoTokenizer.from_pretrained(EMBEDDING_MODEL_ID, use_fast=True)
    base_model = AutoModel.from_pretrained(EMBEDDING_MODEL_ID).eval().cpu()
    wrapper = EmbeddingOnnxWrapper(base_model).eval()
    sample_texts = ["Toilet umum kotor.", "Parkir motor mahal.", "Makanannya enak."]
    encoded = hf_tok(sample_texts, padding=True, truncation=True, max_length=MAX_LENGTH, return_tensors="pt")
    with torch.no_grad():
        torch_emb = mean_pool_and_normalize(wrapper(encoded["input_ids"], encoded["attention_mask"]).numpy(), encoded["attention_mask"].numpy())

    torch.onnx.export(
        wrapper,
        (encoded["input_ids"][:2], encoded["attention_mask"][:2]),
        str(emb_onnx),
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
    ort_ids, ort_mask = tokenize_fast(tok, sample_texts, MAX_LENGTH)
    ort_out = ort.InferenceSession(str(emb_onnx), providers=["CPUExecutionProvider"]).run(
        None, {"input_ids": ort_ids, "attention_mask": ort_mask}
    )[0]
    ort_emb = mean_pool_and_normalize(ort_out, ort_mask)
    min_cos = float(np.min(np.sum(torch_emb * ort_emb, axis=1)))
    if min_cos < 0.999:
        raise RuntimeError(f"Embedding parity failed: {min_cos}")
    return {
        "model_id": EMBEDDING_MODEL_ID,
        "onnx_file": "embedding/model.onnx",
        "tokenizer_file": "embedding/tokenizer.json",
        "pad_id": int(pad_id),
        "pad_token": str(pad_tok),
        "sha256": sha256_file(emb_onnx),
        "size_mb": round(emb_onnx.stat().st_size / (1024 * 1024), 2),
        "max_length": MAX_LENGTH,
        "embedding_dim": int(ort_emb.shape[1]),
        "parity_cosine_min": round(min_cos, 6),
    }


def export_sentiment_member_onnx(
    member_name: str,
    source_path_or_id: str,
    display_model_id: str,
    weight: float,
    temperature: float,
    label_map: dict[int, str],
    parity_texts: list[str],
) -> dict[str, Any]:
    rel_dir = Path("sentiment") / member_name
    out_dir = MODELS_DIR / rel_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = out_dir / "model.onnx"

    print(f"\n[export] member '{member_name}' <- {display_model_id} (w={weight}, T={temperature})")
    hf_tok = AutoTokenizer.from_pretrained(source_path_or_id, use_fast=True)
    base_model = AutoModelForSequenceClassification.from_pretrained(source_path_or_id).eval().cpu()
    wrapper = SentimentOnnxWrapper(base_model).eval()

    encoded = hf_tok(parity_texts, padding=True, truncation=True, max_length=MAX_LENGTH, return_tensors="pt")
    with torch.no_grad():
        torch_probs = softmax_np(wrapper(encoded["input_ids"], encoded["attention_mask"]).numpy())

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
    str_lmap = {str(k): v for k, v in label_map.items()}
    (out_dir / "label_map.json").write_text(json.dumps(str_lmap, indent=2) + "\n", encoding="utf-8")

    pad_id = hf_tok.pad_token_id if hf_tok.pad_token_id is not None else 0
    pad_tok = hf_tok.pad_token or "[PAD]"
    tok = Tokenizer.from_file(str(out_dir / "tokenizer.json"))
    tok.enable_padding(pad_id=pad_id, pad_token=pad_tok)
    ort_ids, ort_mask = tokenize_fast(tok, parity_texts, MAX_LENGTH)
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    ort_probs = softmax_np(sess.run(None, {"input_ids": ort_ids, "attention_mask": ort_mask})[0])

    agreement = float(np.mean(np.argmax(torch_probs, axis=-1) == np.argmax(ort_probs, axis=-1)))
    max_diff = float(np.max(np.abs(torch_probs - ort_probs)))
    print(f"[parity] {member_name} agreement={agreement:.4f}, max_prob_diff={max_diff:.6f}")
    if agreement < 1.0 or max_diff >= 1e-3:
        raise RuntimeError(f"Parity failed for {member_name}: {agreement}, {max_diff}")

    bench_texts = (parity_texts * 2)[:32]
    b_ids, b_mask = tokenize_fast(tok, bench_texts, MAX_LENGTH)
    sess.run(None, {"input_ids": b_ids, "attention_mask": b_mask})
    t0 = time.perf_counter()
    for _ in range(3):
        sess.run(None, {"input_ids": b_ids, "attention_mask": b_mask})
    cpu_ms = round(((time.perf_counter() - t0) / 3.0) * 1000.0, 1)

    return {
        "name": member_name,
        "weight": float(weight),
        "temperature": float(temperature),
        "model_id": display_model_id,
        "onnx_file": str(rel_dir / "model.onnx"),
        "tokenizer_file": str(rel_dir / "tokenizer.json"),
        "label_map_file": str(rel_dir / "label_map.json"),
        "pad_id": int(pad_id),
        "pad_token": str(pad_tok),
        "labels": [label_map[i] for i in sorted(label_map)],
        "sha256": sha256_file(onnx_path),
        "size_mb": round(onnx_path.stat().st_size / (1024 * 1024), 2),
        "max_length": MAX_LENGTH,
        "parity_label_agreement": round(agreement, 4),
        "parity_max_prob_diff": round(max_diff, 6),
        "cpu_ms_per_32": cpu_ms,
    }


def main() -> None:
    datasets = {
        "smsa": load_benchmark_csv(BENCHMARK_RAW_DIR / "smsa_valid_300.csv"),
        "hoasa": load_benchmark_csv(BENCHMARK_RAW_DIR / "hoasa_valid_test.csv"),
        "prdect_id": load_benchmark_csv(BENCHMARK_RAW_DIR / "prdect_id_test_300.csv"),
        "igar": load_benchmark_csv(BENCHMARK_RAW_DIR / "igar_test_300.csv"),
    }
    calib_texts, calib_labels = load_benchmark_csv(BENCHMARK_RAW_DIR / "smsa_calib.csv")

    device = torch.device("mps") if torch.backends.mps.is_available() else torch.device("cpu")
    sources: dict[str, tuple[str, str]] = {
        "baseline_indobert": (INDOBERT_BASE_ID, INDOBERT_BASE_ID),
        "indobertweet": (INDOBERTWEET_ID, INDOBERTWEET_ID),
    }
    if FINETUNED_CKPT_DIR.exists():
        sources["finetuned_indobert"] = (
            str(FINETUNED_CKPT_DIR),
            "svara/indobert-multidomain-top6",
        )

    logits_by_model: dict[str, dict[str, np.ndarray]] = {}
    calib_logits: dict[str, np.ndarray] = {}
    temps: dict[str, float] = {}
    label_maps: dict[str, dict[int, str]] = {}

    for key, (src, disp) in sources.items():
        print(f"\n[eval] loading {key} ({disp}) on {device} ...")
        tok = AutoTokenizer.from_pretrained(src, use_fast=True)
        mdl = AutoModelForSequenceClassification.from_pretrained(src).eval().to(device)
        lmap = resolve_and_verify_label_map(mdl, tok, device)
        label_maps[key] = lmap

        c_logits = predict_canonical_logits(mdl, tok, calib_texts, lmap, device)
        calib_logits[key] = c_logits
        temps[key] = fit_temperature(c_logits, calib_labels)
        print(f"  fitted temperature T={temps[key]:.4f} on smsa_calib ({len(calib_texts)} rows)")

        logits_by_model[key] = {
            d: predict_canonical_logits(mdl, tok, datasets[d][0], lmap, device)
            for d in ALL_DOMAINS
        }

    print("\n=== Strategy Comparison (0% leakage to test benchmarks) ===")
    strategies: list[dict[str, Any]] = []

    # 1-3: Single models
    for key in sources:
        dom_probs = {d: softmax_np(logits_by_model[key][d]) for d in ALL_DOMAINS}
        strategies.append(
            summarize_strategy(
                key,
                dom_probs,
                datasets,
                extra={
                    "mode": "single",
                    "blending": "prob",
                    "class_bias": [0.0, 0.0, 0.0],
                    "member_specs": [(key, 1.0, 1.0)],
                },
            )
        )

    # 4: Baseline prob ensemble (0.6 baseline_indobert + 0.4 indobertweet)
    base_prob_ens = {
        d: 0.6 * softmax_np(logits_by_model["baseline_indobert"][d])
        + 0.4 * softmax_np(logits_by_model["indobertweet"][d])
        for d in ALL_DOMAINS
    }
    strategies.append(
        summarize_strategy(
            "baseline_ensemble_prob",
            base_prob_ens,
            datasets,
            extra={
                "mode": "ensemble",
                "blending": "prob",
                "class_bias": [0.0, 0.0, 0.0],
                "member_specs": [("baseline_indobert", 0.6, 1.0), ("indobertweet", 0.4, 1.0)],
            },
        )
    )

    # 5-6: Temperature-scaled logit blending ensembles (baseline + fine-tuned)
    for bert_key, label_prefix in [
        ("baseline_indobert", "baseline_ensemble_logit_temp"),
        ("finetuned_indobert", "finetuned_ensemble_logit_temp"),
    ]:
        if bert_key not in logits_by_model:
            continue
        t_bert = temps[bert_key]
        t_tweet = temps["indobertweet"]
        for w_bert, w_tweet in ((0.6, 0.4), (0.55, 0.45), (0.65, 0.35)):
            c_blend = w_bert * (calib_logits[bert_key] / t_bert) + w_tweet * (calib_logits["indobertweet"] / t_tweet)
            bias = fit_class_bias(c_blend, calib_labels)
            bias_arr = np.array(bias, dtype=np.float64)
            dom_probs = {
                d: softmax_np(
                    w_bert * (logits_by_model[bert_key][d] / t_bert)
                    + w_tweet * (logits_by_model["indobertweet"][d] / t_tweet)
                    + bias_arr[None, :]
                )
                for d in ALL_DOMAINS
            }
            strategies.append(
                summarize_strategy(
                    f"{label_prefix}_{w_bert:.2f}",
                    dom_probs,
                    datasets,
                    extra={
                        "mode": "ensemble",
                        "blending": "logit_temp",
                        "class_bias": bias,
                        "member_specs": [(bert_key, w_bert, t_bert), ("indobertweet", w_tweet, t_tweet)],
                    },
                )
            )

    eligible = [
        s
        for s in strategies
        if s["domains"]["smsa"]["per_class_f1"]["neutral"] >= 0.88
        and s["domains"]["hoasa"]["per_class_f1"]["negative"] >= 0.88
    ]
    winner = max(eligible or strategies, key=lambda s: s["human_mean_macro_f1"])
    print(
        f"\n[winner] {winner['name']} (mode={winner['mode']}, blending={winner['blending']}, "
        f"human_mean_macro_f1={winner['human_mean_macro_f1']}, all_mean_macro_f1={winner['all_mean_macro_f1']})"
    )

    benchmark_report = {
        "max_length": MAX_LENGTH,
        "normalization": "normalize_for_model (slang + elongation + html/url/mention cleanup)",
        "calibration_split": f"smsa_calib.csv ({len(calib_texts)} rows, disjoint from all test benchmarks)",
        "selection_policy": "highest human_mean_macro_f1 (smsa + hoasa + prdect_id) with smsa.neutral_f1 >= 0.88 and hoasa.negative_f1 >= 0.88",
        "selected_mode": winner["mode"],
        "selected_blending": winner["blending"],
        "selected_class_bias": winner["class_bias"],
        "winner_model_id": winner["name"],
        "winner_human_mean_macro_f1": winner["human_mean_macro_f1"],
        "winner_all_mean_macro_f1": winner["all_mean_macro_f1"],
        "temperatures": temps,
        "candidates": [s for s in strategies if s["mode"] == "single"],
        "ensembles": [s for s in strategies if s["mode"] == "ensemble"],
    }
    BENCHMARK_META_DIR.mkdir(parents=True, exist_ok=True)
    report_path = BENCHMARK_META_DIR / "sentiment_benchmark.json"
    report_path.write_text(json.dumps(benchmark_report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[ok] wrote {report_path.relative_to(ROOT)}")

    parity_texts = datasets["smsa"][0][:10] + datasets["hoasa"][0][:10] + datasets["igar"][0][:10]
    embedding_meta = ensure_embedding_onnx()

    exported_members: list[dict[str, Any]] = []
    for key, weight, temp in winner["member_specs"]:
        src, disp = sources[key]
        short_name = "indobertweet" if key == "indobertweet" else "indobert"
        exported_members.append(
            export_sentiment_member_onnx(
                member_name=short_name,
                source_path_or_id=src,
                display_model_id=disp,
                weight=weight,
                temperature=temp,
                label_map=label_maps[key],
                parity_texts=parity_texts,
            )
        )

    manifest = {
        "version": "onnx-v3",
        "embedding": embedding_meta,
        "sentiment": {
            "mode": winner["mode"],
            "blending": winner["blending"],
            "class_bias": winner["class_bias"],
            "labels": list(CANONICAL_LABELS),
            "members": exported_members,
        },
        "benchmark_summary": {
            "selected_mode": winner["mode"],
            "selected_blending": winner["blending"],
            "winner_model_id": winner["name"],
            "human_mean_macro_f1": winner["human_mean_macro_f1"],
            "all_mean_macro_f1": winner["all_mean_macro_f1"],
            "domains": {
                name: {
                    "accuracy": metrics["accuracy"],
                    "macro_f1": metrics["macro_f1"],
                    "per_class_f1": metrics["per_class_f1"],
                    "per_class_recall": metrics["per_class_recall"],
                }
                for name, metrics in winner["domains"].items()
            },
        },
    }
    manifest_path = MODELS_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\n[ok] wrote {manifest_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
