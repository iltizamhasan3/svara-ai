"""Standalone ONNX Runtime sentiment engine supporting single, prob-voting, and temperature-scaled logit blending."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from app.preprocessing import CANONICAL_LABELS, normalize_for_model, normalize_text


class SentimentPredictor(Protocol):
    @property
    def mode(self) -> str: ...

    @property
    def model_ids(self) -> list[str]: ...

    def model_info(self) -> dict[str, Any]: ...

    def predict(self, texts: list[str], batch_size: int = 16) -> list[dict[str, Any]]: ...


@dataclass
class _OnnxMember:
    name: str
    model_id: str
    weight: float
    temperature: float
    max_length: int
    canonical_order: list[int]
    tokenizer: Tokenizer
    session: ort.InferenceSession


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


class OnnxSentimentEngine:
    """CPU sentiment classifier supporting single IndoBERT or calibrated IndoBERT + IndoBERTweet ensemble."""

    def __init__(self, models_dir: Path) -> None:
        self.models_dir = Path(models_dir)
        manifest_path = self.models_dir / "manifest.json"
        if not manifest_path.exists():
            raise FileNotFoundError(f"Model manifest not found at {manifest_path}")

        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        sent_meta = manifest["sentiment"]
        self._mode: str = str(sent_meta.get("mode", "single"))
        self._blending: str = str(sent_meta.get("blending", "prob"))
        raw_bias = sent_meta.get("class_bias", [0.0, 0.0, 0.0])
        self._class_bias = np.array([float(x) for x in raw_bias], dtype=np.float64)
        gate_cfg = sent_meta.get("neutral_gate") or {}
        self._neutral_min_prob = float(gate_cfg.get("neutral_min_prob", 0.68))
        self._polarity_min_prob = float(gate_cfg.get("polarity_min_prob", 0.28))
        self._members: list[_OnnxMember] = []

        raw_members = sent_meta.get("members") or [
            {
                "name": "primary",
                "weight": 1.0,
                **sent_meta,
            }
        ]

        for m in raw_members:
            onnx_path = self.models_dir / m["onnx_file"]
            tok_path = self.models_dir / m["tokenizer_file"]
            lmap_path = self.models_dir / m["label_map_file"]
            if not onnx_path.exists():
                raise FileNotFoundError(f"Sentiment ONNX model missing: {onnx_path}")
            if not tok_path.exists():
                raise FileNotFoundError(f"Sentiment tokenizer missing: {tok_path}")

            label_map = json.loads(lmap_path.read_text(encoding="utf-8"))
            label_to_col = {label: int(idx) for idx, label in label_map.items()}
            canonical_order = [label_to_col[label] for label in CANONICAL_LABELS]

            max_length = int(m.get("max_length", 128))
            tok = Tokenizer.from_file(str(tok_path))
            tok.enable_truncation(max_length=max_length)
            tok.enable_padding(
                pad_id=int(m.get("pad_id", 0)),
                pad_token=str(m.get("pad_token", "[PAD]")),
            )
            sess_opts = ort.SessionOptions()
            sess_opts.intra_op_num_threads = max(1, int(os.getenv("ORT_NUM_THREADS", "2")))
            sess_opts.inter_op_num_threads = 1
            sess_opts.enable_mem_pattern = True
            sess_opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
            sess = ort.InferenceSession(
                str(onnx_path),
                sess_options=sess_opts,
                providers=[("CPUExecutionProvider", {"arena_extend_strategy": "kSameAsRequested"})],
            )
            temperature = max(float(m.get("temperature", 1.0)), 1e-3)
            self._members.append(
                _OnnxMember(
                    name=str(m["name"]),
                    model_id=str(m["model_id"]),
                    weight=float(m.get("weight", 1.0)),
                    temperature=temperature,
                    max_length=max_length,
                    canonical_order=canonical_order,
                    tokenizer=tok,
                    session=sess,
                )
            )

        if not self._members:
            raise ValueError("No sentiment ONNX members configured in manifest.json")

    @property
    def mode(self) -> str:
        return self._mode

    @property
    def blending(self) -> str:
        return self._blending

    @property
    def model_ids(self) -> list[str]:
        return [m.model_id for m in self._members]

    def model_info(self) -> dict[str, Any]:
        return {
            "mode": self._mode,
            "blending": self._blending,
            "class_bias": [round(float(x), 4) for x in self._class_bias.tolist()],
            "neutral_gate": {
                "neutral_min_prob": round(self._neutral_min_prob, 4),
                "polarity_min_prob": round(self._polarity_min_prob, 4),
            },
            "members": [
                {
                    "name": m.name,
                    "model_id": m.model_id,
                    "weight": m.weight,
                    "temperature": m.temperature,
                }
                for m in self._members
            ],
        }

    def _predict_member_logits(self, member: _OnnxMember, texts: list[str], batch_size: int) -> np.ndarray:
        chunks: list[np.ndarray] = []
        input_names = {inp.name for inp in member.session.get_inputs()}
        for start in range(0, len(texts), batch_size):
            batch = texts[start : start + batch_size]
            encs = member.tokenizer.encode_batch(batch)
            ids = np.array([e.ids for e in encs], dtype=np.int64)
            mask = np.array([e.attention_mask for e in encs], dtype=np.int64)
            feed = {"input_ids": ids, "attention_mask": mask}
            if "token_type_ids" in input_names:
                feed["token_type_ids"] = np.array([e.type_ids for e in encs], dtype=np.int64)
            logits = member.session.run(None, feed)[0]
            chunks.append(logits[:, member.canonical_order].astype(np.float64))
        return np.vstack(chunks)

    def _predict_member_probs(self, member: _OnnxMember, texts: list[str], batch_size: int) -> np.ndarray:
        logits = self._predict_member_logits(member, texts, batch_size=batch_size)
        return _softmax(logits / member.temperature)

    def predict(self, texts: list[str], batch_size: int = 16) -> list[dict[str, Any]]:
        if not texts:
            return []

        cleaned = [normalize_for_model(t) or normalize_text(t) or "." for t in texts]
        total_weight = sum(m.weight for m in self._members)

        if self._blending == "logit_temp":
            blended_logits = np.zeros((len(cleaned), len(CANONICAL_LABELS)), dtype=np.float64)
            for member in self._members:
                member_logits = self._predict_member_logits(member, cleaned, batch_size=batch_size)
                blended_logits += (member.weight / total_weight) * (member_logits / member.temperature)
            blended_logits = blended_logits + self._class_bias[None, :]
            blended = _softmax(blended_logits)
        else:
            blended = np.zeros((len(cleaned), len(CANONICAL_LABELS)), dtype=np.float64)
            for member in self._members:
                member_probs = self._predict_member_probs(member, cleaned, batch_size=batch_size)
                blended += (member.weight / total_weight) * member_probs

        results: list[dict[str, Any]] = []
        for row_probs in blended:
            best_idx = int(np.argmax(row_probs))
            if best_idx == 1 and (
                float(row_probs[1]) < self._neutral_min_prob
                or max(float(row_probs[0]), float(row_probs[2])) >= self._polarity_min_prob
            ):
                best_idx = 0 if float(row_probs[0]) >= float(row_probs[2]) else 2
            sentiment = CANONICAL_LABELS[best_idx]
            results.append(
                {
                    "sentiment": sentiment,
                    "confidence": round(float(row_probs[best_idx]), 4),
                    "probabilities": {
                        label: round(float(row_probs[i]), 4)
                        for i, label in enumerate(CANONICAL_LABELS)
                    },
                }
            )
        return results
