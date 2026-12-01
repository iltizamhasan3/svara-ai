"""Unit tests for domain-agnostic AspectEngine (adaptive clustering & semantic assignment)."""

from __future__ import annotations

import csv
from pathlib import Path

import pytest

from app.aspect_engine import AspectEngine, UNASSIGNED_ASPECT_ID
from app.embedding_engine import OnnxEmbeddingEngine
from app.schemas import ConfirmedAspectInput, FeedbackRowInput, UnitInput

ROOT = Path(__file__).resolve().parents[3]
MODELS_DIR = ROOT / "models"
DEMO_DIR = ROOT / "data/demo"


@pytest.fixture(scope="module")
def aspect_engine() -> AspectEngine:
    if not (MODELS_DIR / "manifest.json").exists():
        pytest.skip("Local ONNX models not available")
    return AspectEngine(OnnxEmbeddingEngine(MODELS_DIR))


def test_discover_aspects_small_corpus_restoran(aspect_engine: AspectEngine) -> None:
    with (DEMO_DIR / "demo_restoran.csv").open("r", encoding="utf-8", newline="") as handle:
        rows = [
            FeedbackRowInput(source_row_number=idx, text=r["feedback"])
            for idx, r in enumerate(list(csv.DictReader(handle))[:18], start=1)
        ]

    res = aspect_engine.discover_aspects(rows, min_aspects=3, max_aspects=6)
    assert res.total_rows == 18
    assert res.valid_units >= 18  # contrastive sentences split into multiple clauses
    assert 2 <= len(res.candidate_aspects) <= 6
    for cand in res.candidate_aspects:
        assert cand.name
        assert cand.unit_count >= 1
        assert len(cand.sample_texts) >= 1


def test_discover_aspects_larger_corpus_taman_kota(aspect_engine: AspectEngine) -> None:
    with (DEMO_DIR / "demo_taman_kota.csv").open("r", encoding="utf-8", newline="") as handle:
        rows = [
            FeedbackRowInput(source_row_number=idx, text=r["feedback"])
            for idx, r in enumerate(csv.DictReader(handle), start=1)
        ]

    res = aspect_engine.discover_aspects(rows, min_aspects=3, max_aspects=8)
    assert res.total_rows == 60
    assert res.valid_units >= 60
    assert 3 <= len(res.candidate_aspects) <= 8
    assert res.clustering_method in {"hybrid_ward_spherical", "single_cluster"}


def test_discover_and_assign_full_restoran_high_coverage(aspect_engine: AspectEngine) -> None:
    with (DEMO_DIR / "demo_restoran.csv").open("r", encoding="utf-8", newline="") as handle:
        rows = [
            FeedbackRowInput(source_row_number=idx, text=r["feedback"])
            for idx, r in enumerate(csv.DictReader(handle), start=1)
        ]

    res = aspect_engine.discover_aspects(rows, min_aspects=3, max_aspects=8)
    assert len(res.candidate_aspects) >= 4
    largest_share = max(c.unit_count for c in res.candidate_aspects) / max(res.valid_units, 1)
    assert largest_share <= 0.55

    confirmed = [
        ConfirmedAspectInput(
            id=c.aspect_key,
            name=c.name,
            keywords=c.keywords,
            sample_texts=c.sample_texts,
        )
        for c in res.candidate_aspects
    ]
    units_in = [
        UnitInput(
            unit_id=u.unit_id,
            source_row_number=u.source_row_number,
            unit_index=u.unit_index,
            text=u.normalized_text,
        )
        for u in res.units
    ]
    assigns = aspect_engine.assign_aspects(units_in, confirmed)
    unassigned_ratio = sum(1 for a in assigns if a.aspect_id == UNASSIGNED_ASPECT_ID) / len(assigns)
    assert unassigned_ratio < 0.12


def test_discover_campus_no_broken_wifi_tokens(aspect_engine: AspectEngine) -> None:
    campus_csv = ROOT / "data/test_upload/03_kampus_akademik_65rows.csv"
    if not campus_csv.exists():
        pytest.skip("Unseen campus test CSV not present")
    with campus_csv.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        col = next(c for c in (reader.fieldnames or []) if "feedback" in c.lower() or "ulasan" in c.lower())
        rows = [
            FeedbackRowInput(source_row_number=idx, text=r[col])
            for idx, r in enumerate(reader, start=1)
            if r.get(col, "").strip()
        ]
    res = aspect_engine.discover_aspects(rows, min_aspects=3, max_aspects=8)
    assert len(res.candidate_aspects) >= 4
    names = [c.name.lower() for c in res.candidate_aspects]
    assert all("fi & wi" not in n and "wi & fi" not in n for n in names)

    confirmed = [
        ConfirmedAspectInput(
            id=c.aspect_key,
            name=c.name,
            keywords=c.keywords,
            sample_texts=c.sample_texts,
        )
        for c in res.candidate_aspects
    ]
    units_in = [
        UnitInput(
            unit_id=u.unit_id,
            source_row_number=u.source_row_number,
            unit_index=u.unit_index,
            text=u.normalized_text,
        )
        for u in res.units
    ]
    assigns = aspect_engine.assign_aspects(units_in, confirmed)
    unassigned_ratio = sum(1 for a in assigns if a.aspect_id == UNASSIGNED_ASPECT_ID) / len(assigns)
    assert unassigned_ratio < 0.12


def test_assign_aspects_after_human_review_rename_merge_and_manual_add(
    aspect_engine: AspectEngine,
) -> None:
    confirmed = [
        ConfirmedAspectInput(
            id="asp_kebersihan",
            name="Kebersihan & Toilet",
            keywords=["toilet", "kamar mandi", "sampah", "bau", "kotor"],
        ),
        ConfirmedAspectInput(
            id="asp_parkir",
            name="Parkir & Akses",
            keywords=["parkir", "parkiran", "tarif", "mobil", "motor"],
        ),
        ConfirmedAspectInput(
            id="asp_pelayanan",
            name="Pelayanan Staf",
            keywords=["pelayanan", "kasir", "staf", "ramah", "antrean"],
        ),
    ]
    units = [
        UnitInput(unit_id="u1", source_row_number=1, unit_index=1, text="Toilet umum sangat kotor dan bau sekali."),
        UnitInput(unit_id="u2", source_row_number=2, unit_index=1, text="Tarif parkir motor di pintu masuk terlalu mahal."),
        UnitInput(unit_id="u3", source_row_number=3, unit_index=1, text="Pelayanan kasir sangat ramah dan cepat."),
        UnitInput(unit_id="u4", source_row_number=4, unit_index=1, text="zxqvbnm 1234567890"),
    ]

    assignments = aspect_engine.assign_aspects(units, confirmed, similarity_threshold=0.30)
    by_id = {a.unit_id: a for a in assignments}
    assert by_id["u1"].aspect_id == "asp_kebersihan"
    assert by_id["u2"].aspect_id == "asp_parkir"
    assert by_id["u3"].aspect_id == "asp_pelayanan"
    assert by_id["u4"].aspect_id == UNASSIGNED_ASPECT_ID
