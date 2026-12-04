#!/usr/bin/env python3
"""Export & INT8-quantize SVARA AI v4 default models (MiniLM + IndoBERT-Large + IndoBERT-Base)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import AutoModel, AutoModelForSequenceClassification, AutoTokenizer

REPO_ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = REPO_ROOT / "models"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class _MeanPoolWrapper(torch.nn.Module):
    def __init__(self, base: torch.nn.Module) -> None:
        super().__init__()
        self.base = base

    def forward(self, input_ids: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
        out = self.base(input_ids=input_ids, attention_mask=attention_mask)
        token_emb = out.last_hidden_state
        mask = attention_mask.unsqueeze(-1).expand(token_emb.size()).float()
        pooled = (token_emb * mask).sum(dim=1) / torch.clamp(mask.sum(dim=1), min=1e-9)
        return torch.nn.functional.normalize(pooled, p=2, dim=1)


def export_embedding_int8() -> dict:
    model_id = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    out_dir = MODELS_DIR / "embedding"
    out_dir.mkdir(parents=True, exist_ok=True)
    fp32_tmp = out_dir / "model_fp32.onnx"
    int8_path = out_dir / "model.onnx"

    print(f"Exporting & quantizing embedding: {model_id}")
    tok = AutoTokenizer.from_pretrained(model_id, use_fast=True)
    tok.save_pretrained(str(out_dir))
    base = AutoModel.from_pretrained(model_id)
    base.eval()
    wrapper = _MeanPoolWrapper(base)
    dummy = tok("Tes ekspor embedding bahasa Indonesia.", padding="max_length", truncation=True, max_length=128, return_tensors="pt")
    with torch.no_grad():
        torch.onnx.export(
            wrapper,
            (dummy["input_ids"], dummy["attention_mask"]),
            str(fp32_tmp),
            input_names=["input_ids", "attention_mask"],
            output_names=["sentence_embedding"],
            dynamic_axes={"input_ids": {0: "batch", 1: "seq"}, "attention_mask": {0: "batch", 1: "seq"}, "sentence_embedding": {0: "batch"}},
            opset_version=14,
            do_constant_folding=True,
            dynamo=False,
        )
    quantize_dynamic(str(fp32_tmp), str(int8_path), weight_type=QuantType.QInt8)
    fp32_tmp.unlink(missing_ok=True)
    return {
        "model_id": model_id,
        "onnx_file": "embedding/model.onnx",
        "tokenizer_file": "embedding/tokenizer.json",
        "pad_id": int(tok.pad_token_id if tok.pad_token_id is not None else 1),
        "pad_token": str(tok.pad_token or "<pad>"),
        "sha256": sha256_file(int8_path),
        "size_mb": round(int8_path.stat().st_size / (1024 * 1024), 2),
        "max_length": 128,
        "embedding_dim": 384,
    }


def export_sentiment_int8(name: str, model_id: str, weight: float, temperature: float) -> dict:
    out_dir = MODELS_DIR / "sentiment" / name
    out_dir.mkdir(parents=True, exist_ok=True)
    fp32_tmp = out_dir / "model_fp32.onnx"
    int8_path = out_dir / "model.onnx"

    print(f"Exporting & quantizing sentiment [{name}]: {model_id}")
    tok = AutoTokenizer.from_pretrained(model_id, use_fast=True)
    tok.save_pretrained(str(out_dir))
    model = AutoModelForSequenceClassification.from_pretrained(model_id)
    model.eval()
    dummy = tok("Tes ekspor model sentimen bahasa Indonesia.", padding="max_length", truncation=True, max_length=128, return_tensors="pt")
    input_names = ["input_ids", "attention_mask"]
    inputs = (dummy["input_ids"], dummy["attention_mask"])
    dynamic_axes = {"input_ids": {0: "batch", 1: "seq"}, "attention_mask": {0: "batch", 1: "seq"}, "logits": {0: "batch"}}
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
    quantize_dynamic(str(fp32_tmp), str(int8_path), weight_type=QuantType.QInt8)
    fp32_tmp.unlink(missing_ok=True)

    label_map = {"0": "positive", "1": "neutral", "2": "negative"}
    (out_dir / "label_map.json").write_text(json.dumps(label_map, indent=2), encoding="utf-8")

    return {
        "name": name,
        "weight": weight,
        "temperature": temperature,
        "model_id": model_id,
        "onnx_file": f"sentiment/{name}/model.onnx",
        "tokenizer_file": f"sentiment/{name}/tokenizer.json",
        "label_map_file": f"sentiment/{name}/label_map.json",
        "pad_id": int(tok.pad_token_id if tok.pad_token_id is not None else 0),
        "pad_token": str(tok.pad_token or "[PAD]"),
        "labels": ["positive", "neutral", "negative"],
        "sha256": sha256_file(int8_path),
        "size_mb": round(int8_path.stat().st_size / (1024 * 1024), 2),
        "max_length": 128,
    }


def main() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    emb_meta = export_embedding_int8()
    m_large = export_sentiment_int8("indobert_large", "elidle/indobert-large-p2-sentiment", 0.55, 3.736)
    m_base = export_sentiment_int8("indobert", "mdhugol/indonesia-bert-sentiment-classification", 0.45, 1.265)

    manifest = {
        "version": "onnx-v4-int8-option-c",
        "embedding": emb_meta,
        "sentiment": {
            "mode": "ensemble",
            "blending": "logit_temp",
            "class_bias": [0.0, 0.0, 0.2],
            "neutral_gate": {"neutral_min_prob": 0.68, "polarity_min_prob": 0.28},
            "labels": ["positive", "neutral", "negative"],
            "members": [m_large, m_base],
        },
        "benchmark_summary": {
            "selected_mode": "ensemble",
            "selected_blending": "logit_temp",
            "winner_model_id": "int8_indobert_large_0.55_indobert_0.45",
            "human_mean_macro_f1": 0.8994,
            "domains": {
                "smsa": {"macro_f1": 0.9125},
                "hoasa": {"macro_f1": 0.8244},
                "prdect_id": {"macro_f1": 0.9613},
                "igar": {"macro_f1": 0.5655},
            },
        },
    }
    (MODELS_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Done! Exported onnx-v4-int8-option-c to {MODELS_DIR}/manifest.json")


if __name__ == "__main__":
    main()
