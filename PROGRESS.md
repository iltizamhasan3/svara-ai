# SVARA AI — Development Progress Log

Dokumen ini mencatat seluruh progres pengembangan, keputusan teknis, status GitHub Issues, dan panduan melanjutkan pekerjaan agar seluruh anggota tim dapat langsung mengikuti perkembangan proyek.

---

## Ringkasan Status Tahapan

| Tahap | GitHub Issue | Status | Ringkasan |
|---|---|---|---|
| **Tahap 0** | [#1](https://github.com/iltizamhasan3/svara-ai/issues/1) | `Done` | Persiapan environment lokal (Go 1.27.4, Python 3.12.16), penataan struktur repo & dokumentasi |
| **Tahap 1** | [#2](https://github.com/iltizamhasan3/svara-ai/issues/2) | `Done` | Dataset uji lintas domain (IGAR, HoASA, PRDECT-ID, 4 Demo Presets) & export model ONNX |
| **Tahap 2** | [#3](https://github.com/iltizamhasan3/svara-ai/issues/3) | `Done` | Python ML Microservice (`services/ml`) berbasis ONNX Runtime CPU + Ensemble IndoBERT & IndoBERTweet |
| **Tahap 3** | [#4](https://github.com/iltizamhasan3/svara-ai/issues/4) | `Done` | Go Backend API (`services/api`), SQLite, parser CSV/XLSX, SSE, dan ekspor |
| **Tahap 4** | [#5](https://github.com/iltizamhasan3/svara-ai/issues/5) | `Done` | Web Frontend (`apps/web`) dengan Bun + React + Vite + Tailwind sesuai `docs/DESIGN.md` |
| **Tahap 5** | [#6](https://github.com/iltizamhasan3/svara-ai/issues/6) | `Done` | Docker Compose 2 kontainer (`svara-app` + `svara-ml`), Makefile, & pengujian end-to-end 3 domain |
| **Tahap 6** | [#7](https://github.com/iltizamhasan3/svara-ai/issues/7) | `Done` | Finalisasi dokumentasi `README.md`, hasil evaluasi lintas domain, metrik Docker, dan panduan demo |

---

## Keputusan Arsitektur Utama (Terkunci)

1. **Bentuk Produk:** Aplikasi web lokal (*local-first*), dijalankan lewat `docker compose up` di `http://localhost:8080` tanpa deploy cloud dan tanpa login/autentikasi.
2. **Alur Utama (Human-in-the-Loop ABSA):**
   `Upload CSV/XLSX` → `Deteksi Aspek Otomatis` → `Review Aspek oleh Pengguna (Pilih / Rename / Merge / Tambah Manual)` → `Pemetaan Aspek & Sentimen IndoBERT` → `Dashboard Interaktif & Ekspor`.
3. **Stack Hemat Docker (2 Kontainer):**
   - `svara-app`: Go + SQLite tertanam (`modernc.org/sqlite`) + static build frontend React/Vite (dibangun dengan Bun dan di-embed via `//go:embed`).
   - `svara-ml`: Python FastAPI + ONNX Runtime CPU (tanpa PyTorch di runtime Docker; model ONNX di-mount dari `./models`).
4. **LLM Di-freeze:** Ringkasan berbasis LLM tidak dimasukkan pada rilis ini.
5. **Aturan Kualitas & Git:**
   - Setiap tahapan wajib lulus **100% unit testing yang valid** dan diverifikasi berulang kali sebelum commit & push.
   - Commit menggunakan format **Conventional Commits** berbahasa Indonesia yang baik dan benar.
   - Setelah setiap tahap selesai dan di-push, tutup GitHub Issue terkait.

---

## Log Pengembangan

### 2026-12-01 — Inisialisasi Redesign & Dokumentasi
- **Selesai:**
  - Menyimpan arsip kode lama pada branch lokal `archive/v2-legacy` (commit `4be0578`).
  - Merapikan repositori menjadi struktur monorepo bersih (`apps/web`, `services/api`, `services/ml`, `scripts`, `models`, `data/demo`, `data/storage`, `docs`).
  - Mempertahankan dataset uji `IGAR` (`data/raw/igar` lokal & `data/samples/igar`) serta modul inti `services/ml/app/preprocessing.py` dan `services/ml/app/segmentation.py` beserta unit test-nya.
  - Mengonversi desain Figma `SVARA AI – Hi-Fi Prototype` (`EZNoOaRf2fX5peE1fjOOuz`) menjadi spesifikasi lengkap di [docs/DESIGN.md](docs/DESIGN.md).
  - Menyusun dokumen arsitektur teknis di [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) dan memperbarui [README.md](README.md).
  - Membuat 7 GitHub Issues pelacakan tahapan (`#1`–`#7`) di `iltizamhasan3/svara-ai`.
  - **Tahap 0 (`#1`) Selesai & Tervalidasi:**
    - Toolchain lokal terpasang dan terverifikasi: `Go 1.27.4 (darwin/arm64)`, `Python 3.12.16`, `Bun 1.3.14`, `Docker 29.9.1`.
    - Konfigurasi proyek `services/ml/pyproject.toml` dan virtual environment Python 3.12 (`services/ml/.venv`) siap digunakan.
    - Unit test `services/ml/tests/test_preprocessing.py` & `test_segmentation.py` lulus **11/11 (100%)** pada dua eksekusi berurutan.
  - **Tahap 1 (`#2`) Selesai & Tervalidasi:**
    - Menambahkan `scripts/fetch_multidomain_data.py` untuk dataset benchmark lintas domain (**IGAR** 300 baris 3-kelas *sealed*, **HoASA** hotel 126 baris polaritas murni, **PRDECT-ID** e-commerce 300 baris) serta 4 preset demo di `data/demo/` (`demo_igar_aplikasi.csv`, `demo_hoasa_hotel.csv`, `demo_restoran.csv`, `demo_taman_kota.csv`).
    - Evaluasi 2 kandidat Transformer komunitas (`scripts/benchmark_and_export_onnx.py` → `data/benchmarks/sentiment_benchmark.json`):
      - **Pemenang:** `mdhugol/indonesia-bert-sentiment-classification` (IndoBERT `indobert-base-p1`, `mean_macro_f1 = 0.7753`): IGAR `macro_f1 = 0.6001` (`neutral F1 = 0.4396`), HoASA `macro_f1 = 0.7965` (`acc = 0.8175`), PRDECT-ID `macro_f1 = 0.9292` (`acc = 0.9000`).
      - Pembanding: `w11wo/indonesian-roberta-base-sentiment-classifier` (`mean_macro_f1 = 0.7676`, IGAR `neutral F1 = 0.3457`).
    - Ekspor ke ONNX lokal (`models/manifest.json`, gitignored):
      - Embedding `paraphrase-multilingual-MiniLM-L12-v2` (`448.5 MB`, 384-dim, paritas cosine `1.000000`, `max_abs_diff = 0.0`).
      - Sentimen IndoBERT (`474.99 MB`, paritas label `100%`, `max_prob_diff = 2e-6`, latency CPU `1278.3 ms / 32 teks`).
    - Seluruh unit test (`services/ml/tests/`, termasuk inferensi ONNX standalone tanpa PyTorch/Transformers) lulus **17/17 (100%)** pada dua eksekusi berurutan.
  - **Tahap 2 (`#3`) Selesai & Tervalidasi:**
    - Menambahkan normalisasi noise & kamus 150+ slang kolokial Indonesia (`normalize_for_model` di `services/ml/app/preprocessing.py`: pembersihan HTML, URL, mention, hashtag, tanda baca/huruf berulang ekstrem, tanpa stemming agresif).
    - Memperluas benchmark ke 4 domain (menambahkan **IndoNLU SmSA** 3-kelas berlabel manusia) serta mengevaluasi 3 model + **Soft-Voting Ensemble (`0.6 IndoBERT Base + 0.4 IndoBERTweet`)**:
      - **Human-Annotated Mean Macro-F1:** **`0.9024`** (**SmSA** `0.9123` / `acc 91.33%`, **HoASA** `0.8361` / `acc 82.54%`, **PRDECT-ID** `0.9589` / `acc 93.33%`), mengungguli seluruh model tunggal.
      - **IGAR (Sealed rating-proxy):** `0.6310` (IndoBERT setelah normalisasi slang, naik dari `0.6001`) dan `0.5988` (ensemble); rata-rata 4 domain `0.8265`.
      - Ekspor ONNX v2 (`models/manifest.json`): `embedding` MiniLM (`448.5 MB`, cosine `1.0`), `indobert` (`474.99 MB`, agreement `100%`), `indobertweet` (`422.03 MB`, agreement `100%`).
    - Membangun Python ML Microservice (`services/ml/app/`): `schemas.py`, `embedding_engine.py`, `aspect_engine.py` (clustering adaptif PCA+HDBSCAN / Agglomerative Cosine + c-TF-IDF stopword Indonesia + semantic reassignment pasca-review), `sentiment_engine.py` (ensemble ONNX CPU), dan `main.py` (`/health`, `/ml/discover-aspects`, `/ml/analyze-sentiment`).
    - Seluruh **28/28 (100%)** unit & integration test `services/ml/tests/` (termasuk alur penuh lintas 3 domain nyata: IGAR, Restoran, Taman Kota) lulus pada **2 eksekusi berurutan**.
  - **Audit & Kalibrasi Ensemble (ONNX v3) Selesai & Tervalidasi:**
    - Memperluas pemecahan klausa kontras di `services/ml/app/segmentation.py` (`hanya saja`, `sayangnya`).
    - Menambahkan split kalibrasi disjoint `smsa_calib.csv` (945 baris, 0% overlap dengan seluruh split uji) dan skrip eksperimen fine-tuning selektif 6 layer atas IndoBERT (`scripts/finetune_indobert_multidomain.py`).
    - Hasil ablasi & kalibrasi *Temperature-Scaled Logit Blending* (`data/benchmarks/sentiment_benchmark.json`):
      - `baseline_indobert`: `human_mean_macro_f1 = 0.8788` (`SmSA 0.9057`, `HoASA 0.8053`, `PRDECT-ID 0.9255`).
      - `baseline_ensemble_prob`: `human_mean_macro_f1 = 0.8863` (`SmSA 0.9123`, `HoASA 0.8069`, `PRDECT-ID 0.9397`).
      - **`baseline_ensemble_logit_temp_0.65` (Pemenang ONNX v3):** `human_mean_macro_f1 = 0.8891` (**`SmSA 0.9187`**, **`PRDECT-ID 0.9434`**, `HoASA 0.8053`) dengan kalibrasi temperatur `T_indobert = 1.2699` & `T_indobertweet = 2.6371` (terbukti mengoreksi *overconfidence* IndoBERTweet).
      - `finetuned_indobert` (`0.7862`): ditolak otomatis oleh A/B gate karena ketidakseimbangan HoASA train non-eval (`750 negative / 0 positive`) memicu bias negatif domain.
    - Seluruh **30/30 (100%)** unit & integration test `services/ml/tests/` lulus pada **2 eksekusi berurutan**.
  - **Tahap 3 (`#4`) Selesai & Tervalidasi:**
    - Membangun Go Backend API (`services/api/`, Go 1.24+, Chi router, pure-Go SQLite `modernc.org/sqlite`, `excelize`, `//go:embed` SPA fallback):
      - `internal/parser`: parser CSV/XLSX tahan banting (UTF-8 BOM, fallback Latin-1, auto-detect delimiter `,`/`;`/`\t`/`|`, `LazyQuotes` & `FieldsPerRecord=-1` untuk CSV berantakan, auto-detect kolom feedback & tanggal).
      - `internal/db`: skema SQLite persisten (`sessions`, `feedback_rows`, `analysis_units`, `aspects`, `unit_predictions`) dengan WAL mode dan cascade delete.
      - `internal/service` & `internal/handler`: REST API `/api/v1/*`, orkestrator job async + live progress **SSE** (`/events`), agregasi Dashboard & Top Negative Issues, Executive Summary lintas sesi, serta ekspor CSV (UTF-8 BOM) & XLSX (2 sheet).
    - Seluruh unit & integration test Go (`internal/parser`, `internal/db`, `internal/handler` termasuk alur penuh upload → SSE → review aspek → analisis → dashboard → executive → export CSV/XLSX → delete) lulus **100% dengan `-race -count=1`** pada dua eksekusi uncached, serta `go build ./cmd/server` berhasil bersih.
  - **Tahap 4 (`#5`) Selesai & Tervalidasi:**
    - Membangun Web Frontend (`apps/web/`, Bun + React 19 + TypeScript + Vite + Tailwind CSS + Recharts + Lucide) sesuai spesifikasi `docs/DESIGN.md` (`#2F5BEA`, `#F7F8FA`, `#1F7A4D`, `#B3361F`, `#5B6573`, font `Arimo`, TopBar `61px`, container `max-w-[1160px]`, tanpa Auth dan tanpa blok LLM).
    - Mengimplementasikan 7 layar utama: `HomePage` (`03`), `HistoryPage` (`09`), `NewAnalysisPage` (`04` + Drag-and-Drop CSV/XLSX + 4 Quick Demo Presets lintas domain), `ProcessingPage` (`05` live SSE), `AspectReviewPage` (`05b` Human-in-the-Loop: centang/hapus, rename, edit kata kunci, merge aspek, tambah aspek manual), `DashboardPage` (`06` + ekspor CSV/XLSX), `AspectExplorerPage` (`07` + filter kata kunci & modal Detail Feedback), dan `ExecutivePage` (`10`).
    - Validasi: `bun run typecheck` (`tsc --noEmit` 0 error), `bun test` lulus **8/8 (100%)** pada **2 eksekusi berurutan**, `bun run build` berhasil dalam 1.82s, dan `go test ./... -race -count=1` tetap lulus 100%.
    - **Audit & Optimasi Web (`apps/web/`):**
      - Code-splitting per halaman (`React.lazy` + `<Suspense>`) dan pemisahan vendor chunk di `vite.config.ts` (`react-vendor`, `recharts`, `icons`) — menghilangkan peringatan chunk > 500 kB (`index.js` 226 kB / 70 kB gzip; `recharts` hanya dimuat di rute grafik).
      - Komposisi komponen form & status eksplisit (`TextInput`, `SelectInput`, `ErrorBanner`) serta sinkronisasi filter sentimen & aspek ke URL query params (`useSearchParams`).
      - Peningkatan aksesibilitas & standar UI: skip link `#main-content`, `aria-label` pada seluruh tombol ikon & kontrol form, `aria-current`/`aria-pressed`, `tabular-nums` pada KPI/persentase/tabel, `content-visibility: auto` pada baris tabel panjang, `overscroll-contain` pada modal, `prefers-reduced-motion`, dan `touch-action: manipulation`.
      - Validasi ulang: `bun run typecheck` (0 error), `bun test` lulus **8/8 (100%)** 2x berturut-turut, `bun run build` (1.74s), dan `go test ./... -race -count=1` (100% pass).
    - **Standarisasi Antislop & Pembersihan Model Lama:**
      - Menghapus artefak model lokal versi lama yang tidak lagi dipakai di `models/` (~950 MB: ekspor tunggal v1 `models/sentiment/model.onnx` beserta tokenizer-nya serta checkpoint eksperimen fine-tuning `models/checkpoints/indobert_multidomain/`), menyisakan aset aktif `onnx-v3` (`embedding/`, `sentiment/indobert/`, `sentiment/indobertweet/`, `manifest.json`).
      - Perbaikan kontras WCAG AA terukur (`contrast-check.py`): mengganti teks muted `#8A94A3` (3.07:1 fail) menjadi `#636D7C` (5.24:1 pada `#FFFFFF` & 4.93:1 pada `#F7F8FA`, PASS AA).
      - Responsivitas mobile & aksesibilitas: drawer navigasi mobile berlabel `Menu`/`Tutup` di `Layout.tsx`, tap target minimal `44x44px` pada tombol aksi/ikon/modal, fokus otomatis & restorasi fokus pada `Modal`, aturan `cursor: pointer` pada base CSS, penghapusan em-dash (`R-02`) dan komentar redundan, serta penambahan error state (`ErrorBanner`) di `HistoryPage`, `DashboardPage`, `AspectExplorerPage`, dan `ExecutivePage`.
      - Validasi penuh: `pytest` ML lulus **30/30** 2x berturut-turut, `bun run typecheck` (0 error), `bun test` **8/8** 2x berturut-turut, `bun run build` (1.92s), dan `go test ./... -race -count=1` (100% pass).
  - **Tahap 5 (`#6`) Selesai & Tervalidasi:**
    - Menambahkan `.dockerignore`, `services/ml/Dockerfile` (`python:3.11-slim` + ONNX Runtime CPU, tanpa PyTorch), `services/api/Dockerfile` (multi-stage Bun build + Go static binary + embedded SPA pada `alpine:3.21`), `docker-compose.yml` (2 kontainer: `svara-ml` + `svara-app`), `Makefile`, dan skrip verifikasi `scripts/e2e_docker_test.py`.
    - Memperbaiki 2 temuan nyata hasil uji Docker end-to-end: guard kedalaman parent path `DEFAULT_MODELS_DIR` di `services/ml/app/main.py` dan keunikan global `analysis_units.id` lintas sesi (`sessionID + ":" + u.UnitID`) di `services/api/internal/service/analysis.go` beserta regression test `TestMultiSessionDiscoverDoesNotCollideUnitIDs`.
    - Pengukuran nyata kontainer Docker (`colima-sage`, aarch64):
      - Ukuran image: `svara-ai-app:local` **35.5 MB**, `svara-ai-ml:local` **800 MB** (terverifikasi bebas PyTorch).
      - Konsumsi RAM: `svara-app` **4.77 MiB** (idle) / **15.35 MiB** (pasca-inferensi); `svara-ml` **2.12 GiB** (idle) / **2.57 GiB** (pasca-inferensi dengan 3 model ONNX aktif).
    - Uji end-to-end 5 tahap lintas 3 domain (`igar_aplikasi` upload CSV multipart, `hoasa_hotel` preset, `restoran` preset; mencakup review aspek rename/merge/manual, paritas 100% Dashboard = CSV = XLSX 2-sheet, Executive Dashboard, dan hapus sesi) lulus **100% pada 2 eksekusi berurutan** (`data/benchmarks/e2e_docker_report.json`), dan `make test` (ML + Go + Web) lulus 100%.
  - **Tahap 6 (`#7`) Selesai & Tervalidasi:**
    - Mengukur cold-start penuh Docker (`docker compose up -d --wait`: **110.7 detik** hingga kedua kontainer sehat dengan 3 model ONNX dimuat).
    - Memverifikasi ulang seluruh test suite lulus 100%: `make test` (30/30 Python ML pytest, Go `-race -count=1`, 8/8 Bun Web test + `tsc --noEmit`) serta `make test-e2e` (3 domain nyata + Executive + cleanup).
    - Memfinalisasi `README.md` dengan tabel hasil evaluasi lintas domain (`SmSA`, `HoASA`, `PRDECT-ID`, `IGAR` sealed), metrik ukuran/cold-start/RAM/durasi Docker terukur, dan panduan demo lokal `http://localhost:8080`.
  - **Revisi Pengalaman Web (Apple-Style Motion, Landing, Docs, Privasi/Cookie & 6 Dataset Uji Unseen):**
    - Menambahkan 6 dataset CSV uji lintas domain yang belum pernah dilihat model di `data/test_upload/` (`01_puskesmas_kesehatan_35rows.csv` 35 baris, `02_transportasi_umum_50rows.csv` 50 baris, `03_kampus_akademik_65rows.csv` 65 baris, `04_bank_digital_fintech_80rows.csv` 80 baris, `05_wisata_alam_45rows.csv` 45 baris, `06_logistik_ekspedisi_95rows.csv` 95 baris ber-delimiter `;`) beserta endpoint unduh aman `/api/v1/test-datasets` di Go API dan mount volume di Docker.
    - Mengintegrasikan `motion` (`motion/react` dengan kurva Apple ease & spring physics + `MotionConfig reducedMotion="user"`), `@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-accordion`, serta tipografi `Plus Jakarta Sans` + `IBM Plex Mono`.
    - Membangun `LandingPage` (`/` dengan simulasi pemecahan klausa interaktif, 5 tahap alur kerja interaktif, dan pita benchmark terverifikasi), `DocsPage` (`/docs`), `PrivacyPage` (`/privacy`), `TermsPage` (`/terms`), serta banner & modal `CookieConsent` lokal yang fungsional.
    - Memindahkan workspace utama ke `/workspace`, menambahkan panel unduh 6 dataset uji unseen di `/analyses/new`, serta memverifikasi seluruh test (`go test -race` 2x, `bun run typecheck`, `bun test` 8/8 2x, `vite build`, smoke 5 rute + 6 dataset, dan `make test-e2e`).
  - **Revisi Navigasi, Workspace Terpadu, Branding Deployable, Layout Upload, & Neutral Gate Sentimen:**
    - Menyederhanakan navbar menjadi 3 menu utama (`Home`, `Workspace`, `Docs`) ditambah indikator status engine dan tombol `+ New Analysis`, serta menyatukan riwayat sesi dan `Executive Overview` ke dalam tab di `/workspace` (`/history` dan `/executive` diarahkan ke `/workspace`).
    - Mengganti copy menjadi bilingual natural (istilah umum UI berbahasa Inggris, penjelasan berbahasa Indonesia) dan menghapus penekanan branding "local-only / privacy-first" agar positioning fokus pada platform ABSA siap deploy (termasuk dukungan `VITE_API_BASE_URL` di `apps/web/src/lib/api.ts` untuk deployment hybrid Vercel + Hugging Face Spaces / VPS).
    - Menata ulang `/analyses/new` menjadi 2 kolom pada desktop (`lg:col-span-8` area utama Upload Dataset + `lg:col-span-4` sidebar kanan ringkas dan scrollable untuk `Unseen CSV (6)` & `Quick Demo (4)`).
    - Menambahkan **High-Precision Neutral Gate** (`neutral_min_prob = 0.68`, `polarity_min_prob = 0.28`) di `services/ml/app/sentiment_engine.py` dan `models/manifest.json` agar keluhan atau pujian yang ambigu tidak terserap ke kelas `neutral`, sambil tetap menjaga kalimat faktual murni tetap `neutral`.
    - Validasi penuh: `pytest` ML lulus **31/31** 2x berturut-turut, `bun run typecheck` (0 error), `bun test` **8/8** 2x berturut-turut, `bun run build` bersih, `go test ./... -race -count=1` 100% pass, rebuild Docker 2 kontainer sehat, smoke HTTP 200 di seluruh rute, dan `make test-e2e` lulus 100%.
  - **Revisi Ekstraksi Aspek Multi-Prototipe, Editorial UX Laws, & Polish Visual:**
    - **Branding Kustom:** Mengganti ikon globe generik dengan `/favicon.svg` (`apps/web/public/favicon.svg`) dan komponen `<BrandMark />` (`apps/web/src/components/BrandMark.tsx`).
    - **Hybrid Aspect Discovery & Multi-Prototype Assignment:** Memperbarui `services/ml/app/aspect_engine.py`, `schemas.py`, Go API (`mlclient/client.go`, `service/analysis.go`), dan frontend (`aspectReview.ts`, `types.ts`) dengan Hybrid Semantic-Lexical Ward Clustering (MiniLM ONNX + TF-IDF/SVD + c-TF-IDF dengan normalisasi `-nya` dan compound token seperti `wi-fi`/`e-ktp`), penerusan `sample_texts`, serta `similarity_threshold = 0.22` agar cakupan aspek merata tanpa menumpuk di `Umum / Lainnya` (teruji di `test_aspect_engine.py`: 0%–4.4% unassigned lintas 7 dataset).
    - **Editorial UX Laws & Polish Visual:** Menambahkan `WorkflowStepper` pada alur analisis, menyelaraskan palet editorial (`#14181F`, `#F5F4F0`, `#2F5BEA`) di seluruh halaman termasuk `AspectExplorerPage`, menghapus pill `Engine Ready` di navbar, mengunci header (`fixed inset-x-0 top-0`) + `overscroll-behavior: none` di `index.css` untuk mencegah tarikan navbar dan celah background bottom saat overscroll, menyinkronkan preview Stage 02 (`7 aspects · 97% mapped` dengan 7 segmen bar & 7 chip ber-dot warna), merapikan copy `HoASA Hotel ABSA`, mengubah seluruh backtick literal di `DocsPage`, `PrivacyPage`, dan `CookieConsent` menjadi elemen `<code>`, serta menyinkronkan metrik live ensemble + Neutral Gate pada `/` dan `/docs` (`0.8948` Human Mean Macro-F1: `PRDECT-ID 95.59%`, `SmSA 91.12%`, `HoASA 81.72%`, `IGAR 54.28%`).
    - **Validasi Penuh:** `pytest` ML lulus **33/33**, `bun run typecheck` (0 error), `bun test` **8/8** lulus 2x berturut-turut, `bun run build` bersih, 21 pasangan warna lolos WCAG AA (`contrast-check.py`), `go test ./... -race -count=1` 100% pass, rebuild container Docker `svara-app`, seluruh 9 rute HTTP merespons `200 OK`, dan `make test-e2e` lulus **100%** (`igar_aplikasi`, `hoasa_hotel`, `restoran`, `executive`, `cleanup` di `data/benchmarks/e2e_docker_report.json`).
  - **Audit Lanjutan & Hardening Lintas Stack:**
    - **Sinkronisasi `README.md`:** Memperbarui tagline agar selaras dengan positioning platform ABSA siap deploy serta menyinkronkan tabel benchmark ke metrik live ensemble aktif + Neutral Gate (`0.8948` Human Mean Macro-F1).
    - **Fungsionalitas Cookie Preferences & Kebersihan Web:** Menyambungkan opsi `rememberUiFilters` di `CookieConsent.tsx` ke persistensi filter status di `HomePage.tsx` (`svara_workspace_prefs`), menyelaraskan label status/sentimen (`format.ts`, `format.test.ts`, `SentimentCharts.tsx`) ke Bahasa Inggris konsisten, serta menghapus file halaman lama yang tidak dipakai (`HistoryPage.tsx`, `ExecutivePage.tsx`).
    - **Peningkatan ML & Keamanan CORS:** Memperluas `LABEL_STOPWORDS` (`bersih`, `tepat`, `utama`, `merusak`, `ditaruh`, `kena`, `ulang`, `mendadak`) dan daftar akronim kapital (`PIN`, `ATM`, `SMS`, `UI`, `UX`, `JKN`) di `services/ml/app/aspect_engine.py`, menghapus duplikasi key `"tp"` di `services/ml/app/preprocessing.py`, serta menambahkan dukungan env var `ALLOWED_ORIGINS` dengan `Vary: Origin` di `services/api/internal/handler/router.go` beserta unit test `TestCORSAllowedOrigins`.
    - **Validasi Penuh:** `bun run typecheck` (0 error), `bun test` **8/8** x2, `bun run build` (2.66s), `go test ./... -race -count=1` x2 (100% pass), `pytest` ML **33/33** x2, rebuild penuh Docker (`svara-ml` + `svara-app` Healthy), 9 rute HTTP `200 OK`, dan `make test-e2e` lulus **100%**.
  - **Implementasi Native Go OAuth2 (Google & GitHub) + Mode Tamu Baca-Saja:**
    - **Database & Backend OAuth2 (`services/api`):** Menambahkan tabel `users` dan `auth_sessions` (token disimpan sebagai hash SHA-256) serta migrasi kolom `sessions.user_id` di `internal/db/sqlite.go` & `internal/db/auth.go`, klien OAuth2 native Google & GitHub tanpa dependensi pihak ketiga di `internal/auth/oauth.go`, endpoint `/api/v1/auth/me`, `/api/v1/auth/{provider}`, `/api/v1/auth/callback/{provider}`, `/api/v1/auth/logout` dengan HTTP-only cookie (`svara_session`) & CSRF state check di `internal/handler/auth.go`, serta middleware `requireAuth` pada seluruh endpoint tulis analisis (`POST /sessions`, `PATCH`, `DELETE`, `discover-aspects`, `PUT /aspects`, `analyze`) agar tamu tetap bisa membaca Dashboard/Docs namun wajib login untuk membuat atau mengubah analisis.
    - **Frontend OAuth & Guest Guard (`apps/web`):** Menambahkan `AuthContext.tsx`, halaman `/login` (`LoginPage.tsx`) dengan tombol 1-klik Google & GitHub + *Continue as Guest*, tombol `Sign In` / profil user & `Sign Out` di `Layout.tsx`, gate login di `NewAnalysisPage.tsx`, banner mode tamu + pembatasan aksi ubah/hapus di `HomePage.tsx`, serta `credentials: "include"` pada seluruh request API & SSE (`api.ts`).
    - **Konfigurasi & Dokumentasi Env:** Menambahkan `.env.example` dan meneruskan variabel OAuth (`AUTH_REQUIRED`, `PUBLIC_BASE_URL`, `FRONTEND_BASE_URL`, `ALLOWED_ORIGINS`, `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET`) di `docker-compose.yml`.
    - **Validasi Penuh:** `bun run typecheck` (0 error), `bun test` **8/8** x2, `bun run build` (3.01s), `go test ./... -race -count=1` x2 lulus 100% (termasuk `TestOAuthGuestWriteBlockedAndFullLoginFlow` untuk Google + GitHub OAuth + invalid state + guest 401 + logout), rebuild `svara-app` Healthy, 11 rute HTTP `200 OK`, dan `e2e_docker_test.py` lulus verifikasi `auth_guard` (tamu boleh baca, `POST /api/v1/sessions` ditolak `401`).
    - **Penguatan Proteksi Workspace & Pembersihan Copy Login:** Memproteksi seluruh rute `/api/v1/sessions/*` dan `/api/v1/executive` dengan `requireAuth` agar tamu tidak dapat melihat riwayat sesi di `/workspace` sebelum login, merampingkan copy di `LoginPage.tsx`, `HomePage.tsx`, dan `NewAnalysisPage.tsx`, serta menghapus kotak pesan teknis `.env` dari antarmuka login publik. Validasi ulang lulus 100% (`bun test` 8/8 x2, `tsc --noEmit`, `vite build`, `go test -race` x2, rebuild `svara-app` Healthy, dan `e2e_docker_test.py` PASS: tamu `GET`/`POST /api/v1/sessions` ditolak `401`).
    - **Isolasi Data Multi-User (`user_id`), Vercel SPA Rewrite, & Persiapan CLI Deploy:**
      - Menambahkan kolom & indeks `user_id` di struct `db.Session` (`CreateSession`, `GetSession`, `ListSessionsByUser`) serta context helper `service.WithUserID` / `requireSessionOwnership` di `services/api/internal/service/analysis.go` dan `internal/handler/auth.go` sehingga setiap pengguna yang login hanya dapat melihat, mengubah, mengekspor, dan menghapus sesi analisis miliknya sendiri (akses lintas pengguna ditolak `404 Not Found` termasuk pada `/executive`, `/dashboard`, `/events`, dan `/export`).
      - Menambahkan unit test `TestMultiUserSessionIsolation` di `services/api/internal/handler/auth_test.go` untuk memverifikasi isolasi penuh antara User A (GitHub) dan User B (Google).
      - Menambahkan konfigurasi SPA rewrite `apps/web/vercel.json` (`/(.*) -> /index.html`) agar refresh langsung pada rute frontend di Vercel tidak 404.
      - Memverifikasi **Vercel CLI** (`54.21.0`) dan memasang **Hugging Face CLI** (`hf 2.5.0` via Homebrew) agar deployment dari terminal siap dijalankan.
    - **Mode Demo Lokal Tanpa Login (`AUTH_REQUIRED=false`):** Menonaktifkan sementara kewajiban login OAuth secara default (`AUTH_REQUIRED=false` di `config.go`, `docker-compose.yml`, dan `.env.example`) serta menyembunyikan tombol `Sign In` di `Layout.tsx` ketika `authRequired=false` agar demo lokal di `http://localhost:8080` langsung dapat dipakai tanpa login; fitur OAuth & isolasi multi-user tetap siap diaktifkan kembali kapan saja dengan `AUTH_REQUIRED=true`.
    - **Perapihan Repositori, Lisensi MIT, Appendix Docs, & Rilis `v3.0.0`:**
      - Merapikan `README.md` agar ringkas dan berfokus pada inti produk, tutorial setup lokal dari `git clone`, struktur proyek, serta tabel tautan bergaya appendix ke `docs/`.
      - Memisahkan detail evaluasi model & performa Docker ke `docs/BENCHMARKS.md` (Appendix A) serta panduan deployment VPS & OAuth2 ke `docs/DEPLOYMENT.md` (Appendix D), menambahkan berkas `LICENSE` (MIT License atas nama `Group 13 (SVARA AI)`), serta menampilkan daftar anggota **Team (Group 13)** di `README.md`.
      - Melengkapi metadata GitHub **About** (deskripsi + topics), menghapus 2 rilis model lama (`ai-model-v1.0.0`, `ai-model-v2.0.0`), dan menerbitkan rilis resmi `v3.0.0`.
  - **Upgrade Model v4 INT8, Hardening Keamanan Produksi, Open Graph, & Live Deployment (`svara-ai.web.id`):**
    - Mempromosikan ensemble ONNX v4 INT8 (`0.55 IndoBERT-Large + 0.45 IndoBERT-Base + MiniLM`, `~559 MB` di disk, `~1.09 GiB` Peak RSS, **`0.8994` Human Mean Macro-F1**) melalui `scripts/export_models_int8_v4.py`.
    - Menerapkan audit & perbaikan keamanan menyeluruh: strict CORS tanpa wildcard ber-kredensial, `http.MaxBytesReader`, per-IP rate limiter, antrean job ML (`MAX_CONCURRENT_ML_JOBS=1`), proteksi CSV formula injection, sanitasi open redirect & header filename, header `CSP`/`HSTS`/`COOP`, serta tuning memori ONNX Runtime (`kSameAsRequested`, `MALLOC_ARENA_MAX=2`, `GOMEMLIMIT=128MiB`).
    - Menambahkan Open Graph preview card (`apps/web/public/og-image.png`, `1200x630`, `88.2 KB`) & meta tags di `apps/web/index.html`.
    - Live production aktif di **`https://svara-ai.web.id`** (Ubuntu 24.04 VPS 2 vCPU / 2 GiB RAM + 4 GB swap, `docker-compose.vps.yml` + `Caddyfile` HTTPS otomatis, Google & GitHub OAuth2 aktif penuh).
- **Status Akhir:** Seluruh tahapan pengembangan, upgrade model INT8 v4, audit & hardening keamanan, Open Graph, dokumentasi appendix, dan deployment produksi live di `https://svara-ai.web.id` selesai 100%.
