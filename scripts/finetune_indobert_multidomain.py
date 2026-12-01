#!/usr/bin/env python3
"""Selective top-6-layer fine-tuning of IndoBERT on SmSA train + HoASA train (0% IGAR / 0% PRDECT-ID)."""

from __future__ import annotations

import csv
import json
import math
import random
import sys
import time
from collections import Counter
from pathlib import Path

import torch
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_cosine_schedule_with_warmup

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services/ml"))

from app.preprocessing import CANONICAL_LABELS, normalize_for_model, normalize_label, normalize_text  # noqa: E402

RAW_DIR = ROOT / "data/raw"
BENCHMARK_RAW_DIR = RAW_DIR / "benchmarks"
CHECKPOINT_DIR = ROOT / "models/checkpoints/indobert_multidomain"

BASE_MODEL_ID = "mdhugol/indonesia-bert-sentiment-classification"
LABEL_TO_ID = {"positive": 0, "neutral": 1, "negative": 2}
ID_TO_LABEL = {0: "positive", 1: "neutral", 2: "negative"}

SEED = 42
MAX_LENGTH = 128
BATCH_SIZE = 32
EPOCHS = 2
LR = 1.5e-5
WEIGHT_DECAY = 0.01
LABEL_SMOOTHING = 0.05


class SentimentDataset(Dataset):
    def __init__(self, texts: list[str], labels: list[int]) -> None:
        self.texts = texts
        self.labels = labels

    def __len__(self) -> int:
        return len(self.texts)

    def __getitem__(self, idx: int) -> tuple[str, int]:
        return self.texts[idx], self.labels[idx]


def load_excluded_keys() -> set[str]:
    """Collect normalized text keys from ALL evaluation & calibration splits to guarantee zero leakage."""
    excluded: set[str] = set()
    for path in [
        BENCHMARK_RAW_DIR / "smsa_valid_300.csv",
        BENCHMARK_RAW_DIR / "smsa_calib.csv",
        BENCHMARK_RAW_DIR / "hoasa_valid_test.csv",
        BENCHMARK_RAW_DIR / "prdect_id_test_300.csv",
        BENCHMARK_RAW_DIR / "igar_test_300.csv",
    ]:
        if not path.exists():
            continue
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                raw_key = normalize_text(row.get("text", "")).casefold()
                norm_key = normalize_for_model(row.get("text", "")).casefold()
                if raw_key:
                    excluded.add(raw_key)
                if norm_key:
                    excluded.add(norm_key)
    return excluded


def _derive_hoasa_pure_label(row: dict[str, str], aspect_cols: list[str]) -> str | None:
    vals = [normalize_text(row.get(col, "")).casefold() for col in aspect_cols]
    has_pos = any(v == "pos" for v in vals)
    has_neg = any(v == "neg" for v in vals)
    has_mixed = any(v in {"neg_pos", "pos_neg"} for v in vals)
    if has_mixed or (has_pos and has_neg):
        return None
    if has_pos:
        return "positive"
    if has_neg:
        return "negative"
    return None


def build_training_samples(rng: random.Random) -> tuple[list[str], list[int], dict[str, int]]:
    excluded = load_excluded_keys()
    seen: set[str] = set()

    smsa_by_label: dict[str, list[str]] = {l: [] for l in CANONICAL_LABELS}
    smsa_train_path = RAW_DIR / "smsa/train_preprocess.tsv"
    with smsa_train_path.open("r", encoding="utf-8-sig", newline="") as handle:
        for line in handle:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 2:
                continue
            raw_text = normalize_text(parts[0])
            norm_text = normalize_for_model(raw_text) or raw_text
            if len(norm_text) < 8:
                continue
            if raw_text.casefold() in excluded or norm_text.casefold() in excluded:
                continue
            key = norm_text.casefold()
            if key in seen:
                continue
            try:
                label = normalize_label(parts[1])
            except ValueError:
                continue
            seen.add(key)
            smsa_by_label[label].append(norm_text)

    hoasa_by_label: dict[str, list[str]] = {"positive": [], "negative": []}
    hoasa_train_path = RAW_DIR / "hoasa/train_preprocess.csv"
    with hoasa_train_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        fieldnames = list(reader.fieldnames or [])
        text_col = "review" if "review" in fieldnames else fieldnames[0]
        aspect_cols = [c for c in fieldnames if c != text_col]
        for row in reader:
            raw_text = normalize_text(row.get(text_col, ""))
            norm_text = normalize_for_model(raw_text) or raw_text
            if len(norm_text) < 10:
                continue
            if raw_text.casefold() in excluded or norm_text.casefold() in excluded:
                continue
            key = norm_text.casefold()
            if key in seen:
                continue
            label = _derive_hoasa_pure_label(row, aspect_cols)
            if label not in hoasa_by_label:
                continue
            seen.add(key)
            hoasa_by_label[label].append(norm_text)

    samples: list[tuple[str, int]] = []
    stats: dict[str, int] = {}

    for label in CANONICAL_LABELS:
        pool = list(smsa_by_label[label])
        rng.shuffle(pool)
        chosen = pool[:1500]
        stats[f"smsa_{label}"] = len(chosen)
        samples.extend((t, LABEL_TO_ID[label]) for t in chosen)

    for label, cap in (("negative", 750), ("positive", 750)):
        pool = list(hoasa_by_label[label])
        rng.shuffle(pool)
        chosen = pool[:cap]
        stats[f"hoasa_{label}"] = len(chosen)
        samples.extend((t, LABEL_TO_ID[label]) for t in chosen)

    rng.shuffle(samples)
    texts = [s[0] for s in samples]
    labels = [s[1] for s in samples]
    return texts, labels, stats


def main() -> None:
    torch.manual_seed(SEED)
    rng = random.Random(SEED)

    texts, labels, stats = build_training_samples(rng)
    print(f"[train] total={len(texts)}, breakdown={stats}, label_dist={dict(Counter(labels))}")

    device = torch.device("mps") if torch.backends.mps.is_available() else torch.device("cpu")
    print(f"[train] loading {BASE_MODEL_ID} on {device} ...")
    tokenizer = AutoTokenizer.from_pretrained(BASE_MODEL_ID, use_fast=True)
    model = AutoModelForSequenceClassification.from_pretrained(
        BASE_MODEL_ID,
        attn_implementation="eager",
    )
    model.config.id2label = ID_TO_LABEL
    model.config.label2id = LABEL_TO_ID

    # Selective layer freezing: freeze embeddings + lower 6 transformer layers (0..5)
    for param in model.bert.embeddings.parameters():
        param.requires_grad = False
    for layer_idx in range(6):
        for param in model.bert.encoder.layer[layer_idx].parameters():
            param.requires_grad = False

    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    total = sum(p.numel() for p in model.parameters())
    print(f"[train] trainable params: {trainable:,} / {total:,} ({trainable / total:.1%})")

    model.to(device)

    def collate(batch: list[tuple[str, int]]) -> tuple[dict[str, torch.Tensor], torch.Tensor]:
        batch_texts = [b[0] for b in batch]
        batch_labels = torch.tensor([b[1] for b in batch], dtype=torch.long)
        encoded = tokenizer(
            batch_texts,
            padding=True,
            truncation=True,
            max_length=MAX_LENGTH,
            return_tensors="pt",
        )
        return encoded, batch_labels

    loader = DataLoader(SentimentDataset(texts, labels), batch_size=BATCH_SIZE, shuffle=True, collate_fn=collate)
    optimizer = torch.optim.AdamW(
        [p for p in model.parameters() if p.requires_grad],
        lr=LR,
        weight_decay=WEIGHT_DECAY,
    )
    total_steps = len(loader) * EPOCHS
    warmup_steps = max(1, int(0.1 * total_steps))
    scheduler = get_cosine_schedule_with_warmup(optimizer, warmup_steps, total_steps)
    criterion = torch.nn.CrossEntropyLoss(label_smoothing=LABEL_SMOOTHING)

    t0 = time.perf_counter()
    model.train()
    for epoch in range(1, EPOCHS + 1):
        running_loss = 0.0
        for step, (encoded, batch_labels) in enumerate(loader, start=1):
            optimizer.zero_grad()
            logits = model(
                input_ids=encoded["input_ids"].to(device),
                attention_mask=encoded["attention_mask"].to(device),
            ).logits
            loss = criterion(logits, batch_labels.to(device))
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
            optimizer.step()
            scheduler.step()
            running_loss += float(loss.item())
        avg_loss = running_loss / max(1, len(loader))
        print(f"[train] epoch {epoch}/{EPOCHS} avg_loss={avg_loss:.4f} elapsed={time.perf_counter() - t0:.1f}s")

    CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)
    model.cpu()
    model.save_pretrained(str(CHECKPOINT_DIR))
    tokenizer.save_pretrained(str(CHECKPOINT_DIR))
    meta = {
        "base_model_id": BASE_MODEL_ID,
        "seed": SEED,
        "epochs": EPOCHS,
        "lr": LR,
        "label_smoothing": LABEL_SMOOTHING,
        "frozen_layers": "embeddings + encoder.layer.0..5",
        "training_breakdown": stats,
        "igar_used": False,
        "prdect_id_used": False,
        "elapsed_sec": round(time.perf_counter() - t0, 1),
    }
    (CHECKPOINT_DIR / "training_meta.json").write_text(
        json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"[ok] saved fine-tuned checkpoint to {CHECKPOINT_DIR.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
