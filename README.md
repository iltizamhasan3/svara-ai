<div align="center">

<img src="docs/assets/logo.svg" alt="SVARA AI Logo" width="64" height="64" />

# SVARA AI

**Sistem Visualisasi dan Analitik Respons Aspirasi berbasis Artificial Intelligence**

*Cross-Domain Indonesian Aspect-Based Sentiment Analysis via Unsupervised Aspect Discovery and Calibrated Transformer Ensembles*

[![Live App](https://img.shields.io/badge/Live-svara--ai.web.id-2F5BEA?style=flat-square)](https://svara-ai.web.id)
[![License: MIT](https://img.shields.io/badge/License-MIT-1F7A4D?style=flat-square)](LICENSE)
[![Go](https://img.shields.io/badge/Backend-Go-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev/)
[![Bun](https://img.shields.io/badge/Frontend-Bun%20%2B%20React%20%2B%20Vite-FBF0DF?style=flat-square&logo=bun&logoColor=black)](https://bun.sh/)
[![Python](https://img.shields.io/badge/ML%20Engine-Python%20%2B%20ONNX%20Runtime-3776AB?style=flat-square&logo=python&logoColor=white)](https://onnxruntime.ai/)
[![SQLite](https://img.shields.io/badge/Storage-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Docker](https://img.shields.io/badge/Deploy-Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)

[Overview](#overview) •
[Key Highlights](#key-highlights) •
[Quick Start](#quick-start-local-setup) •
[Project Structure](#project-structure) •
[Appendix & Docs](#appendix--documentation) •
[Team](#team-group-13) •
[License](#license)

</div>

---

## Overview

**SVARA AI** transforms raw Indonesian feedback spreadsheets (`.csv` or `.xlsx`) into structured, per-aspect sentiment analytics across any domain (mobile apps, hospitality, restaurants, public facilities, e-commerce, or public services) without hardcoded topic lists.

```text
1. Upload CSV/XLSX (or Demo Presets)  -> Resilient parsing, delimiter & column auto-detection
2. Automatic Aspect Discovery         -> Clause segmentation + MiniLM ONNX + Hybrid Ward Clustering
3. Human-in-the-Loop Aspect Review    -> Approve, exclude, rename, edit keywords, merge, or add aspects
4. Per-Aspect Sentiment Analysis      -> Semantic assignment + Calibrated IndoBERT-Large + IndoBERT INT8 ONNX
5. Interactive Dashboard & Export     -> Aspect matrix, Top Issues, Explorer, Executive tab, CSV/XLSX
```

---

## Key Highlights

- **0.8994 Human Mean Macro-F1** across human-annotated Indonesian benchmarks (`PRDECT-ID 96.13%`, `SmSA 91.25%`, `HoASA 82.44%`, `IGAR 56.55%`) using a temperature-calibrated INT8 ONNX ensemble (`0.55 IndoBERT-Large + 0.45 IndoBERT-Base`) with High-Precision Neutral Gate. *(See [Appendix A: Benchmarks](docs/BENCHMARKS.md))*
- **Domain-Agnostic Aspect Discovery:** Splits compound Indonesian sentences on contrast markers (`tapi`, `namun`, `sayangnya`), clusters clauses with `MiniLM-L12-v2` ONNX + TF-IDF/SVD, and extracts clean c-TF-IDF keywords.
- **Human-in-the-Loop Checkpoint:** Analysts review, rename, merge, or add custom domain aspects before sentiment scoring runs.
- **Lightweight 2-Container Docker Stack:** `svara-app` (`35.5 MB`, Go + SQLite + embedded React SPA) and `svara-ml` (`800 MB`, Python 3.11 + ONNX Runtime CPU, zero PyTorch at runtime).
- **Production-Ready Deployment & Auth:** Live at **[svara-ai.web.id](https://svara-ai.web.id)** on a 2 vCPU / 2 GiB RAM VPS (`docker-compose.vps.yml` + Caddy automatic HTTPS), featuring native Go OAuth2 (Google & GitHub), per-`user_id` session isolation, rate limiting, CSP/HSTS headers, and ML job queueing. *(See [Appendix D: Deployment](docs/DEPLOYMENT.md))*

---

## Quick Start (Local Setup)

### Prerequisites
- [Docker](https://www.docker.com/) & Docker Compose (`v2+`)
- Python 3.11+ *(only required once on first setup to export the ONNX v4 INT8 models)*

### 1. Clone the Repository
```bash
git clone https://github.com/iltizamhasan3/svara-ai.git
cd svara-ai
```

### 2. Export ONNX v4 INT8 Models (First Time Only)
Model binaries (`~559 MB`, INT8 quantized) are excluded from Git and mounted into Docker from `./models`. Run once to download, export, and quantize them locally:
```bash
python3 -m venv services/ml/.venv
services/ml/.venv/bin/pip install -e "services/ml[dev,export]"
make export-models
```

### 3. Build & Run with Docker Compose
```bash
make up
```
Wait until both `svara-ml` and `svara-app` report healthy, then open **`http://localhost:8080`** in your browser.

### 4. Quick Demo Walkthrough
1. Open **`http://localhost:8080`** and click **+ New Analysis**.
2. Upload your own `.csv`/`.xlsx` file, pick one of the **Quick Demo (4)** presets, or download one of the **Unseen CSV (6)** test datasets from the right sidebar.
3. Click **Discover Aspects**, review/rename/merge discovered topics on **Aspect Review**, and click **Confirm & Run Analysis**.
4. Explore results on the **Dashboard**, inspect individual clauses in **Aspect Explorer**, compare sessions under **Workspace -> Executive Overview**, or export **CSV / XLSX**.

### Common Commands
```bash
make up          # Build and start svara-ml + svara-app
make down        # Stop and remove containers
make logs        # Stream container logs
make test        # Run all unit tests (Python ML + Go -race + Bun Web)
make test-e2e    # Run live 3-domain E2E verification against localhost:8080
make stats       # Show Docker image sizes and live container RAM/CPU
```

---

## Project Structure

```text
svara-ai/
├── apps/web/               # Bun + React 19 + Vite + Tailwind frontend (embedded into Go binary)
├── services/
│   ├── api/                # Go HTTP API (Chi), SQLite, CSV/XLSX parser, SSE, Native OAuth2
│   └── ml/                 # Python FastAPI + ONNX Runtime CPU ML engine
├── scripts/                # Model export/benchmarking, unseen dataset generator, Docker E2E test
├── data/
│   ├── benchmarks/         # Sentiment benchmark & Docker E2E JSON reports
│   ├── demo/               # 4 curated multi-domain CSV demo presets
│   └── test_upload/        # 6 unseen cross-domain CSV test datasets
├── models/                 # Local ONNX v3 models (gitignored, mounted to Docker)
├── docs/                   # Technical appendices (Benchmarks, Architecture, Design, Deployment)
├── docker-compose.yml      # 2-container local & VPS stack
├── Makefile                # Build, test, and E2E automation
└── LICENSE                 # MIT License
```

---

## Appendix & Documentation

For detailed technical reports, evaluation tables, architecture diagrams, and deployment instructions, refer to the appendices below:

| Document | Contents |
|---|---|
| **[Appendix A: Benchmarks & Docker Performance](docs/BENCHMARKS.md)** | Cross-domain sentiment evaluation (`SmSA`, `HoASA`, `PRDECT-ID`, `IGAR`), Neutral Gate calibration, PyTorch-ONNX parity, container RAM/size metrics, and 3-domain E2E verification. |
| **[Appendix B: System Architecture & API Contracts](docs/ARCHITECTURE.md)** | Full system diagram, 5-stage pipeline specification, SQLite schema, and REST/SSE API contracts. |
| **[Appendix C: Design System & UI Specifications](docs/DESIGN.md)** | Editorial color palette, typography, WCAG AA contrast rules, and screen-by-screen UI specs. |
| **[Appendix D: Production Deployment & OAuth2 Guide](docs/DEPLOYMENT.md)** | VPS minimum specs, `.env` configuration, Google/GitHub OAuth2 callback setup, CORS, and multi-user isolation. |
| **[Development Progress Log](PROGRESS.md)** | Chronological milestone tracker and engineering log across all stages (`#1`–`#7`). |

---

## Team (Group 13)

| Name | Student ID (NIM) |
|---|---|
| **Iltizam Muhammad Hasan** | `187241074` |
| **Adela Ulin Nadhroh** | `187241021` |
| **Gede Moreno Maximilliano** | `187241024` |
| **Parikesit Putra Pratomo** | `187241053` |

---

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Group 13 (SVARA AI).
