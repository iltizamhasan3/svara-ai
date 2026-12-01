<div align="center">

# SVARA AI

**Sistem Visualisasi dan Analitik Respons Aspirasi berbasis Artificial Intelligence**

*Domain-agnostic Indonesian Aspect-Based Sentiment Analysis (ABSA) with a Human-in-the-Loop workflow — fast, private, and local-first.*

[![Go](https://img.shields.io/badge/Backend-Go-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev/)
[![Bun](https://img.shields.io/badge/Frontend-Bun%20%2B%20React%20%2B%20Vite-FBF0DF?style=flat-square&logo=bun&logoColor=black)](https://bun.sh/)
[![Python](https://img.shields.io/badge/ML%20Engine-Python%20%2B%20ONNX%20Runtime-3776AB?style=flat-square&logo=python&logoColor=white)](https://onnxruntime.ai/)
[![SQLite](https://img.shields.io/badge/Storage-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Docker](https://img.shields.io/badge/Deploy-Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)
[![Status](https://img.shields.io/badge/Status-In%20Development-2F5BEA?style=flat-square)](#roadmap)

[Overview](#overview) •
[Key Features](#key-features) •
[Architecture](#architecture) •
[Quick Start](#quick-start) •
[Datasets](#multi-domain-evaluation-datasets) •
[Design System](#design-system) •
[Roadmap](#roadmap)

</div>

---

## Overview

**SVARA AI** helps analysts, evaluators, and researchers turn raw Indonesian feedback spreadsheets (`.csv` / `.xlsx`) into structured, actionable insights—regardless of the domain (mobile apps, restaurants, hotels, public parks, e-commerce, or public services).

Instead of forcing every dataset into rigid predefined categories, SVARA AI uses a **Human-in-the-Loop Aspect Discovery → IndoBERT Sentiment** pipeline:
1. Automatically discovers candidate aspects/topics from your uploaded feedback.
2. Lets you **review, rename, merge, remove, or add aspects** before running sentiment analysis.
3. Maps each feedback clause to your confirmed aspects and scores sentiment (`positive`, `neutral`, `negative` + confidence) locally using **IndoBERT (ONNX Runtime)**—no cloud APIs, no external data sharing, and lightweight enough to run via Docker on a standard laptop.

---

## Key Features

- **Domain-Agnostic Aspect Discovery** — Combines Indonesian clause segmentation, multilingual sentence embeddings (`paraphrase-multilingual-MiniLM-L12-v2`), adaptive clustering (UMAP + HDBSCAN / KMeans), and c-TF-IDF keyword extraction.
- **Human-in-the-Loop Aspect Review** — Interactive review studio to approve, rename, merge, delete, or manually add domain aspects before final classification.
- **Local IndoBERT Sentiment Analysis** — Runs 3-class Indonesian sentiment classification (`positive`, `neutral`, `negative`) with confidence scores per clause and per aspect on CPU via ONNX Runtime.
- **Real-Time Processing Feedback** — Live stage-by-stage progress updates powered by Server-Sent Events (SSE).
- **Interactive Analytics & Executive Dashboard** — Aspect sentiment breakdown charts, top negative issues, searchable/filterable feedback explorer, cross-session executive overview, and CSV/XLSX export.
- **Local-First & Lightweight Docker** — Only **2 containers** (`svara-app` ~30 MB + `svara-ml` ~500–700 MB) with embedded SQLite and mounted ONNX model volumes.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser (localhost:8080)"]

    subgraph App["svara-app (Go + Embedded Web UI + SQLite)"]
        UI["React + Vite + Tailwind\n(Built with Bun, served via go:embed)"]
        API["Go HTTP Server\n• CSV/XLSX Parser\n• Job Orchestrator & SSE\n• Aggregation & Export"]
        DB[("SQLite\n(Local Volume)")]
    end

    subgraph ML["svara-ml (Python FastAPI + ONNX Runtime CPU)"]
        SEG["Preprocessing &\nClause Segmentation"]
        ASP["Aspect Discovery &\nSemantic Assignment"]
        SENT["IndoBERT Sentiment\n(ONNX 3-Class)"]
    end

    VOL[("Mounted Volume\n./models (ONNX)")]

    Browser <-->|"HTTP + SSE"| API
    Browser --> UI
    API <--> DB
    API <-->|"Internal JSON API"| ML
    ML --> SEG --> ASP
    ML --> SENT
    ASP -.-> VOL
    SENT -.-> VOL
```

### Workflow

```text
1. Upload CSV/XLSX (or Demo Preset) → Preview & Column Mapping
2. Automatic Aspect Discovery       → Clause Segmentation + Embeddings + Clustering
3. Human-in-the-Loop Aspect Review  → Select / Rename / Merge / Add Aspects
4. Per-Aspect Sentiment Analysis    → Semantic Assignment + IndoBERT ONNX Inference
5. Interactive Dashboard & Export   → Sentiment Matrix, Top Issues, Explorer, CSV/XLSX
```

---

## Tech Stack

| Layer | Technology | Why |
|---|---|---|
| **Backend API** | Go, SQLite (`modernc.org/sqlite`), SSE | Tiny memory footprint, single static binary (~30 MB Docker image), zero external DB container |
| **Frontend** | Bun, React, TypeScript, Vite, Tailwind CSS, Recharts | Fast builds, modern responsive UI, embedded directly into the Go server |
| **ML Inference** | Python, FastAPI, ONNX Runtime (CPU) | Runs IndoBERT & Multilingual MiniLM on CPU without heavy PyTorch Docker images |
| **NLP Pipeline** | Multilingual MiniLM, UMAP/HDBSCAN, c-TF-IDF, IndoBERT | Domain-agnostic aspect discovery + high-accuracy Indonesian sentiment |
| **Containerization** | Docker & Docker Compose | Reproducible 2-container local setup with volume-mounted models |

---

## Project Structure

```text
svara-ai/
├── apps/
│   └── web/                  # Bun + React + Vite + Tailwind frontend
├── services/
│   ├── api/                  # Go API server, CSV/XLSX parser, SQLite, SSE
│   └── ml/                   # Python FastAPI + ONNX Runtime ML engine
├── scripts/                  # Dataset preparation & ONNX model export scripts
├── models/                   # Local ONNX checkpoints (gitignored, mounted to Docker)
├── data/
│   ├── demo/                 # Curated multi-domain CSV presets for quick demos
│   ├── samples/igar/         # Tracked IGAR sample dataset
│   ├── raw/igar/             # Full local IGAR test dataset (gitignored)
│   └── storage/              # Persistent local SQLite database (gitignored)
├── docs/
│   ├── ARCHITECTURE.md       # Technical architecture, SQLite schema, API contracts
│   └── DESIGN.md             # UI/UX design tokens & screen specs (from Figma)
├── PROGRESS.md               # Live development log & milestone tracker
└── docker-compose.yml        # 2-container local deployment
```

---

## Quick Start

### Prerequisites
- [Docker](https://www.docker.com/) & Docker Compose
- *(Optional for local development)* [Go 1.22+](https://go.dev/), [Bun 1.1+](https://bun.sh/), [Python 3.11+](https://www.python.org/)

### Run with Docker *(coming in implementation phase)*
```bash
# 1. Export / download ONNX models into ./models
python3 scripts/benchmark_and_export_onnx.py

# 2. Start the 2-container local stack
docker compose up --build
```
Once running, open **`http://localhost:8080`** in your browser.

---

## Multi-Domain Evaluation Datasets

To verify domain generalization beyond app reviews, SVARA AI is evaluated across multiple Indonesian feedback domains:

| Dataset | Domain | Role |
|---|---|---|
| **IGAR** | Mobile Applications (Google Play) | Sealed testing benchmark |
| **HoASA** *(IndoNLU)* | Hotels & Hospitality (10 aspects) | Cross-domain ABSA evaluation |
| **PRDECT-ID** | E-Commerce / Product Reviews | Cross-domain sentiment evaluation |
| **Curated Demo Presets** | Restaurants, Public Parks & Entertainment | Live interactive demo |

---

## Design System & Documentation

- **[docs/DESIGN.md](docs/DESIGN.md)** — UI/UX design tokens, component hierarchy, and screen specifications derived from the project's Figma Hi-Fi Prototype (`#2F5BEA` primary accent, `#F7F8FA` canvas, `#1F7A4D` / `#5B6573` / `#B3361F` semantic sentiment palette).
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System architecture, 5-stage Human-in-the-Loop pipeline, SQLite schema, and API contracts.
- **[PROGRESS.md](PROGRESS.md)** — Live development progress log and GitHub Issue tracker for team handoff.

---

## Roadmap

- [x] Architecture design (`docs/ARCHITECTURE.md`) & Figma specification (`docs/DESIGN.md`)
- [x] Clean repository structure & core Indonesian text preprocessing/segmentation
- [ ] Multi-domain dataset setup & IndoBERT ONNX benchmark/export
- [ ] Python ONNX ML Engine (Aspect Discovery + Semantic Assignment + IndoBERT)
- [ ] Go API Server + SQLite + SSE + CSV/XLSX parser/exporter
- [ ] Bun + React interactive web UI (including Human-in-the-Loop Aspect Review)
- [ ] 2-container Docker Compose packaging & end-to-end verification
- [ ] *(Future / Frozen)* Optional LLM-powered executive insight summaries

---

## License

This project is developed for academic research and evaluation purposes.
