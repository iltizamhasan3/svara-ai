# Appendix A: Cross-Domain Benchmarks & Docker Performance

Dokumen ini merangkum evaluasi model sentimen lintas domain, paritas PyTorch-to-ONNX, serta jejak resource dan verifikasi end-to-end pada stack Docker SVARA AI.

---

## 1. Cross-Domain Sentiment Evaluation

Seluruh kandidat model diuji menggunakan [`scripts/benchmark_and_export_onnx.py`](../scripts/benchmark_and_export_onnx.py) pada 4 domain ulasan berbahasa Indonesia (`max_length = 128`, normalisasi `normalize_for_model`, serta kalibrasi temperatur yang di-fit secara terpisah pada `smsa_calib.csv` berisi 945 baris):

| Candidate Model | SmSA (3-class, Human) | HoASA Hotel (Pure Polarity) | PRDECT-ID E-Commerce | IGAR Apps (Sealed Proxy) | Human Mean Macro-F1 |
|---|---:|---:|---:|---:|---:|
| `baseline_indobert` (`mdhugol`) | `0.9057` (acc `90.67%`) | `0.8053` (acc `82.54%`) | `0.9255` (acc `89.00%`) | `0.5879` (acc `59.33%`) | `0.8788` |
| `indobertweet` (`Aardiiiiy`) | `0.7422` (acc `74.33%`) | `0.6232` (acc `64.29%`) | `0.9270` (acc `87.00%`) | `0.5570` (acc `57.33%`) | `0.7641` |
| `finetuned_indobert` *(rejected)* | `0.8999` (acc `90.00%`) | `0.5402` (acc `80.16%`) | `0.9184` (acc `89.00%`) | `0.5109` (acc `53.67%`) | `0.7862` |
| `baseline_ensemble_prob` (`0.60 / 0.40`) | `0.9123` (acc `91.33%`) | `0.8069` (acc `81.75%`) | `0.9397` (acc `91.00%`) | `0.5946` (acc `60.33%`) | `0.8863` |
| `baseline_ensemble_logit_temp_0.65` (ONNX v3) | `0.9187` (acc `92.00%`) | `0.8053` (acc `82.54%`) | `0.9434` (acc `91.67%`) | `0.5841` (acc `59.33%`) | `0.8891` |
| `baseline_ensemble_logit_temp_0.65` + Neutral Gate (FP32 v3) | `0.9112` (acc `91.33%`) | `0.8172` (acc `85.71%`) | `0.9559` (acc `94.00%`) | `0.5428` (acc `57.33%`) | `0.8948` |
| **`int8_indobert_large_0.55_indobert_0.45` + Neutral Gate (Active v4 INT8)** | **`0.9125`** | **`0.8244`** | **`0.9613`** | **`0.5655`** | **`0.8994`** |

### Temuan Utama
- **Ensemble Aktif v4 INT8 + High-Precision Neutral Gate:** Menggabungkan `elidle/indobert-large-p2-sentiment` INT8 (bobot `0.55`, `T = 3.736`) dan `mdhugol/indonesia-bert-sentiment-classification` INT8 (bobot `0.45`, `T = 1.265`) dengan Neutral Gate (`neutral_min_prob = 0.68`, `polarity_min_prob = 0.28`). Menghasilkan **0.8994** Human Mean Macro-F1 (mengungguli baseline FP32 `0.8948` di seluruh 4 domain sekaligus), dengan ukuran disk 58% lebih kecil dan konsumsi RAM puncak `~1.09 GiB` (~55% lebih hemat).
- **Paritas PyTorch vs ONNX:** Model ONNX v3 memiliki **100% kesepakatan label** terhadap PyTorch (`max_prob_diff <= 6e-6`) untuk kedua model sentimen dan cosine similarity **`1.000000`** untuk embedding `paraphrase-multilingual-MiniLM-L12-v2`.
- **Alasan `finetuned_indobert` Ditolak:** Fine-tuning selektif pada split non-eval HoASA (`750 negative / 0 positive`) menimbulkan bias negatif berat pada ulasan hotel (`HoASA` positive F1 turun ke `0.1935`), sehingga automated A/B gate mempertahankan ensemble terkalibrasi.
- **Kebijakan Sealed IGAR:** `data/raw/igar/Rating_labeled.csv` bersifat sealed (`sealed_testing_and_demo_only`, tidak pernah dipakai untuk training maupun kalibrasi). Karena label IGAR berasal dari proxy rating bintang, F1 single-label secara alami lebih rendah dibanding dataset beranotasi manusia (`SmSA`, `HoASA`, `PRDECT-ID`).

Data mentah benchmark tersimpan di [`data/benchmarks/sentiment_benchmark.json`](../data/benchmarks/sentiment_benchmark.json).

---

## 2. Docker Performance & Resource Footprint

Diukur pada Apple Silicon (`colima-sage`, `aarch64`, 2 vCPU, 6 GiB VM) menggunakan `docker images`, `docker stats --no-stream`, dan [`scripts/e2e_docker_test.py`](../scripts/e2e_docker_test.py):

### Ukuran Image, Cold-Start, dan RAM

| Container | Image Size | Runtime Stack | Idle RAM | Post-Inference RAM | Cold-Start (`up -d --wait`) |
|---|---:|---|---:|---:|---:|
| `svara-app` (`svara-ai-app:local`) | **35.5 MB** | Alpine 3.21 + Go static binary + SQLite + embedded SPA | **~5 MiB** | **~15 MiB** | Termasuk di bawah |
| `svara-ml` (`svara-ai-ml:local`) | **800 MB** | Python 3.11-slim + FastAPI + ONNX Runtime CPU (tanpa PyTorch) | **~2.12 GiB** | **~2.50 GiB** | **110.7 s** (keduanya sehat) |

Model ONNX v4 INT8 lokal yang di-mount ke `./models` (di-gitignore, tidak ditanam di dalam image Docker):
- `models/embedding/model.onnx` (`112.7 MB`, MiniLM INT8)
- `models/sentiment/indobert_large/model.onnx` (`321.4 MB`, IndoBERT-Large INT8)
- `models/sentiment/indobert/model.onnx` (`119.5 MB`, IndoBERT-Base INT8)
- **Total di disk:** `~559 MB` (Peak RSS FastAPI pasca-inferensi `~1.09 GiB`)

---

## 3. Live 3-Domain End-to-End Verification

Setiap domain menjalankan alur 5 tahap penuh terhadap stack Docker aktif, termasuk Human-in-the-Loop Aspect Review, agregasi Executive Overview, dan pemeriksaan paritas `Dashboard == CSV == XLSX (2 sheets)`:

| Domain | Ingestion Mode | Valid Rows | Clauses (Units) | Discover Time | Analyze Time | Sentiment Split (`+ / 0 / -`) | Parity |
|---|---|---:|---:|---:|---:|---|---|
| **IGAR Aplikasi Publik** (`demo_igar_aplikasi.csv`) | Multipart CSV Upload | 120 | 187 | `7.63 s` | `32.07 s` | `38 / 55 / 94` | Pass |
| **HoASA Perhotelan** (`demo_hoasa_hotel.csv`) | Demo Preset | 120 | 283 | `6.61 s` | `42.67 s` | `90 / 17 / 176` | Pass |
| **Kuliner Restoran** (`demo_restoran.csv`) | Demo Preset | 60 | 70 | `1.01 s` | `4.07 s` | `38 / 5 / 27` | Pass |

Laporan JSON lengkap tersimpan di [`data/benchmarks/e2e_docker_report.json`](../data/benchmarks/e2e_docker_report.json).
