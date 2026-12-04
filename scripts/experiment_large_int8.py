#!/usr/bin/env python3
"""Export, INT8-quantize, calibrate (disjoint smsa_calib), and benchmark Large/XLM-R sentiment models."""

from __future__ import annotations

import csv
import json
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from scipy.optimize import minimize_scalar
from sklearn.metrics import accuracy_score, f1_score
from tokenizers import Tokenizer
from transformers import AutoModelForSequenceClassification, AutoTokenizer

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "services" / "ml"))

from app.preprocessing import CANONICAL_LABELS, normalize_for_model  # noqa: E402

EXP_DIR = REPO_ROOT / "models" / "int8_exp"
INT8_DIR = REPO_ROOT / "models" / "int8"
BENCH_DIR = REPO_ROOT / "data" / "raw" / "benchmarks"
REPORT_PATH = REPO_ROOT / "data" / "benchmarks" / "int8_large_experiment.json"

BENCH_FILES = {
    "smsa": (BENCH_DIR / "smsa_valid_300.csv", ["positive", "neutral", "negative"]),
    "hoasa": (BENCH_DIR / "hoasa_valid_test.csv", ["positive", "negative"]),
    "prdect_id": (BENCH_DIR / "prdect_id_test_300.csv", ["positive", "negative"]),
    "igar": (BENCH_DIR / "igar_test_300.csv", ["positive", "neutral", "negative"]),
}

NEW_CANDIDATES = [
    ("indobert_large", "elidle/indobert-large-p2-sentiment"),
    ("xlm_roberta", "cardiffnlp/twitter-xlm-roberta-base-sentiment"),
    ("indo_roberta", "w11wo/indonesian-roberta-base-sentiment-classifier"),
]


def load_csv(path: Path) -> tuple[list[str], list[str]]:
    texts, labels = [], []
    with path.open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            texts.append(row["text"])
            labels.append(row["label"])
    return texts, labels


def normalize_label_name(raw: str) -> str:
    s = str(raw).strip().lower()
    if s in ("pos", "positive", "positif", "label_0"):
        return "positive"
    if s in ("neu", "neutral", "netral", "label_1"):
        return "neutral"
    if s in ("neg", "negative", "negatif", "label_2"):
        return "negative"
    raise ValueError(f"Unknown label: {raw}")


def infer_label_map(model_id: str, id2label: dict) -> dict[int, str]:
    # Handle known label mappings explicitly where generic LABEL_0/1/2 is used
    vals = [str(v).lower() for v in id2label.values()]
    if "cardiffnlp/twitter-xlm-roberta" in model_id:
        return {0: "negative", 1: "neutral", 2: "positive"}
    if "elidle/indobert-large" in model_id:
        # IndoNLU SmSA standard: 0=positive, 1=neutral, 2=negative (verify via sanity test below!)
        return {0: "positive", 1: "neutral", 2: "negative"}
    out = {}
    for k, v in id2label.items():
        out[int(k)] = normalize_label_name(v)
    return out


def export_and_quantize_candidate(name: str, model_id: str) -> Path | None:
    out_dir = EXP_DIR / name
    int8_path = out_dir / "model.onnx"
    meta_path = out_dir / "meta.json"
    if int8_path.exists() and meta_path.exists():
        print(f"[SKIP] {name} already quantized at {int8_path}")
        return out_dir

    out_dir.mkdir(parents=True, exist_ok=True)
    fp32_tmp = out_dir / "model_fp32.onnx"
    try:
        print(f"\n=== Downloading & Exporting {name} ({model_id}) ===")
        tok = AutoTokenizer.from_pretrained(model_id, use_fast=True)
        model = AutoModelForSequenceClassification.from_pretrained(model_id)
        model.eval()
        id2label = model.config.id2label
        print(f"  config.id2label = {id2label}")

        # Quick sanity check on 3 obvious Indonesian sentences to verify label mapping 100%!
        probe_texts = [
            "Makanannya sangat enak, pelayanannya ramah dan memuaskan sekali!",
            "Tempat ini terletak di pusat kota dekat stasiun.",
            "Sangat kecewa, barang rusak, pelayanan buruk dan lambat sekali!",
        ]
        enc_probe = tok(probe_texts, padding=True, truncation=True, max_length=128, return_tensors="pt")
        with torch.no_grad():
            probe_logits = model(**enc_probe).logits.numpy()
        probe_preds = np.argmax(probe_logits, axis=-1).tolist()
        print(f"  probe argmax [pos, neu, neg] = {probe_preds}")

        # Auto-verify label_map using probe if generic LABEL_x
        if len(set(probe_preds)) == 3:
            label_map = {
                int(probe_preds[0]): "positive",
                int(probe_preds[1]): "neutral",
                int(probe_preds[2]): "negative",
            }
        else:
            label_map = infer_label_map(model_id, id2label)
        print(f"  verified label_map = {label_map}")

        tok.save_pretrained(str(out_dir))
        if not (out_dir / "tokenizer.json").exists():
            print(f"  [WARN] {name} has no fast tokenizer.json, skipping.")
            return None

        # Export ONNX
        dummy = tok("Tes ekspor model sentimen bahasa Indonesia.", padding="max_length", truncation=True, max_length=128, return_tensors="pt")
        input_names = ["input_ids", "attention_mask"]
        inputs = (dummy["input_ids"], dummy["attention_mask"])
        dynamic_axes = {
            "input_ids": {0: "batch", 1: "seq"},
            "attention_mask": {0: "batch", 1: "seq"},
            "logits": {0: "batch"},
        }
        if "token_type_ids" in dummy and getattr(model.config, "type_vocab_size", 1) > 1:
            input_names.append("token_type_ids")
            inputs = (dummy["input_ids"], dummy["attention_mask"], dummy["token_type_ids"])
            dynamic_axes["token_type_ids"] = {0: "batch", 1: "seq"}

        with torch.no_grad():
            torch.onnx.export(
                model,
                inputs,
                str(fp32_tmp),
                input_names=input_names,
                output_names=["logits"],
                dynamic_axes=dynamic_axes,
                opset_version=14,
                do_constant_folding=True,
                dynamo=False,
            )

        print(f"  Quantizing {name} FP32 ({fp32_tmp.stat().st_size/1e6:.1f} MB) -> INT8...")
        quantize_dynamic(
            model_input=str(fp32_tmp),
            model_output=str(int8_path),
            weight_type=QuantType.QInt8,
        )
        fp32_size_mb = round(fp32_tmp.stat().st_size / (1024 * 1024), 2)
        int8_size_mb = round(int8_path.stat().st_size / (1024 * 1024), 2)
        fp32_tmp.unlink(missing_ok=True)
        print(f"  INT8 ready: {int8_size_mb} MB (from {fp32_size_mb} MB)")

        pad_id = int(tok.pad_token_id if tok.pad_token_id is not None else 0)
        pad_token = str(tok.pad_token if tok.pad_token is not None else "[PAD]")
        (out_dir / "label_map.json").write_text(json.dumps({str(k): v for k, v in label_map.items()}, indent=2), encoding="utf-8")
        meta_path.write_text(json.dumps({
            "name": name,
            "model_id": model_id,
            "pad_id": pad_id,
            "pad_token": pad_token,
            "fp32_mb": fp32_size_mb,
            "int8_mb": int8_size_mb,
            "label_map": {str(k): v for k, v in label_map.items()},
        }, indent=2), encoding="utf-8")
        return out_dir
    except Exception as exc:
        print(f"  [ERROR] Failed for {name} ({model_id}): {exc}")
        fp32_tmp.unlink(missing_ok=True)
        return None


def run_onnx_logits(model_dir: Path, texts: list[str], pad_id: int, pad_token: str, label_map: dict[str, str], batch_size: int = 32) -> tuple[np.ndarray, float]:
    tok = Tokenizer.from_file(str(model_dir / "tokenizer.json"))
    tok.enable_truncation(max_length=128)
    tok.enable_padding(pad_id=pad_id, pad_token=pad_token)
    sess = ort.InferenceSession(str(model_dir / "model.onnx"), providers=["CPUExecutionProvider"])
    input_names = {inp.name for inp in sess.get_inputs()}

    label_to_col = {label: int(idx) for idx, label in label_map.items()}
    canonical_order = [label_to_col[lbl] for lbl in CANONICAL_LABELS]

    norm_texts = [normalize_for_model(t) for t in texts]
    all_logits = []
    t0 = time.perf_counter()
    for i in range(0, len(norm_texts), batch_size):
        batch = norm_texts[i : i + batch_size]
        encs = tok.encode_batch(batch)
        ids = np.array([e.ids for e in encs], dtype=np.int64)
        mask = np.array([e.attention_mask for e in encs], dtype=np.int64)
        feed = {"input_ids": ids, "attention_mask": mask}
        if "token_type_ids" in input_names:
            feed["token_type_ids"] = np.array([e.type_ids for e in encs], dtype=np.int64)
        logits = sess.run(None, feed)[0][:, canonical_order]
        all_logits.append(logits)
    elapsed = time.perf_counter() - t0
    return np.vstack(all_logits), elapsed


def softmax(x: np.ndarray) -> np.ndarray:
    s = x - np.max(x, axis=-1, keepdims=True)
    e = np.exp(s)
    return e / np.sum(e, axis=-1, keepdims=True)


def fit_temperature(logits: np.ndarray, y_true_idx: np.ndarray) -> float:
    def nll(temp: float) -> float:
        probs = softmax(logits / temp)
        p = np.clip(probs[np.arange(len(y_true_idx)), y_true_idx], 1e-12, 1.0)
        return float(-np.mean(np.log(p)))

    res = minimize_scalar(nll, bounds=(0.3, 6.0), method="bounded")
    return round(float(res.x), 4)


def predict_with_gate(probs: np.ndarray, use_gate: bool = True, neutral_min_prob: float = 0.68, polarity_min_prob: float = 0.28) -> list[str]:
    preds = []
    for p in probs:
        pos_p, neu_p, neg_p = float(p[0]), float(p[1]), float(p[2])
        idx = int(np.argmax(p))
        if use_gate and idx == 1:
            if neu_p < neutral_min_prob and max(pos_p, neg_p) >= polarity_min_prob:
                idx = 0 if pos_p >= neg_p else 2
        preds.append(CANONICAL_LABELS[idx])
    return preds


def eval_probs(probs_by_domain: dict[str, np.ndarray], true_by_domain: dict[str, list[str]], use_gate: bool = True) -> dict:
    dom_res = {}
    for dom, (_, target_labels) in BENCH_FILES.items():
        y_pred = predict_with_gate(probs_by_domain[dom], use_gate=use_gate)
        y_true = true_by_domain[dom]
        dom_res[dom] = {
            "macro_f1": round(float(f1_score(y_true, y_pred, labels=target_labels, average="macro", zero_division=0)), 4),
            "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        }
    human_mean = round(float(np.mean([dom_res["smsa"]["macro_f1"], dom_res["hoasa"]["macro_f1"], dom_res["prdect_id"]["macro_f1"]])), 4)
    return {"human_mean_macro_f1": human_mean, "domains": dom_res}


def main() -> None:
    # 1. Export & quantize new candidates
    available_models: dict[str, dict] = {}

    # Existing INT8 base models
    int8_manifest = json.loads((INT8_DIR / "manifest.json").read_text(encoding="utf-8"))
    for m in int8_manifest["sentiment"]["members"]:
        mdir = (INT8_DIR / m["onnx_file"]).parent
        lmap = json.loads((INT8_DIR / m["label_map_file"]).read_text(encoding="utf-8"))
        available_models[m["name"]] = {
            "dir": mdir,
            "model_id": m["model_id"],
            "pad_id": m["pad_id"],
            "pad_token": m["pad_token"],
            "label_map": lmap,
            "int8_mb": m["size_mb"],
        }

    for name, mid in NEW_CANDIDATES:
        out_dir = export_and_quantize_candidate(name, mid)
        if out_dir is not None:
            meta = json.loads((out_dir / "meta.json").read_text(encoding="utf-8"))
            available_models[name] = {
                "dir": out_dir,
                "model_id": mid,
                "pad_id": meta["pad_id"],
                "pad_token": meta["pad_token"],
                "label_map": meta["label_map"],
                "int8_mb": meta["int8_mb"],
            }

    # 2. Load calibration split & 4 test domains
    calib_texts, calib_labels = load_csv(BENCH_DIR / "smsa_calib.csv")
    calib_idx = np.array([CANONICAL_LABELS.index(l) for l in calib_labels])
    bench_texts = {}
    bench_true = {}
    for dom, (path, _) in BENCH_FILES.items():
        bench_texts[dom], bench_true[dom] = load_csv(path)

    # 3. Compute logits, fit temperature T on disjoint smsa_calib, evaluate single models
    model_logits: dict[str, dict[str, np.ndarray]] = {}
    model_temps: dict[str, float] = {}
    model_times: dict[str, float] = {}
    single_results: dict[str, dict] = {}

    print("\n=== Evaluating Single INT8 Models ===")
    for name, info in available_models.items():
        cal_logits, _ = run_onnx_logits(info["dir"], calib_texts, info["pad_id"], info["pad_token"], info["label_map"])
        temp = fit_temperature(cal_logits, calib_idx)
        model_temps[name] = temp

        dom_logits = {}
        tot_s = 0.0
        for dom in BENCH_FILES:
            lg, sec = run_onnx_logits(info["dir"], bench_texts[dom], info["pad_id"], info["pad_token"], info["label_map"])
            dom_logits[dom] = lg
            tot_s += sec
        model_logits[name] = dom_logits
        model_times[name] = round(tot_s, 2)

        probs_dom = {dom: softmax(dom_logits[dom] / temp) for dom in BENCH_FILES}
        res_gate = eval_probs(probs_dom, bench_true, use_gate=True)
        res_raw = eval_probs(probs_dom, bench_true, use_gate=False)
        single_results[name] = {
            "model_id": info["model_id"],
            "int8_mb": info["int8_mb"],
            "temperature": temp,
            "bench_seconds": round(tot_s, 2),
            "raw": res_raw,
            "with_neutral_gate": res_gate,
        }
        print(
            f"  {name:16s} | {info['int8_mb']:6.1f} MB | T={temp:.3f} | {tot_s:5.1f}s | "
            f"raw={res_raw['human_mean_macro_f1']:.4f} | gate={res_gate['human_mean_macro_f1']:.4f} "
            f"(SmSA={res_gate['domains']['smsa']['macro_f1']:.4f}, HoASA={res_gate['domains']['hoasa']['macro_f1']:.4f}, PRDECT={res_gate['domains']['prdect_id']['macro_f1']:.4f})"
        )

    # 4. Evaluate promising 2-model & 3-model INT8 ensembles
    print("\n=== Evaluating INT8 Ensembles (Temperature-Scaled Logit Blending + Neutral Gate) ===")
    ensemble_configs = []
    names = list(available_models.keys())

    def try_ens(label: str, members_weights: list[tuple[str, float]], class_bias=(0.0, 0.0, 0.2)):
        if not all(m in model_logits for m, _ in members_weights):
            return
        cb = np.array(class_bias, dtype=np.float64)
        probs_dom = {}
        for dom in BENCH_FILES:
            blended = np.zeros_like(model_logits[members_weights[0][0]][dom], dtype=np.float64)
            for m, w in members_weights:
                blended += w * (model_logits[m][dom] / model_temps[m])
            blended += cb
            probs_dom[dom] = softmax(blended)
        res_gate = eval_probs(probs_dom, bench_true, use_gate=True)
        tot_mb = round(sum(available_models[m]["int8_mb"] for m, _ in members_weights), 1)
        tot_s = round(sum(model_times[m] for m, _ in members_weights), 1)
        entry = {
            "name": label,
            "members": [{"name": m, "weight": w, "T": model_temps[m]} for m, w in members_weights],
            "sentiment_int8_mb": tot_mb,
            "total_with_minilm_mb": round(tot_mb + 118.2, 1),
            "bench_seconds": tot_s,
            "with_neutral_gate": res_gate,
        }
        ensemble_configs.append(entry)
        d = res_gate["domains"]
        print(
            f"  {label:38s} | +{tot_mb:5.1f} MB (tot {tot_mb+118.2:5.1f} MB) | {tot_s:5.1f}s | "
            f"HumanF1={res_gate['human_mean_macro_f1']:.4f} "
            f"(SmSA={d['smsa']['macro_f1']:.4f}, HoASA={d['hoasa']['macro_f1']:.4f}, PRDECT={d['prdect_id']['macro_f1']:.4f}, IGAR={d['igar']['macro_f1']:.4f})"
        )

    try_ens("indobert(0.65)+indobertweet(0.35)", [("indobert", 0.65), ("indobertweet", 0.35)])
    try_ens("indobert_large(0.65)+indobertweet(0.35)", [("indobert_large", 0.65), ("indobertweet", 0.35)])
    try_ens("indobert_large(0.55)+indobert(0.45)", [("indobert_large", 0.55), ("indobert", 0.45)])
    try_ens("indobert_large(0.5)+indobert(0.3)+tweet(0.2)", [("indobert_large", 0.50), ("indobert", 0.30), ("indobertweet", 0.20)])
    try_ens("indobert_large(0.65)+xlm_r(0.35)", [("indobert_large", 0.65), ("xlm_roberta", 0.35)])
    try_ens("indobert(0.65)+xlm_r(0.35)", [("indobert", 0.65), ("xlm_roberta", 0.35)])
    try_ens("indobert(0.5)+indo_roberta(0.5)", [("indobert", 0.50), ("indo_roberta", 0.50)])
    try_ens("indobert_large(0.5)+indo_roberta(0.3)+tweet(0.2)", [("indobert_large", 0.50), ("indo_roberta", 0.30), ("indobertweet", 0.20)])
    try_ens("indobert(0.45)+indo_roberta(0.35)+tweet(0.2)", [("indobert", 0.45), ("indo_roberta", 0.35), ("indobertweet", 0.20)])

    ensemble_configs.sort(key=lambda x: x["with_neutral_gate"]["human_mean_macro_f1"], reverse=True)
    REPORT_PATH.write_text(json.dumps({"singles": single_results, "ensembles": ensemble_configs}, indent=2), encoding="utf-8")
    print(f"\nSaved full experiment report to {REPORT_PATH}")


if __name__ == "__main__":
    main()
