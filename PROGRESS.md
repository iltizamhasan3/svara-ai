# SVARA AI — Development Progress Log

Dokumen ini mencatat seluruh progres pengembangan, keputusan teknis, status GitHub Issues, dan panduan melanjutkan pekerjaan agar seluruh anggota tim dapat langsung mengikuti perkembangan proyek.

---

## Ringkasan Status Tahapan

| Tahap | GitHub Issue | Status | Ringkasan |
|---|---|---|---|
| **Tahap 0** | [#1](https://github.com/iltizamhasan3/svara-ai/issues/1) | `Done` | Persiapan environment lokal (Go 1.27.4, Python 3.12.16), penataan struktur repo & dokumentasi |
| **Tahap 1** | [#2](https://github.com/iltizamhasan3/svara-ai/issues/2) | `Next` | Dataset uji lintas domain (IGAR, HoASA, PRDECT-ID, Demo Presets) & export model ONNX |
| **Tahap 2** | [#3](https://github.com/iltizamhasan3/svara-ai/issues/3) | `Pending` | Python ML Microservice (`services/ml`) berbasis ONNX Runtime CPU |
| **Tahap 3** | [#4](https://github.com/iltizamhasan3/svara-ai/issues/4) | `Pending` | Go Backend API (`services/api`), SQLite, parser CSV/XLSX, SSE, dan ekspor |
| **Tahap 4** | [#5](https://github.com/iltizamhasan3/svara-ai/issues/5) | `Pending` | Web Frontend (`apps/web`) dengan Bun + React + Vite + Tailwind sesuai `docs/DESIGN.md` |
| **Tahap 5** | [#6](https://github.com/iltizamhasan3/svara-ai/issues/6) | `Pending` | Docker Compose 2 kontainer (`svara-app` + `svara-ml`) & pengujian end-to-end |
| **Tahap 6** | [#7](https://github.com/iltizamhasan3/svara-ai/issues/7) | `Pending` | Finalisasi dokumentasi, hasil evaluasi lintas domain, dan kesiapan demo |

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
- **Langkah Berikutnya (Tahap 1 — Issue #2):**
  - Menyiapkan dataset pengujian lintas domain (IGAR, HoASA, PRDECT-ID, serta preset demo di `data/demo/`) dan mengevaluasi/mengekspor model embedding serta IndoBERT sentimen ke format ONNX.
