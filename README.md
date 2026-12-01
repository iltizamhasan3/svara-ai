<div align="center">

# SVARA AI

**Sistem Visualisasi dan Analitik Respons Aspirasi berbasis Artificial Intelligence**

*Domain-agnostic Indonesian Aspect-Based Sentiment Analysis (ABSA) with a Human-in-the-Loop workflow, calibrated IndoBERT ONNX ensemble, and Docker-ready deployment.*

[![Go](https://img.shields.io/badge/Backend-Go-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev/)
[![Bun](https://img.shields.io/badge/Frontend-Bun%20%2B%20React%20%2B%20Vite-FBF0DF?style=flat-square&logo=bun&logoColor=black)](https://bun.sh/)
[![Python](https://img.shields.io/badge/ML%20Engine-Python%20%2B%20ONNX%20Runtime-3776AB?style=flat-square&logo=python&logoColor=white)](https://onnxruntime.ai/)
[![SQLite](https://img.shields.io/badge/Storage-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Docker](https://img.shields.io/badge/Deploy-Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)
[![Status](https://img.shields.io/badge/Status-Ready-1F7A4D?style=flat-square)](#roadmap)

[Overview](#overview) •
[Key Features](#key-features) •
[Architecture](#architecture) •
[Cross-Domain Evaluation](#cross-domain-sentiment-evaluation) •
[Docker Performance](#docker-performance-and-resource-footprint) •
[Quick Start & Demo](#quick-start-and-local-demo-guide) •
[Roadmap](#roadmap)

</div>

---

## Overview

**SVARA AI** turns raw Indonesian feedback spreadsheets (`.csv` or `.xlsx`) into structured, per-aspect sentiment analytics regardless of domain (mobile applications, hotels, restaurants, public parks, e-commerce, or public services).

Instead of locking every dataset into fixed predefined categories, SVARA AI runs a 5-stage **Human-in-the-Loop Aspect Discovery -> Calibrated IndoBERT Ensemble** pipeline:
1. Parses messy spreadsheets (UTF-8 BOM, Latin-1 fallback, auto-detected `,`/`;`/`\t`/`|` delimiters, auto-detected text and date columns) and segments compound Indonesian reviews into sentiment-bearing clauses.
2. Automatically discovers candidate aspects and c-TF-IDF keywords from the uploaded corpus using `paraphrase-multilingual-MiniLM-L12-v2` embeddings and Hybrid Semantic-Lexical Ward Clustering (`MiniLM ONNX + TF-IDF/SVD + spherical refinement`).
3. Pauses at a **Human-in-the-Loop Aspect Review** checkpoint so the analyst can approve, exclude, rename, edit keywords, merge similar topics, or add manual domain aspects.
4. Maps every clause to the confirmed aspects via semantic cosine similarity and predicts 3-class sentiment (`positive`, `neutral`, `negative` + calibrated probabilities) locally on CPU using a temperature-scaled **IndoBERT + IndoBERTweet ONNX Runtime ensemble**.
5. Presents interactive aspect breakdowns, top negative issues, searchable feedback exploration, a cross-session Executive Dashboard, and 100%-parity CSV/XLSX exports, all stored locally in SQLite with no external cloud APIs.

---

## Key Features

- **Domain-Agnostic Aspect Discovery:** Clause segmentation with Indonesian contrast handling (`tapi`, `namun`, `hanya saja`, `sayangnya`), multilingual sentence embeddings (`paraphrase-multilingual-MiniLM-L12-v2` ONNX), adaptive clustering, and Indonesian stopword-aware c-TF-IDF keywords.
- **Human-in-the-Loop Aspect Review:** Select or exclude discovered aspects, edit names and keywords, merge two or more similar aspects, or add custom aspects before sentiment scoring.
- **Calibrated IndoBERT + IndoBERTweet Ensemble (ONNX CPU):** Combines `mdhugol/indonesia-bert-sentiment-classification` (weight `0.65`, `T = 1.2699`) and `Aardiiiiy/indobertweet-base-Indonesian-sentiment-analysis` (weight `0.35`, `T = 2.6371`) with Indonesian slang and noise normalization (`150+` colloquial terms).
- **Resilient Spreadsheet Ingestion & Real-Time SSE:** Handles irregular CSV/XLSX files out of the box and streams stage-by-stage progress over Server-Sent Events (`/api/v1/sessions/{id}/events`).
- **Interactive Analytics & Export:** Aspect sentiment matrix, top negative issues, filterable Aspect Explorer with probability breakdown modal, cross-session Executive Dashboard, and UTF-8 BOM CSV + 2-sheet XLSX export (`Ringkasan` and `Hasil Analisis`).
- **Lightweight 2-Container Docker Stack:** `svara-app` (**35.5 MB**, Go + SQLite + embedded React/Vite SPA) and `svara-ml` (**800 MB**, Python 3.11-slim + ONNX Runtime CPU, zero PyTorch) with mounted ONNX models and SQLite volume.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser (localhost:8080)"]

    subgraph App["svara-app (Go + Embedded Web UI + SQLite)"]
        UI["React 19 + Vite + Tailwind\n(Built with Bun, served via go:embed)"]
        API["Go HTTP Server (Chi)\n• Resilient CSV/XLSX Parser\n• Async Jobs & SSE Broker\n• Dashboard & CSV/XLSX Export"]
        DB[("SQLite WAL\n(./data/storage)")]
    end

    subgraph ML["svara-ml (Python FastAPI + ONNX Runtime CPU)"]
        SEG["Noise Normalization &\nClause Segmentation"]
        ASP["MiniLM ONNX + Adaptive\nClustering & Assignment"]
        SENT["Calibrated IndoBERT +\nIndoBERTweet Ensemble"]
    end

    VOL[("Mounted Volume\n./models (ONNX v3)")]

    Browser <-->|"HTTP + SSE"| API
    Browser --> UI
    API <--> DB
    API <-->|"Internal JSON API"| ML
    ML --> SEG --> ASP
    ML --> SENT
    ASP -.-> VOL
    SENT -.-> VOL
```

### 5-Stage Workflow

```text
1. Upload CSV/XLSX (or 4 Demo Presets) -> Preview & Column Mapping
2. Automatic Aspect Discovery          -> Clause Segmentation + MiniLM ONNX + Clustering
3. Human-in-the-Loop Aspect Review     -> Select / Rename / Merge / Add Manual Aspects
4. Per-Aspect Sentiment Analysis       -> Semantic Assignment + IndoBERT Ensemble ONNX
5. Interactive Dashboard & Export      -> Aspect Matrix, Top Issues, Explorer, CSV/XLSX
```

---

## Cross-Domain Sentiment Evaluation

All sentiment candidates were benchmarked with `scripts/benchmark_and_export_onnx.py` across 4 Indonesian domains (`max_length = 128`, unified `normalize_for_model` preprocessing, temperature calibration fit strictly on disjoint `smsa_calib.csv` with 945 rows):

| Candidate Model | SmSA (3-class, Human) | HoASA Hotel (Pure Polarity) | PRDECT-ID E-Commerce | IGAR Apps (Sealed Rating Proxy) | Human Mean Macro-F1 |
|---|---:|---:|---:|---:|---:|
| `baseline_indobert` (`mdhugol`) | `0.9057` (acc `90.67%`) | `0.8053` (acc `82.54%`) | `0.9255` (acc `89.00%`) | `0.5879` (acc `59.33%`) | `0.8788` |
| `indobertweet` (`Aardiiiiy`) | `0.7422` (acc `74.33%`) | `0.6232` (acc `64.29%`) | `0.9270` (acc `87.00%`) | `0.5570` (acc `57.33%`) | `0.7641` |
| `finetuned_indobert` *(rejected by A/B gate)* | `0.8999` (acc `90.00%`) | `0.5402` (acc `80.16%`) | `0.9184` (acc `89.00%`) | `0.5109` (acc `53.67%`) | `0.7862` |
| `baseline_ensemble_prob` (`0.60 / 0.40`) | `0.9123` (acc `91.33%`) | `0.8069` (acc `81.75%`) | `0.9397` (acc `91.00%`) | `0.5946` (acc `60.33%`) | `0.8863` |
| `baseline_ensemble_logit_temp_0.65` (ONNX v3) | `0.9187` (acc `92.00%`) | `0.8053` (acc `82.54%`) | `0.9434` (acc `91.67%`) | `0.5841` (acc `59.33%`) | `0.8891` |
| **`baseline_ensemble_logit_temp_0.65` + Neutral Gate (Active)** | **`0.9112` (acc `91.33%`)** | **`0.8172` (acc `85.71%`)** | **`0.9559` (acc `94.00%`)** | **`0.5428` (acc `57.33%`)** | **`0.8948`** |

Key evaluation findings (base calibration metrics in [data/benchmarks/sentiment_benchmark.json](data/benchmarks/sentiment_benchmark.json)):
- **Active ONNX v3 Ensemble + High-Precision Neutral Gate (`baseline_ensemble_logit_temp_0.65`):** Achieves **0.8948** Human Mean Macro-F1 (`SmSA` Macro-F1 `0.9112` with `100%` neutral precision and `100%` negative recall, `HoASA` Macro-F1 `0.8172` / acc `85.71%`, and `PRDECT-ID` Macro-F1 `0.9559` / acc `94.00%`). Temperature scaling (`T_indobert = 1.2699`, `T_indobertweet = 2.6371`) corrects IndoBERTweet overconfidence before logit blending, and the Neutral Gate (`neutral_min_prob = 0.68`, `polarity_min_prob = 0.28`) prevents borderline complaints from collapsing into `neutral`.
- **PyTorch vs ONNX Parity:** Exported ONNX models match PyTorch outputs with **100% label agreement** (`max_prob_diff <= 6e-6`) for both sentiment members and cosine similarity **`1.000000`** for MiniLM embeddings.
- **Why `finetuned_indobert` was rejected:** Selective fine-tuning on HoASA's non-eval split (`750 negative / 0 positive`) introduced severe negative bias on hotel reviews (`HoASA` positive F1 dropped to `0.1935`), so the automated A/B selection gate kept the calibrated baseline ensemble.
- **Sealed IGAR Policy:** `data/raw/igar/Rating_labeled.csv` is strictly sealed (`sealed_testing_and_demo_only`, never used for training or calibration). Because IGAR labels are star-rating proxies (e.g., 3-star complaints or mixed reviews labeled neutral), single-label proxy F1 is naturally lower than human-annotated SmSA/HoASA/PRDECT-ID.

---

## Docker Performance and Resource Footprint

Measured on macOS Apple Silicon (`colima-sage`, `aarch64`, 2 vCPUs, 6 GiB VM) using `docker images`, `docker stats --no-stream`, and `scripts/e2e_docker_test.py`:

### Container Image Size, Cold-Start, and RAM

| Container | Image Size | Runtime Stack | Idle RAM | Post-Inference RAM | Cold-Start (`up -d --wait`) |
|---|---:|---|---:|---:|---:|
| `svara-app` (`svara-ai-app:local`) | **35.5 MB** | Alpine 3.21 + Go static binary + SQLite + embedded SPA | **4.77 MiB** | **15.35 MiB** | Included below |
| `svara-ml` (`svara-ai-ml:local`) | **800 MB** | Python 3.11-slim + FastAPI + ONNX Runtime CPU (0 PyTorch) | **2.12 GiB** | **2.57 GiB** | **110.7 s** (both healthy) |

Mounted local ONNX v3 models in `./models` (gitignored, not baked into the image): `embedding/model.onnx` (`448.5 MB`), `sentiment/indobert/model.onnx` (`475.0 MB`), and `sentiment/indobertweet/model.onnx` (`422.0 MB`), totaling **1.35 GB** on disk.

### End-to-End 3-Domain Verification (`data/benchmarks/e2e_docker_report.json`)

Each domain runs the full 5-stage pipeline against the live Docker stack, including Human-in-the-Loop aspect review (rename, merge, add manual aspect), Executive Dashboard aggregation, and automated parity checks confirming `Dashboard == CSV == XLSX (2 sheets)`:

| Domain | Ingestion Mode | Valid Rows | Clauses (Units) | Discover Time | Analyze Time | Sentiment Split (`+ / 0 / -`) | Dashboard = CSV = XLSX |
|---|---|---:|---:|---:|---:|---|---|
| **IGAR Aplikasi Publik** (`demo_igar_aplikasi.csv`) | Multipart CSV Upload | 120 | 187 | `2.58 s` | `25.10 s` | `29 / 81 / 77` | Pass |
| **HoASA Perhotelan** (`demo_hoasa_hotel.csv`) | Demo Preset | 120 | 283 | `5.56 s` | `42.70 s` | `85 / 35 / 163` | Pass |
| **Kuliner Restoran** (`demo_restoran.csv`) | Demo Preset | 60 | 70 | `1.03 s` | `4.08 s` | `37 / 7 / 26` | Pass |

*(Warm-run latencies from consecutive E2E runs; full test suite `make test` covers 30/30 Python pytest, Go `-race -count=1`, and 8/8 Bun frontend tests + TypeScript check.)*

---

## Quick Start and Local Demo Guide

### Prerequisites
- [Docker](https://www.docker.com/) & Docker Compose (`v2+`)
- *(First-time model export or local dev)* Python 3.12 (`services/ml/.venv`), Go 1.24+, Bun 1.1+

### 1. Export Local ONNX Models (First Time Only)
If `./models/manifest.json` is not yet present on disk, export the ONNX v3 models once:
```bash
python3.12 -m venv services/ml/.venv
services/ml/.venv/bin/pip install -e "services/ml[dev,export]"
make export-models
```

### 2. Start the 2-Container Local Stack
```bash
make up
```
Wait for both `svara-ml` and `svara-app` to become healthy, then open **`http://localhost:8080`** in your browser.

### 3. Walkthrough: 2-Minute Local Demo
1. **Home (`/`):** Confirm the top bar shows `ML Engine Siap · IndoBERT ONNX`. Click **Analisis Baru**.
2. **Upload or Pick a Demo Preset (`/analyses/new`):** Either drag-and-drop your own `.csv`/`.xlsx` file or click one of the 4 curated cross-domain presets (`IGAR Aplikasi Publik`, `HoASA Perhotelan`, `Kuliner Restoran`, `Taman Kota`), inspect the table preview and auto-detected columns, then click **Deteksi Aspek**.
3. **Live Progress (`/analyses/:id/processing`):** Watch real-time SSE progress through clause segmentation and aspect discovery.
4. **Human-in-the-Loop Aspect Review (`/analyses/:id/review-aspects`):** Rename an aspect, edit keywords, select 2 cards to merge with **Gabungkan**, or click **Tambah Aspek Manual**, then click **Konfirmasi & Jalankan IndoBERT**.
5. **Dashboard, Explorer, Executive, and Export (`/analyses/:id`, `/analyses/:id/aspects`, `/executive`):** Inspect the sentiment matrix and top negative issues, click any aspect to drill down into individual clauses and ensemble probability distributions, compare sessions on **Dashboard Executive**, and download **CSV** or **Ekspor XLSX**.

### Useful Make Commands
```bash
make up          # Build and start svara-ml + svara-app in background
make down        # Stop and remove containers
make logs        # Follow container logs
make test        # Run all unit tests (Python ML + Go -race + Bun Web)
make test-e2e    # Run 3-domain live E2E verification against localhost:8080
make stats       # Print Docker image sizes and live container RAM/CPU
```

---

## Project Structure

```text
svara-ai/
├── apps/
│   └── web/                  # Bun + React 19 + Vite + Tailwind frontend (code-split)
├── services/
│   ├── api/                  # Go API server, CSV/XLSX parser, SQLite, SSE, Dockerfile
│   └── ml/                   # Python FastAPI + ONNX Runtime ML engine, Dockerfile
├── scripts/                  # Dataset prep, ONNX benchmark/export, live Docker E2E test
├── models/                   # Local ONNX v3 models (gitignored, mounted to Docker)
├── data/
│   ├── benchmarks/           # Sentiment benchmark & Docker E2E JSON reports
│   ├── demo/                 # 4 curated multi-domain CSV demo presets
│   ├── samples/igar/         # Tracked IGAR sample dataset
│   ├── raw/igar/             # Full local IGAR sealed dataset (gitignored)
│   └── storage/              # Persistent local SQLite database (gitignored)
├── docs/
│   ├── ARCHITECTURE.md       # Technical architecture, SQLite schema, API contracts
│   └── DESIGN.md             # UI/UX design tokens & screen specs (from Figma)
├── PROGRESS.md               # Development progress log & milestone tracker
├── Makefile                  # Local dev, test, Docker, and E2E commands
└── docker-compose.yml        # 2-container local deployment (svara-ml + svara-app)
```

---

## Design System and Documentation

- **[docs/DESIGN.md](docs/DESIGN.md):** UI/UX design tokens, component hierarchy, and screen specifications derived from the project's Figma Hi-Fi Prototype (`#2F5BEA` primary accent, `#F7F8FA` canvas, `#1F7A4D` / `#636D7C` / `#B3361F` WCAG AA-verified semantic sentiment palette).
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md):** System architecture, 5-stage Human-in-the-Loop pipeline, SQLite schema, and API contracts.
- **[PROGRESS.md](PROGRESS.md):** Full milestone log and GitHub Issue tracker (`#1` to `#7`).

---

## Roadmap

- [x] Architecture design (`docs/ARCHITECTURE.md`) and Figma specification (`docs/DESIGN.md`)
- [x] Clean repository structure and core Indonesian text preprocessing/segmentation
- [x] Multi-domain dataset setup and calibrated IndoBERT + IndoBERTweet ONNX benchmark/export
- [x] Python ONNX ML Engine (Aspect Discovery + Semantic Assignment + Calibrated Ensemble)
- [x] Go API Server + SQLite + SSE + resilient CSV/XLSX parser and exporter
- [x] Bun + React interactive web UI (including Human-in-the-Loop Aspect Review & WCAG AA polish)
- [x] 2-container Docker Compose packaging, Makefile, and 3-domain end-to-end verification
- [ ] *(Future / Frozen)* Optional LLM-powered executive insight summaries

---

## License

This project is developed for academic research and evaluation purposes.
