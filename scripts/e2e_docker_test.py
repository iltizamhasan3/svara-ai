"""End-to-end verification of the live 2-container SVARA AI Docker stack."""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
import time
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from pathlib import Path
from typing import Any

import httpx

ROOT = Path(__file__).resolve().parents[1]
DEMO_DIR = ROOT / "data/demo"

DOMAINS = [
    {
        "key": "igar_aplikasi",
        "label": "E2E IGAR Aplikasi Publik",
        "filename": "demo_igar_aplikasi.csv",
        "mode": "upload",
    },
    {
        "key": "hoasa_hotel",
        "label": "E2E HoASA Perhotelan",
        "filename": "demo_hoasa_hotel.csv",
        "mode": "preset",
    },
    {
        "key": "restoran",
        "label": "E2E Kuliner Restoran",
        "filename": "demo_restoran.csv",
        "mode": "preset",
    },
]


def wait_for_status(
    client: httpx.Client,
    session_id: str,
    target_status: str,
    timeout_s: float = 180.0,
) -> tuple[dict[str, Any], float]:
    start = time.perf_counter()
    while True:
        res = client.get(f"/api/v1/sessions/{session_id}")
        res.raise_for_status()
        detail = res.json()
        status = detail["session"]["status"]
        if status == target_status:
            return detail, round(time.perf_counter() - start, 2)
        if status == "failed":
            raise RuntimeError(
                f"Session {session_id} failed: {detail['session'].get('error_message')}"
            )
        if time.perf_counter() - start > timeout_s:
            raise TimeoutError(
                f"Timed out waiting for session {session_id} -> {target_status} (last: {status})"
            )
        time.sleep(0.5)


def verify_spa(client: httpx.Client) -> None:
    resp = client.get("/")
    assert resp.status_code == 200, f"GET / returned {resp.status_code}"
    html = resp.text
    assert "SVARA AI | Aspect-Based Sentiment Analysis" in html, "SPA title missing"
    match = re.search(r'src="(/assets/[^"]+\.js)"', html)
    assert match, "No built JS bundle found in index.html"
    asset_resp = client.get(match.group(1))
    assert asset_resp.status_code == 200, f"Asset {match.group(1)} returned {asset_resp.status_code}"


def verify_health_and_presets(client: httpx.Client) -> dict[str, Any]:
    health = client.get("/api/v1/health").json()
    assert health.get("status") == "ok", f"Unexpected health: {health}"
    assert health.get("ml_ready") is True, f"ML engine not ready: {health}"
    ml_detail = health.get("ml_detail") or {}
    assert ml_detail.get("sentiment_mode") == "ensemble", f"Unexpected ML mode: {ml_detail}"

    presets_payload = client.get("/api/v1/demo-presets").json()
    presets = presets_payload.get("presets", []) if isinstance(presets_payload, dict) else presets_payload
    assert isinstance(presets, list) and len(presets) == 4, f"Expected 4 demo presets, got {len(presets)}"
    return health


def verify_csv_export(client: httpx.Client, session_id: str, dashboard: dict[str, Any]) -> None:
    resp = client.get(f"/api/v1/sessions/{session_id}/export", params={"format": "csv"})
    assert resp.status_code == 200, f"CSV export failed: {resp.status_code}"
    text = resp.content.decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(text)))
    assert len(rows) == dashboard["total_units"], (
        f"CSV row count {len(rows)} != dashboard total_units {dashboard['total_units']}"
    )

    counts = Counter(r["sentimen"].strip().lower() for r in rows)
    assert counts["positive"] == dashboard["positive_count"], "CSV positive count mismatch"
    assert counts["neutral"] == dashboard["neutral_count"], "CSV neutral count mismatch"
    assert counts["negative"] == dashboard["negative_count"], "CSV negative count mismatch"


def verify_xlsx_export(client: httpx.Client, session_id: str, dashboard: dict[str, Any]) -> None:
    resp = client.get(f"/api/v1/sessions/{session_id}/export", params={"format": "xlsx"})
    assert resp.status_code == 200, f"XLSX export failed: {resp.status_code}"
    with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
        wb_xml = ET.fromstring(zf.read("xl/workbook.xml"))
        ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        sheet_names = [el.attrib.get("name") for el in wb_xml.findall(".//s:sheet", ns)]
        assert sheet_names == ["Ringkasan", "Hasil Analisis"], f"Unexpected XLSX sheets: {sheet_names}"

        sheet2_xml = ET.fromstring(zf.read("xl/worksheets/sheet2.xml"))
        data_rows = sheet2_xml.findall(".//s:sheetData/s:row", ns)
        assert len(data_rows) == dashboard["total_units"] + 1, (
            f"XLSX sheet2 rows {len(data_rows)} != total_units + 1 ({dashboard['total_units'] + 1})"
        )


def run_domain_flow(client: httpx.Client, spec: dict[str, str]) -> dict[str, Any]:
    if spec["mode"] == "upload":
        csv_path = DEMO_DIR / spec["filename"]
        with csv_path.open("rb") as fh:
            create_resp = client.post(
                "/api/v1/sessions",
                data={"name": spec["label"]},
                files={"file": (spec["filename"], fh, "text/csv")},
            )
    else:
        create_resp = client.post(
            "/api/v1/sessions",
            json={"preset": spec["filename"], "name": spec["label"]},
        )
    create_resp.raise_for_status()
    session = create_resp.json()
    session_id = session["id"]
    assert session["valid_rows"] > 0

    disc_resp = client.post(f"/api/v1/sessions/{session_id}/discover-aspects")
    disc_resp.raise_for_status()
    detail, discover_s = wait_for_status(client, session_id, "review_aspects")

    aspects = detail["aspects"]
    assert len(aspects) >= 2, f"Expected >=2 candidate aspects for {spec['key']}, got {len(aspects)}"
    assert all(len(a["keywords"]) > 0 for a in aspects)

    # Human-in-the-loop review: rename aspect 0, merge last two if >= 3, and add 1 manual aspect.
    renamed_name = f"{aspects[0]['name']} (Reviewed)"
    confirmed: list[dict[str, Any]] = [
        {
            "id": aspects[0]["id"],
            "name": renamed_name,
            "keywords": list(dict.fromkeys([*aspects[0]["keywords"], "prioritas"])),
            "is_manual": False,
        }
    ]
    middle = aspects[1:-2] if len(aspects) >= 3 else aspects[1:]
    for asp in middle:
        confirmed.append(
            {
                "id": asp["id"],
                "name": asp["name"],
                "keywords": asp["keywords"],
                "is_manual": False,
            }
        )
    if len(aspects) >= 3:
        a1, a2 = aspects[-2], aspects[-1]
        merged_kw = list(dict.fromkeys([*a1["keywords"], *a2["keywords"]]))[:10]
        confirmed.append(
            {
                "id": a1["id"],
                "name": f"{a1['name']} & {a2['name']}",
                "keywords": merged_kw,
                "is_manual": False,
            }
        )
    confirmed.append(
        {
            "name": "Akses & Fasilitas Umum",
            "keywords": ["akses", "parkir", "lokasi", "fasilitas"],
            "is_manual": True,
        }
    )

    put_resp = client.put(
        f"/api/v1/sessions/{session_id}/aspects",
        json={"aspects": confirmed},
    )
    put_resp.raise_for_status()

    analyze_resp = client.post(f"/api/v1/sessions/{session_id}/analyze")
    analyze_resp.raise_for_status()
    _, analyze_s = wait_for_status(client, session_id, "completed")

    dash_resp = client.get(f"/api/v1/sessions/{session_id}/dashboard")
    dash_resp.raise_for_status()
    dashboard = dash_resp.json()

    total_units = dashboard["total_units"]
    assert total_units > 0
    assert (
        dashboard["positive_count"] + dashboard["neutral_count"] + dashboard["negative_count"]
        == total_units
    )
    assert sum(a["total"] for a in dashboard["aspect_breakdown"]) == total_units
    aspect_names = {a["name"] for a in dashboard["aspect_breakdown"]}
    assert renamed_name in aspect_names, f"Renamed aspect '{renamed_name}' missing from breakdown"

    verify_csv_export(client, session_id, dashboard)
    verify_xlsx_export(client, session_id, dashboard)

    return {
        "key": spec["key"],
        "session_id": session_id,
        "ingestion_mode": spec["mode"],
        "valid_rows": session["valid_rows"],
        "total_units": total_units,
        "aspects_discovered": len(aspects),
        "aspects_confirmed": len(confirmed),
        "positive_count": dashboard["positive_count"],
        "neutral_count": dashboard["neutral_count"],
        "negative_count": dashboard["negative_count"],
        "discover_seconds": discover_s,
        "analyze_seconds": analyze_s,
        "csv_xlsx_parity": "pass",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="E2E test for SVARA AI Docker Compose stack")
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--keep", action="store_true", help="Keep created test sessions in SQLite")
    parser.add_argument("--report", type=Path, default=None, help="Write JSON report to path")
    args = parser.parse_args()

    created_ids: list[str] = []
    with httpx.Client(base_url=args.base_url, timeout=60.0) as client:
        verify_spa(client)
        health = verify_health_and_presets(client)

        auth_me = client.get("/api/v1/auth/me")
        auth_me.raise_for_status()
        auth_info = auth_me.json()
        if auth_info.get("auth_required") and not auth_info.get("authenticated"):
            guest_list = client.get("/api/v1/sessions")
            assert guest_list.status_code == 401, (
                f"Expected 401 for guest GET /api/v1/sessions, got {guest_list.status_code}"
            )
            guest_post = client.post(
                "/api/v1/sessions",
                json={"preset": "demo_restoran.csv", "name": "Guest E2E Check"},
            )
            assert guest_post.status_code == 401, (
                f"Expected 401 for guest POST /api/v1/sessions, got {guest_post.status_code}"
            )
            print("[PASS] auth_guard: guest GET/POST /api/v1/sessions blocked with 401")
            return 0

        results: list[dict[str, Any]] = []
        for spec in DOMAINS:
            res = run_domain_flow(client, spec)
            created_ids.append(res["session_id"])
            results.append(res)
            print(
                f"[PASS] {spec['key']}: rows={res['valid_rows']} units={res['total_units']} "
                f"pos={res['positive_count']} neu={res['neutral_count']} neg={res['negative_count']} "
                f"discover={res['discover_seconds']}s analyze={res['analyze_seconds']}s"
            )

        exec_resp = client.get("/api/v1/executive")
        exec_resp.raise_for_status()
        exec_data = exec_resp.json()
        assert exec_data["completed_sessions"] >= 3
        assert exec_data["total_feedback"] > 0
        exec_ids = {s["session_id"] for s in exec_data["sessions"]}
        assert set(created_ids).issubset(exec_ids), "Not all E2E sessions present in Executive"
        print(
            f"[PASS] executive: completed={exec_data['completed_sessions']} "
            f"total_feedback={exec_data['total_feedback']} "
            f"top_complained={exec_data['top_complained_aspect']}"
        )

        if not args.keep:
            for sid in created_ids:
                del_resp = client.delete(f"/api/v1/sessions/{sid}")
                assert del_resp.status_code == 204
                check_resp = client.get(f"/api/v1/sessions/{sid}")
                assert check_resp.status_code == 404
            print(f"[PASS] cleanup: deleted {len(created_ids)} test sessions")

    report_payload = {
        "base_url": args.base_url,
        "ml_detail": health.get("ml_detail"),
        "domains": results,
        "executive_verified": True,
        "cleanup_verified": not args.keep,
    }
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report_payload, indent=2), encoding="utf-8")
        print(f"Saved E2E report to {args.report}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
