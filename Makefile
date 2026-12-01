.PHONY: up down logs build test test-ml test-api test-web test-e2e stats export-models

PYTHON ?= services/ml/.venv/bin/python
PYTEST ?= services/ml/.venv/bin/pytest

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f

build:
	docker compose build

test: test-ml test-api test-web

test-ml:
	cd services/ml && .venv/bin/pytest -q

test-api:
	cd services/api && go test ./... -race -count=1

test-web:
	cd apps/web && bun run typecheck && bun test

test-e2e:
	$(PYTHON) scripts/e2e_docker_test.py --report data/benchmarks/e2e_docker_report.json

stats:
	docker images --filter "reference=svara-ai-*:local" --format "table {{.Repository}}:{{.Tag}}\t{{.Size}}"
	docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}" svara-app svara-ml

export-models:
	$(PYTHON) scripts/benchmark_and_export_onnx.py
