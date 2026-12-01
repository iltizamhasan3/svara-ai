FROM oven/bun:1-alpine AS web-builder

WORKDIR /web

COPY apps/web/package.json apps/web/bun.lock ./
RUN bun install --frozen-lockfile

COPY apps/web/ ./
RUN bun run build


FROM golang:1.24-alpine AS api-builder

WORKDIR /api

COPY services/api/go.mod services/api/go.sum ./
RUN go mod download

COPY services/api/ ./
RUN rm -rf internal/web/dist
COPY --from=web-builder /web/dist ./internal/web/dist

RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/svara-server ./cmd/server


FROM alpine:3.21

RUN apk add --no-cache ca-certificates tzdata \
    && mkdir -p /data/storage /data/demo /data/test_upload

COPY --from=api-builder /out/svara-server /usr/local/bin/svara-server

ENV PORT=8080 \
    DB_PATH=/data/storage/svara.db \
    ML_SERVICE_URL=http://svara-ml:8001 \
    DEMO_DIR=/data/demo \
    TEST_UPLOAD_DIR=/data/test_upload \
    MAX_UPLOAD_MB=25

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=6 \
    CMD wget -qO- http://127.0.0.1:8080/api/v1/health >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/svara-server"]
