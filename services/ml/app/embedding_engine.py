"""Standalone ONNX Runtime sentence embedding engine (no PyTorch/Transformers at runtime)."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Protocol

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from app.preprocessing import normalize_for_model, normalize_text


class EmbeddingEncoder(Protocol):
    @property
    def model_id(self) -> str: ...

    def encode(self, texts: list[str], batch_size: int = 16) -> np.ndarray: ...


def _mean_pool_and_normalize(last_hidden_state: np.ndarray, attention_mask: np.ndarray) -> np.ndarray:
    mask = attention_mask[:, :, None].astype(np.float32)
    summed = np.sum(last_hidden_state * mask, axis=1)
    counts = np.clip(np.sum(mask, axis=1), a_min=1e-9, a_max=None)
    pooled = summed / counts
    norms = np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), a_min=1e-9, a_max=None)
    return (pooled / norms).astype(np.float32)


class OnnxEmbeddingEngine:
    """CPU-friendly multilingual sentence encoder backed by ONNX Runtime."""

    def __init__(self, models_dir: Path) -> None:
        self.models_dir = Path(models_dir)
        manifest_path = self.models_dir / "manifest.json"
        if not manifest_path.exists():
            raise FileNotFoundError(f"Model manifest not found at {manifest_path}")

        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        meta = manifest["embedding"]
        self._model_id: str = meta["model_id"]
        self.max_length: int = int(meta["max_length"])
        self.embedding_dim: int = int(meta["embedding_dim"])

        onnx_path = self.models_dir / meta["onnx_file"]
        tok_path = self.models_dir / meta["tokenizer_file"]
        if not onnx_path.exists():
            raise FileNotFoundError(f"Embedding ONNX model missing: {onnx_path}")
        if not tok_path.exists():
            raise FileNotFoundError(f"Embedding tokenizer missing: {tok_path}")

        self._tokenizer = Tokenizer.from_file(str(tok_path))
        self._tokenizer.enable_truncation(max_length=self.max_length)
        self._tokenizer.enable_padding(
            pad_id=int(meta.get("pad_id", 0)),
            pad_token=str(meta.get("pad_token", "<pad>")),
        )
        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = max(1, int(os.getenv("ORT_NUM_THREADS", "2")))
        sess_opts.inter_op_num_threads = 1
        sess_opts.enable_mem_pattern = True
        sess_opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
        self._session = ort.InferenceSession(
            str(onnx_path),
            sess_options=sess_opts,
            providers=[("CPUExecutionProvider", {"arena_extend_strategy": "kSameAsRequested"})],
        )

    @property
    def model_id(self) -> str:
        return self._model_id

    def encode(self, texts: list[str], batch_size: int = 16) -> np.ndarray:
        if not texts:
            return np.empty((0, self.embedding_dim), dtype=np.float32)

        cleaned = [normalize_for_model(t) or normalize_text(t) or "." for t in texts]
        outputs: list[np.ndarray] = []
        for start in range(0, len(cleaned), batch_size):
            batch = cleaned[start : start + batch_size]
            encodings = self._tokenizer.encode_batch(batch)
            input_ids = np.array([enc.ids for enc in encodings], dtype=np.int64)
            attention_mask = np.array([enc.attention_mask for enc in encodings], dtype=np.int64)
            hidden = self._session.run(
                None,
                {"input_ids": input_ids, "attention_mask": attention_mask},
            )[0]
            if hidden.ndim == 2:
                norms = np.clip(np.linalg.norm(hidden, axis=1, keepdims=True), a_min=1e-9, a_max=None)
                outputs.append((hidden / norms).astype(np.float32))
            else:
                outputs.append(_mean_pool_and_normalize(hidden, attention_mask))
        return np.vstack(outputs)
