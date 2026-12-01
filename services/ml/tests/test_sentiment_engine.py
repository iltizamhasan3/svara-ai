"""Unit tests for OnnxSentimentEngine (single/ensemble + noisy Indonesian feedback)."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.sentiment_engine import OnnxSentimentEngine

ROOT = Path(__file__).resolve().parents[3]
MODELS_DIR = ROOT / "models"


@pytest.fixture(scope="module")
def sentiment_engine() -> OnnxSentimentEngine:
    if not (MODELS_DIR / "manifest.json").exists():
        pytest.skip("Local ONNX models not available")
    return OnnxSentimentEngine(MODELS_DIR)


def test_sentiment_engine_handles_slang_elongation_and_noisy_html(
    sentiment_engine: OnnxSentimentEngine,
) -> None:
    cases = [
        ("<p>Makanannya enakkkk bgt!! pelayanannya ramahhh #mantul</p>", "positive"),
        ("Aplikasi lemottttt bgt gk bs login mulu!!! https://t.co/bug @admin", "negative"),
        ("Taman kota ini buka setiap hari mulai pukul delapan pagi.", "neutral"),
        ("Toilet kotor bau parahhh, air keran mati terus!", "negative"),
        ("Kamar hotel bersih, luas, dan stafnya sangat membantu.", "positive"),
    ]
    preds = sentiment_engine.predict([c[0] for c in cases])
    assert len(preds) == len(cases)
    for (text, expected), pred in zip(cases, preds, strict=True):
        assert pred["sentiment"] == expected, f"Failed on {text!r}: got {pred}"
        assert 0.0 < pred["confidence"] <= 1.0
        assert set(pred["probabilities"].keys()) == {"positive", "neutral", "negative"}
        assert abs(sum(pred["probabilities"].values()) - 1.0) < 1e-2


def test_sentiment_engine_empty_input_returns_empty_list(
    sentiment_engine: OnnxSentimentEngine,
) -> None:
    assert sentiment_engine.predict([]) == []
    info = sentiment_engine.model_info()
    assert info["mode"] in {"single", "ensemble"}
    assert len(info["members"]) >= 1
