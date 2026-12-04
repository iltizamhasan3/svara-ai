# SVARA AI — System Architecture

Dokumen ini menjelaskan arsitektur teknis **SVARA AI** sebagai aplikasi web untuk analisis sentimen berbasis aspek (*Aspect-Based Sentiment Analysis*) berbahasa Indonesia lintas domain, baik untuk mode demo lokal maupun *production* (**[svara-ai.web.id](https://svara-ai.web.id)**).

---

## 1. Prinsip Arsitektur

1. **Hemat Resource & Self-Hosted:** Seluruh pemrosesan data, penyimpanan riwayat SQLite, dan inferensi 3 model AI berjalan mandiri di CPU tanpa GPU maupun API LLM eksternal.
2. **Arsitektur Kontainer Ringan:**
   - `svara-app` (~35,5 MB): Binary tunggal Go + SQLite tertanam + static build frontend React/Vite (`//go:embed`) + native OAuth2 (Google & GitHub) + antrean job ML (`MAX_CONCURRENT_ML_JOBS=1`).
   - `svara-ml` (~800 MB): Layanan Python FastAPI berbasis **ONNX Runtime CPU (INT8)** tanpa dependency PyTorch di runtime. Bobot model ONNX v4 INT8 (`~559 MB`) di-mount *read-only* (`./models:/models:ro`) dengan konsumsi Peak RSS `~1,09 GiB`.
   - `caddy` (opsional di `docker-compose.vps.yml`, ~15 MiB RAM): *Reverse proxy* dengan HTTPS Let's Encrypt otomatis, header `HSTS`/`CSP`, dan dukungan *streaming* SSE tanpa buffering.
3. **Domain-Agnostic dengan Human-in-the-Loop:** Alur analisis memisahkan tahap **Penemuan Aspek Otomatis** dan **Analisis Sentimen Ensemble INT8** melalui checkpoint **Review Aspek** agar pengguna dapat memverifikasi, mengubah nama, menggabungkan, menghapus, atau menambah aspek sebelum klasifikasi utama berjalan.
4. **LLM Di-freeze:** Sistem inti tidak bergantung pada LLM. Slot integrasi ringkasan otomatis bersifat opsional untuk pengembangan masa depan.

---

## 2. Diagram Arsitektur

```mermaid
flowchart LR
    Browser["Browser (localhost:8080)"]

    subgraph App["Container 1: svara-app (~30 MB)"]
        UI["Static Web UI\n(React + Vite + Tailwind + Bun Build\nembedded via go:embed)"]
        API["Go HTTP Server (Chi)\n• CSV/XLSX Parser\n• Job Orchestrator\n• SSE Event Bus\n• Aggregation & Export"]
        DB[("SQLite\n./data/storage/svara.db")]
    end

    subgraph ML["Container 2: svara-ml (~500-700 MB)"]
        FAST["FastAPI Internal Service"]
        SEG["Preprocessing &\nClause Segmentation"]
        ASP["Aspect Engine\n(MiniLM ONNX + Adaptive Clustering\n+ c-TF-IDF + Semantic Assignment)"]
        SENT["Sentiment Engine\n(IndoBERT ONNX 3-Class)"]
    end

    VOL[("Host Volume ./models\nONNX Checkpoints + manifest.json")]

    Browser <-->|"HTTP + SSE"| API
    Browser --> UI
    API <--> DB
    API <-->|"Internal HTTP JSON"| FAST
    FAST --> SEG --> ASP
    FAST --> SENT
    ASP -.-> VOL
    SENT -.-> VOL
```

---

## 3. Alur Pipeline (5 Tahap)

1. **Upload & Column Mapping (`POST /api/v1/sessions`):**
   - Go menerima file `.csv` (UTF-8 / BOM, auto-detect delimiter `,` atau `;`) atau `.xlsx` (`excelize`), atau memuat *Demo Preset* dari `data/demo/`.
   - Menyimpan metadata sesi dan baris valid ke SQLite, mengembalikan 10 baris pratinjau serta rekomendasi kolom feedback.
2. **Automatic Aspect Discovery (`POST /api/v1/sessions/{id}/discover-aspects`):**
   - Go memicu job async ke `svara-ml` (`POST /ml/discover-aspects`) sambil menyiarkan status via SSE (`/api/v1/sessions/{id}/events`).
   - `svara-ml` menjalankan normalisasi + segmentasi klausa kontras, menghasilkan vektor embedding via `paraphrase-multilingual-MiniLM-L12-v2` (ONNX), mengelompokkan secara adaptif (**UMAP + HDBSCAN** untuk ≥ 40 unit; **KMeans/Agglomerative + Silhouette** untuk < 40 unit), dan mengekstrak kata kunci **c-TF-IDF** serta 3 kutipan ulasan representatif per kandidat aspek.
3. **Human-in-the-Loop Aspect Review (`PUT /api/v1/sessions/{id}/aspects`):**
   - Pengguna meninjau kandidat aspek di antarmuka web: memilih/membuang, mengubah nama dan kata kunci, menggabungkan (*merge*) aspek, atau menambahkan aspek baru secara manual.
4. **Per-Aspect Sentiment Analysis (`POST /api/v1/sessions/{id}/analyze`):**
   - Go mengirim daftar unit klausa dan aspek terkonfirmasi ke `svara-ml` (`POST /ml/analyze-sentiment`).
   - `svara-ml` memetakan setiap unit ke aspek terkonfirmasi menggunakan *cosine similarity* antara embedding unit dan embedding `"{nama_aspek}: {keywords}"` (fallback `"Umum / Lainnya"` jika di bawah threshold), lalu menjalankan batch inference **IndoBERT ONNX** untuk menghasilkan label (`positive`, `neutral`, `negative`), `confidence`, dan probabilitas tiap kelas.
   - Go menyimpan hasil prediksi ke SQLite dan menghitung agregasi metrik per aspek serta *Top Negative Issues*.
5. **Interactive Dashboard & Export (`GET /dashboard`, `/executive`, `/export`):**
   - Antarmuka menyajikan distribusi sentimen, matriks sentimen per aspek, eksplorasi klausa per aspek, ringkasan eksekutif lintas sesi, dan ekspor hasil CSV/XLSX.

---

## 4. Skema Database Lokal (SQLite)

File database tersimpan persisten di `./data/storage/svara.db`:

| Tabel | Fungsi | Kolom Utama |
|---|---|---|
| `sessions` | Metadata setiap sesi analisis | `id`, `name`, `filename`, `text_column`, `date_column`, `total_rows`, `valid_rows`, `skipped_rows`, `status`, `progress`, `current_stage`, `error_message`, `created_at`, `updated_at` |
| `feedback_rows` | Baris mentah valid dari CSV/XLSX | `id`, `session_id`, `source_row_number`, `raw_text`, `feedback_date` |
| `analysis_units` | Pecahan kalimat/klausa per baris | `id`, `session_id`, `row_id`, `source_row_number`, `unit_index`, `text` |
| `aspects` | Kandidat & aspek hasil review pengguna | `id`, `session_id`, `name`, `keywords_json`, `sample_texts_json`, `unit_count`, `status` (`candidate`/`confirmed`/`excluded`), `is_manual` |
| `unit_predictions` | Hasil pemetaan aspek & sentimen IndoBERT | `id`, `session_id`, `unit_id`, `aspect_id`, `aspect_similarity`, `sentiment`, `confidence`, `prob_positive`, `prob_neutral`, `prob_negative` |

---

## 5. Kontrak API Ringkas

### Go Public API (`/api/v1`)
- `GET /api/v1/health` — Status API, SQLite, dan konektivitas `svara-ml`.
- `GET /api/v1/demo-presets` — Daftar preset dataset lintas domain di `data/demo/`.
- `POST /api/v1/sessions` — Buat sesi dari unggahan CSV/XLSX atau preset demo.
- `GET /api/v1/sessions` — Daftar riwayat sesi + statistik ringkas untuk Beranda.
- `GET /api/v1/sessions/{id}` — Detail sesi, pratinjau, dan daftar aspek.
- `PATCH /api/v1/sessions/{id}` — Ubah nama sesi atau konfigurasi kolom.
- `DELETE /api/v1/sessions/{id}` — Hapus sesi beserta seluruh data turunannya.
- `POST /api/v1/sessions/{id}/discover-aspects` — Jalankan tahap deteksi aspek (async).
- `PUT /api/v1/sessions/{id}/aspects` — Simpan daftar aspek hasil review pengguna.
- `POST /api/v1/sessions/{id}/analyze` — Jalankan pemetaan aspek & sentimen IndoBERT (async).
- `GET /api/v1/sessions/{id}/events` — Stream SSE progres tahap analisis.
- `GET /api/v1/sessions/{id}/dashboard` — Agregasi KPI, sentimen per aspek, top negative issues, dan daftar unit terfilter.
- `GET /api/v1/sessions/{id}/export?format=csv|xlsx` — Unduh hasil lengkap.
- `GET /api/v1/executive` — Ringkasan metrik lintas seluruh sesi selesai.

### Python ML Internal API (`svara-ml:8001`)
- `GET /health` — Status kesiapan model ONNX & metadata `manifest.json`.
- `POST /ml/discover-aspects` — Input baris feedback → Output daftar unit klausa + kandidat aspek (nama, kata kunci, contoh ulasan, jumlah unit).
- `POST /ml/analyze-sentiment` — Input daftar unit klausa + aspek terkonfirmasi → Output pemetaan aspek + label sentimen IndoBERT, confidence, dan probabilitas 3 kelas.
