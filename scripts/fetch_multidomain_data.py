#!/usr/bin/env python3
"""Fetch multi-domain Indonesian review datasets and build benchmark & demo CSVs."""

from __future__ import annotations

import csv
import hashlib
import json
import random
import sys
import urllib.request
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services/ml"))

from app.preprocessing import CANONICAL_LABELS, normalize_label, normalize_text  # noqa: E402

RAW_DIR = ROOT / "data/raw"
BENCHMARK_RAW_DIR = RAW_DIR / "benchmarks"
BENCHMARK_META_DIR = ROOT / "data/benchmarks"
DEMO_DIR = ROOT / "data/demo"

SEED = 42

SOURCES = {
    "smsa_train": {
        "url": "https://raw.githubusercontent.com/IndoNLP/indonlu/master/dataset/smsa_doc-sentiment-prosa/train_preprocess.tsv",
        "dest": RAW_DIR / "smsa/train_preprocess.tsv",
    },
    "smsa_valid": {
        "url": "https://raw.githubusercontent.com/IndoNLP/indonlu/master/dataset/smsa_doc-sentiment-prosa/valid_preprocess.tsv",
        "dest": RAW_DIR / "smsa/valid_preprocess.tsv",
    },
    "hoasa_valid": {
        "url": "https://raw.githubusercontent.com/IndoNLP/indonlu/master/dataset/hoasa_absa-airy/valid_preprocess.csv",
        "dest": RAW_DIR / "hoasa/valid_preprocess.csv",
    },
    "hoasa_train": {
        "url": "https://raw.githubusercontent.com/IndoNLP/indonlu/master/dataset/hoasa_absa-airy/train_preprocess.csv",
        "dest": RAW_DIR / "hoasa/train_preprocess.csv",
    },
    "prdect_id": {
        "url": "https://raw.githubusercontent.com/rhiosutoyo/PRDECT-ID-Indonesian-Product-Reviews-Dataset/main/Dataset/PRDECT-ID%20Dataset.csv",
        "dest": RAW_DIR / "prdect_id/prdect_id.csv",
    },
}

RESTAURANT_FEEDBACK: list[str] = [
    "Makanannya enak sekali dan bumbunya meresap sampai ke dalam.",
    "Pelayanannya ramah dan pesanan datang tidak sampai sepuluh menit.",
    "Makanannya enak sekali tetapi pelayanannya sangat lambat saat jam makan siang.",
    "Harga cukup terjangkau untuk porsi sebesar ini, cocok untuk makan bersama keluarga.",
    "Meja masih lengket dan lantai di dekat dapur terlihat kotor sekali.",
    "Parkiran terlalu sempit sehingga mobil sulit keluar masuk di akhir pekan.",
    "Soto ayam dan sate marangginya juara, kuahnya gurih dan dagingnya empuk.",
    "Pelayan terlihat cuek saat dipanggil dan salah mencatat pesanan minuman kami.",
    "Suasana restoran nyaman, musiknya tenang, dan pencahayaannya hangat.",
    "Porsi nasi gorengnya terlalu sedikit dibandingkan harganya yang cukup mahal.",
    "Toilet restoran bersih dan wangi, wastafel juga berfungsi dengan baik.",
    "Rasanya standar saja tetapi tempatnya bersih dan AC dingin.",
    "Antrean kasir terlalu panjang karena hanya ada satu mesin pembayaran yang aktif.",
    "Menu bakaran ikannya segar dan sambal dabu-dabunya sangat pedas nikmat.",
    "Minuman es teh tawar datang sudah tidak dingin dan gelasnya sedikit retak.",
    "Restoran ini buka setiap hari mulai pukul sepuluh pagi hingga sepuluh malam.",
    "Harganya ramah di kantong mahasiswa tetapi area parkir motor kurang tertata.",
    "Staf kasir sopan dan menjelaskan promo menu paket dengan sangat jelas.",
    "Sup iga terlalu asin dan dagingnya masih alot saat dikunyah.",
    "Tempat duduk outdoor sangat sejuk di sore hari dengan pemandangan taman kecil.",
    "Kami menunggu hampir empat puluh menit namun makanan utama belum juga keluar.",
    "Ayam bakar madu rasanya pas, tidak terlalu manis dan kulitnya renyah.",
    "Banyak lalat di sekitar meja makan karena tempat sampah tidak ditutup rapat.",
    "Menu vegetarian cukup variatif dan penyajiannya terlihat sangat menarik.",
    "Pembayaran QRIS lancar dan struk langsung dikirim tanpa kendala.",
    "Harganya terlalu mahal untuk rasa makanan yang biasa saja.",
    "Pelayanannya cepat tetapi tempat parkir sangat penuh ketika malam minggu.",
    "Nasi uduknya wangi santan dan lauk pendampingnya lengkap sekali.",
    "Ruangan terlalu berisik karena jarak antar meja terlalu rapat.",
    "Chef langsung menyapa tamu dan menanyakan tingkat kematangan steak kami.",
    "Pemesanan meja lewat WhatsApp dibalas cepat dan kursi sudah disiapkan.",
    "Makanan datang dalam keadaan hangat tetapi sendok dan garpu kurang bersih.",
    "Kopi susu gula arennya creamy dan tidak terlalu manis, sangat cocok.",
    "Stok beberapa menu favorit sudah habis padahal baru pukul enam sore.",
    "Area bermain anak bersih dan aman sehingga orang tua bisa makan tenang.",
    "Parkir gratis untuk pengunjung dan petugas parkirnya sangat membantu.",
    "Sambal terasinya kurang segar dan lalapan terlihat agak layu.",
    "Interior restoran estetik, rapi, dan cocok untuk acara kumpul kantor.",
    "Daftar menu tersedia dalam bentuk buku cetak maupun kode QR di meja.",
    "Mie goreng jawanya terlalu berminyak namun porsinya memang banyak.",
    "Pelayanan sangat cekatan, air putih langsung diisi ulang tanpa diminta.",
    "Harga minuman botolan jauh lebih mahal dibandingkan restoran sekitar.",
    "Kebersihan ruang makan terjaga dan piring kotor segera diangkat petugas.",
    "Makanan penutup puding mangganya lembut dan tidak bikin enek.",
    "AC di lantai dua kurang dingin sehingga ruangan terasa pengap sekali.",
    "Rasa rendangnya autentik tetapi waktu tunggu penyajian agak lama.",
    "Lokasinya strategis di pinggir jalan utama dan mudah ditemukan.",
    "Salah satu pesanan kami lupa dibuat padahal sudah dibayar di awal.",
    "Porsi sharing platter cukup untuk empat orang dan semua lauknya renyah.",
    "Lantai toilet basah dan tisu habis saat saya berkunjung malam hari.",
    "Suasana malam hari cukup nyaman namun lampu di area parkir agak redup.",
    "Menu anak tersedia dengan porsi pas dan tidak pedas.",
    "Bumbu gado-gadonya kental dan kacangnya terasa baru diulek.",
    "Kasir salah menghitung kembalian untung saya cek ulang struknya.",
    "Tempatnya luas dan menyediakan ruang privat untuk rapat kecil.",
    "Sate kambingnya tidak bau prengus dan tingkat kematangannya merata.",
    "Harga paket makan siang cukup hemat dan sudah termasuk minum.",
    "Pelayan kurang memahami komposisi bahan menu saat ditanya soal alergi.",
    "Tersedia mushola kecil di bagian belakang yang cukup bersih dan rapi.",
    "Rasa baksonya biasa saja tetapi kuah kaldunya cukup hangat di musim hujan.",
]

PUBLIC_PARK_FEEDBACK: list[str] = [
    "Taman kota ini sangat rindang dan nyaman untuk jogging di pagi hari.",
    "Toilet umum sangat kotor, bau menyengat, dan air kerannya sering mati.",
    "Taman bersih dan asri tetapi tarif parkir di pintu masuk terlalu mahal.",
    "Lintasan lari rata dan terawat sehingga aman untuk lansia maupun anak-anak.",
    "Banyak lampu taman yang mati sehingga suasana gelap dan rawan di malam hari.",
    "Area bermain anak seru dan ayunannya baru diperbaiki oleh pengelola.",
    "Sampah plastik masih berserakan di sekitar bangku karena tempat sampah kurang.",
    "Petugas keamanan ramah dan rutin berpatroli keliling area taman.",
    "Harga tiket masuk wahana terjangkau dan bisa dibayar menggunakan QRIS.",
    "Antrean loket tiket akhir pekan terlalu panjang dan tidak ada peneduh.",
    "Pemandangan danau buatan sangat indah untuk bersantai bersama keluarga.",
    "Parkiran motor semrawut dan tidak ada karcis resmi dari petugas parkir.",
    "Taman ini buka setiap hari dari jam enam pagi sampai jam sembilan malam.",
    "Banyak bangku kayu yang sudah lapuk dan berpotensi membahayakan pengunjung.",
    "Udara pagi sangat segar karena pepohonan besar tumbuh rimbun di seluruh area.",
    "Wahana perahu bebek menarik tetapi waktu antreannya terlalu lama.",
    "Akses kursi roda sudah tersedia di jalur utama dan kemiringannya aman.",
    "Bau tidak sedap tercium dari saluran air di dekat area kuliner taman.",
    "Gazebo gratis cukup banyak namun beberapa atapnya mulai bocor saat hujan.",
    "Petugas kebersihan sigap menyapu daun kering setiap pagi hari.",
    "Harga makanan di kios dalam taman cukup wajar dan tempatnya tertata rapi.",
    "Papan petunjuk arah di dalam taman kurang jelas sehingga pengunjung baru bingung.",
    "Area piknik rumput hijau sangat luas tetapi masih ada pengunjung membuang sampah sembarangan.",
    "Lampu hias di air mancur malam hari membuat suasana taman sangat meriah.",
    "Keamanan barang kurang terjaga karena tidak ada loker penitipan tas.",
    "Jalur sepeda terpisah dari pejalan kaki sehingga jauh lebih aman.",
    "Toilet wanita antre panjang karena dua dari empat bilik pintunya rusak.",
    "Suasana sore hari menyenangkan tetapi akses jalan keluar sering macet total.",
    "Tersedia banyak spot foto menarik dan taman bunga dirawat dengan baik.",
    "Beberapa alat fitness outdoor sudah berkarat dan bautnya longgar.",
    "Tiket masuk taman gratis dan hanya perlu membayar parkir kendaraan.",
    "Pengamen dan pedagang asongan terlalu memaksa di area duduk keluarga.",
    "Kolam ikan koi bersih dan anak-anak sangat senang memberi makan ikan.",
    "Penerangan di area parkir belakang sangat minim saat sudah lewat magrib.",
    "Tempat wudhu dan mushola di dekat gerbang utama bersih serta terawat.",
    "Wahana rumah balon kurang diawasi petugas sehingga anak-anak saling dorong.",
    "Fasilitas air minum siap pakai sudah tidak berfungsi sejak bulan lalu.",
    "Pohon peneduh cukup banyak tetapi rumput di lapangan tengah mulai gundul.",
    "Akses transportasi umum mudah karena halte bus tepat di depan gerbang taman.",
    "Suara pengeras suara acara komunitas terlalu keras hingga mengganggu ketenangan.",
    "Kebersihan jalur pejalan kaki terjaga dan jarang ditemukan puntung rokok.",
    "Harga sewa skuter listrik terlalu mahal untuk durasi lima belas menit.",
    "Area olahraga basket ramai digunakan warga dan ringnya masih kokoh.",
    "Banyak nyamuk saat sore hari di dekat kolam karena airnya kurang mengalir.",
    "Petugas informasi membantu dengan ramah saat kami mencari ruang laktasi.",
    "Parkir mobil luas namun penanda blok parkir sudah pudar tidak terbaca.",
    "Taman baca mini di sudut taman sangat bermanfaat untuk anak sekolah.",
    "Kamar mandi bilas setelah bermain air dingin dan lantainya sangat licin.",
    "Taman sangat cocok untuk olahraga pagi tetapi tempat duduk di sisi timur kurang.",
    "Pagar pembatas di pinggir danau sudah diperkuat sehingga lebih aman.",
    "Jaringan sinyal seluler di tengah taman cukup stabil untuk bekerja santai.",
    "Beberapa tempat sampah penuh meluber dan belum diangkut sampai sore.",
    "Wahana kereta mini anak berjalan lancar dan masinisnya sangat sabar.",
    "Biaya masuk area kebun binatang mini sepadan dengan kebersihan kandangnya.",
    "Jalan setapak di area belakang licin berlumut setelah diguyur hujan.",
    "Jadwal pertunjukan air mancur menari berlangsung setiap malam pukul tujuh.",
    "Kios minuman tertata bersih tetapi variasi makanan sehat masih sedikit.",
    "Suasana hari kerja sangat tenang, cocok untuk membaca buku di bawah pohon.",
    "Pos kesehatan tersedia di dekat gerbang utama dengan petugas siaga.",
    "Fasilitas umum cukup lengkap namun perawatan toilet perlu ditingkatkan lagi.",
]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download_if_missing(url: str, dest: Path) -> None:
    if dest.exists() and dest.stat().st_size > 0:
        print(f"[skip] {dest.relative_to(ROOT)} already exists")
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"[download] {url} -> {dest.relative_to(ROOT)}")
    req = urllib.request.Request(url, headers={"User-Agent": "svara-ai-dataset-fetcher/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp, dest.open("wb") as out:
        out.write(resp.read())


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def build_igar_benchmark_and_demo(rng: random.Random) -> dict[str, object]:
    igar_path = RAW_DIR / "igar/Rating_labeled.csv"
    if not igar_path.exists():
        raise FileNotFoundError(f"Missing sealed IGAR dataset at {igar_path}")

    by_label: dict[str, list[dict[str, str]]] = {label: [] for label in CANONICAL_LABELS}
    seen_texts: set[str] = set()

    with igar_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            text = normalize_text(row.get("content", ""))
            if len(text) < 12 or len(text) > 320:
                continue
            key = text.casefold()
            if key in seen_texts:
                continue
            raw_label = row.get("labelScoreBase", "")
            try:
                label = normalize_label(raw_label)
            except ValueError:
                continue
            seen_texts.add(key)
            by_label[label].append(
                {
                    "text": text,
                    "label": label,
                    "app": normalize_text(row.get("app", "")) or "app",
                    "at": normalize_text(row.get("at", ""))[:10] or "2021-10-14",
                }
            )

    benchmark_rows: list[dict[str, object]] = []
    demo_rows: list[dict[str, object]] = []

    for label in CANONICAL_LABELS:
        pool = list(by_label[label])
        rng.shuffle(pool)
        bench_slice = pool[:100]
        demo_slice = pool[100:140]  # 40 per class = 120 balanced demo rows
        for item in bench_slice:
            benchmark_rows.append({"text": item["text"], "label": item["label"]})
        for item in demo_slice:
            demo_rows.append(item)

    rng.shuffle(benchmark_rows)
    rng.shuffle(demo_rows)

    bench_path = BENCHMARK_RAW_DIR / "igar_test_300.csv"
    write_csv(bench_path, ["text", "label"], benchmark_rows)

    demo_out = [
        {
            "id": idx,
            "tanggal": item["at"],
            "domain": f"aplikasi:{item['app']}",
            "feedback": item["text"],
        }
        for idx, item in enumerate(demo_rows, start=1)
    ]
    demo_path = DEMO_DIR / "demo_igar_aplikasi.csv"
    write_csv(demo_path, ["id", "tanggal", "domain", "feedback"], demo_out)

    return {
        "benchmark_file": str(bench_path.relative_to(ROOT)),
        "benchmark_rows": len(benchmark_rows),
        "benchmark_labels": dict(Counter(r["label"] for r in benchmark_rows)),
        "demo_file": str(demo_path.relative_to(ROOT)),
        "demo_rows": len(demo_out),
    }


def _derive_hoasa_doc_label(row: dict[str, str], aspect_cols: list[str]) -> str | None:
    vals = [normalize_text(row.get(col, "")).casefold() for col in aspect_cols]
    has_pos = any(v == "pos" for v in vals)
    has_neg = any(v == "neg" for v in vals)
    has_mixed = any(v in {"neg_pos", "pos_neg"} for v in vals)
    if has_mixed or (has_pos and has_neg):
        # Mixed-aspect reviews require clause-level ABSA, not a single neutral doc label.
        return None
    if has_pos:
        return "positive"
    if has_neg:
        return "negative"
    if all(v in {"neut", "neutral"} for v in vals if v):
        return "neutral"
    return None


def build_hoasa_benchmark_and_demo(rng: random.Random) -> dict[str, object]:
    hoasa_paths = [SOURCES["hoasa_valid"]["dest"], SOURCES["hoasa_train"]["dest"]]
    by_label: dict[str, list[str]] = {label: [] for label in CANONICAL_LABELS}
    all_unique: list[str] = []
    seen: set[str] = set()
    aspect_cols: list[str] = []

    for hoasa_path in hoasa_paths:
        with hoasa_path.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            fieldnames = list(reader.fieldnames or [])
            text_col = "review" if "review" in fieldnames else fieldnames[0]
            if not aspect_cols:
                aspect_cols = [c for c in fieldnames if c != text_col]

            for row in reader:
                text = normalize_text(row.get(text_col, ""))
                if len(text) < 10:
                    continue
                key = text.casefold()
                if key in seen:
                    continue
                seen.add(key)
                if hoasa_path == SOURCES["hoasa_valid"]["dest"]:
                    all_unique.append(text)
                doc_label = _derive_hoasa_doc_label(row, aspect_cols)
                if doc_label in by_label:
                    by_label[doc_label].append(text)

    benchmark_rows: list[dict[str, object]] = []
    for label in CANONICAL_LABELS:
        pool = list(by_label[label])
        rng.shuffle(pool)
        for text in pool[:100]:
            benchmark_rows.append({"text": text, "label": label})
    rng.shuffle(benchmark_rows)

    bench_path = BENCHMARK_RAW_DIR / "hoasa_valid_test.csv"
    write_csv(bench_path, ["text", "label"], benchmark_rows)

    demo_pool = list(all_unique)
    rng.shuffle(demo_pool)
    start_date = date(2026, 8, 1)
    demo_out = [
        {
            "id": idx,
            "tanggal": (start_date + timedelta(days=(idx - 1) % 90)).isoformat(),
            "domain": "hotel",
            "feedback": text,
        }
        for idx, text in enumerate(demo_pool[:120], start=1)
    ]
    demo_path = DEMO_DIR / "demo_hoasa_hotel.csv"
    write_csv(demo_path, ["id", "tanggal", "domain", "feedback"], demo_out)

    return {
        "aspect_columns": aspect_cols,
        "benchmark_file": str(bench_path.relative_to(ROOT)),
        "benchmark_rows": len(benchmark_rows),
        "benchmark_labels": dict(Counter(r["label"] for r in benchmark_rows)),
        "demo_file": str(demo_path.relative_to(ROOT)),
        "demo_rows": len(demo_out),
    }


def build_smsa_benchmark(rng: random.Random) -> dict[str, object]:
    smsa_path = SOURCES["smsa_valid"]["dest"]
    by_label: dict[str, list[str]] = {label: [] for label in CANONICAL_LABELS}
    seen: set[str] = set()

    with smsa_path.open("r", encoding="utf-8-sig", newline="") as handle:
        for line in handle:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 2:
                continue
            text = normalize_text(parts[0])
            if len(text) < 8:
                continue
            key = text.casefold()
            if key in seen:
                continue
            try:
                label = normalize_label(parts[1])
            except ValueError:
                continue
            seen.add(key)
            by_label[label].append(text)

    benchmark_rows: list[dict[str, object]] = []
    calib_rows: list[dict[str, object]] = []
    for label in CANONICAL_LABELS:
        pool = list(by_label[label])
        rng.shuffle(pool)
        for text in pool[:100]:
            benchmark_rows.append({"text": text, "label": label})
        for text in pool[100:]:
            calib_rows.append({"text": text, "label": label})
    rng.shuffle(benchmark_rows)
    rng.shuffle(calib_rows)

    bench_path = BENCHMARK_RAW_DIR / "smsa_valid_300.csv"
    calib_path = BENCHMARK_RAW_DIR / "smsa_calib.csv"
    write_csv(bench_path, ["text", "label"], benchmark_rows)
    write_csv(calib_path, ["text", "label"], calib_rows)

    return {
        "benchmark_file": str(bench_path.relative_to(ROOT)),
        "benchmark_rows": len(benchmark_rows),
        "benchmark_labels": dict(Counter(r["label"] for r in benchmark_rows)),
        "calib_file": str(calib_path.relative_to(ROOT)),
        "calib_rows": len(calib_rows),
        "calib_labels": dict(Counter(r["label"] for r in calib_rows)),
    }


def build_prdect_benchmark(rng: random.Random) -> dict[str, object]:
    prdect_path = SOURCES["prdect_id"]["dest"]
    by_label: dict[str, list[str]] = {"positive": [], "negative": []}
    seen: set[str] = set()

    with prdect_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            text = normalize_text(row.get("Customer Review", ""))
            if len(text) < 10:
                continue
            key = text.casefold()
            if key in seen:
                continue
            try:
                label = normalize_label(row.get("Sentiment", ""))
            except ValueError:
                continue
            if label not in by_label:
                continue
            seen.add(key)
            by_label[label].append(text)

    benchmark_rows: list[dict[str, object]] = []
    for label in ("positive", "negative"):
        pool = list(by_label[label])
        rng.shuffle(pool)
        for text in pool[:150]:
            benchmark_rows.append({"text": text, "label": label})
    rng.shuffle(benchmark_rows)

    bench_path = BENCHMARK_RAW_DIR / "prdect_id_test_300.csv"
    write_csv(bench_path, ["text", "label"], benchmark_rows)

    return {
        "benchmark_file": str(bench_path.relative_to(ROOT)),
        "benchmark_rows": len(benchmark_rows),
        "benchmark_labels": dict(Counter(r["label"] for r in benchmark_rows)),
    }


def build_curated_demos() -> dict[str, object]:
    start_date = date(2026, 9, 1)
    restoran_rows = [
        {
            "id": idx,
            "tanggal": (start_date + timedelta(days=idx)).isoformat(),
            "domain": "restoran",
            "feedback": text,
        }
        for idx, text in enumerate(RESTAURANT_FEEDBACK, start=1)
    ]
    taman_rows = [
        {
            "id": idx,
            "tanggal": (start_date + timedelta(days=idx)).isoformat(),
            "domain": "taman_kota",
            "feedback": text,
        }
        for idx, text in enumerate(PUBLIC_PARK_FEEDBACK, start=1)
    ]
    restoran_path = DEMO_DIR / "demo_restoran.csv"
    taman_path = DEMO_DIR / "demo_taman_kota.csv"
    write_csv(restoran_path, ["id", "tanggal", "domain", "feedback"], restoran_rows)
    write_csv(taman_path, ["id", "tanggal", "domain", "feedback"], taman_rows)

    return {
        "restoran": {"demo_file": str(restoran_path.relative_to(ROOT)), "demo_rows": len(restoran_rows)},
        "taman_kota": {"demo_file": str(taman_path.relative_to(ROOT)), "demo_rows": len(taman_rows)},
    }


def main() -> None:
    rng = random.Random(SEED)
    for meta in SOURCES.values():
        download_if_missing(meta["url"], meta["dest"])

    manifest = {
        "seed": SEED,
        "igar_policy": "sealed_testing_and_demo_only",
        "datasets": {
            "smsa": build_smsa_benchmark(rng),
            "igar": build_igar_benchmark_and_demo(rng),
            "hoasa": build_hoasa_benchmark_and_demo(rng),
            "prdect_id": build_prdect_benchmark(rng),
            "curated_demos": build_curated_demos(),
        },
        "demo_checksums": {},
    }

    for demo_file in sorted(DEMO_DIR.glob("*.csv")):
        manifest["demo_checksums"][demo_file.name] = sha256_file(demo_file)

    gitkeep = DEMO_DIR / ".gitkeep"
    if gitkeep.exists():
        gitkeep.unlink()

    BENCHMARK_META_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path = BENCHMARK_META_DIR / "dataset_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[ok] wrote {manifest_path.relative_to(ROOT)}")
    print(json.dumps(manifest, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
