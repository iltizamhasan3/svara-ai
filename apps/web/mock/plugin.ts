// Plugin Vite yang memasang mock API di /api/v1 saat `bun run dev:mock` (VITE_MOCK=1).
// Hanya berjalan di dev server (apply: "serve"); tidak ada kode di sini yang masuk ke bundle build.
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename, resolve } from "node:path";
import type { Plugin } from "vite";
import type { ConfirmAspectPayload } from "../src/lib/types";
import { MockStore } from "./store";

type Req = IncomingMessage;
type Res = ServerResponse;

function sendJson(res: Res, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function sendError(res: Res, status: number, message: string) {
  sendJson(res, status, { error: message });
}

async function readBody(req: Req): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function readJson<T>(req: Req): Promise<T> {
  const raw = (await readBody(req)).toString("utf8");
  return (raw ? JSON.parse(raw) : {}) as T;
}

// Parser multipart/form-data minimal: cukup untuk field teks + satu file CSV.
function parseMultipart(body: Buffer, contentType: string) {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  const fields: Record<string, string> = {};
  let file: { filename: string; content: Buffer } | null = null;
  if (!boundary) return { fields, file };
  const delimiter = Buffer.from(`--${boundary[1] ?? boundary[2]}`);
  let start = body.indexOf(delimiter);
  while (start !== -1) {
    const next = body.indexOf(delimiter, start + delimiter.length);
    if (next === -1) break;
    const part = body.subarray(start + delimiter.length + 2, next - 2);
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd !== -1) {
      const head = part.subarray(0, headerEnd).toString("utf8");
      const content = part.subarray(headerEnd + 4);
      const name = /name="([^"]*)"/i.exec(head)?.[1] ?? "";
      const filename = /filename="([^"]*)"/i.exec(head)?.[1];
      if (filename !== undefined) file = { filename, content };
      else fields[name] = content.toString("utf8");
    }
    start = next;
  }
  return { fields, file };
}

export function mockApiPlugin(): Plugin {
  return {
    name: "svara-mock-api",
    apply: (_config, env) => env.command === "serve" && process.env.VITE_MOCK === "1",
    configureServer(server) {
      const store = new MockStore(resolve(server.config.root, "../../data"));
      server.config.logger.info("\n  [mock] Mock API aktif di /api/v1 (data contoh, bukan hasil model)\n");

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (!url.pathname.startsWith("/api/v1/")) return next();
        const path = url.pathname.slice("/api/v1".length);
        const method = req.method ?? "GET";
        const parts = path.split("/").filter(Boolean).map(decodeURIComponent);

        try {
          // ---- publik
          if (method === "GET" && path === "/health") {
            return sendJson(res, 200, {
              status: "ok",
              ml_ready: true,
              ml_detail: {
                status: "ok",
                models_loaded: true,
                embedding_model: "paraphrase-multilingual-MiniLM-L12-v2 (ONNX INT8)",
                sentiment_mode: "ensemble_int8_v4",
                sentiment_models: ["indobert_large", "indobert"],
              },
            });
          }
          if (method === "GET" && path === "/auth/me") return sendJson(res, 200, store.authMe());
          if (method === "POST" && path === "/auth/logout") {
            store.loggedIn = false;
            res.statusCode = 204;
            return res.end();
          }
          if (method === "GET" && parts[0] === "auth" && (parts[1] === "google" || parts[1] === "github")) {
            store.loggedIn = true;
            const nextPath = url.searchParams.get("next") ?? "/workspace";
            res.statusCode = 302;
            res.setHeader("Location", nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/workspace");
            return res.end();
          }
          if (method === "GET" && path === "/demo-presets") return sendJson(res, 200, { presets: store.presets() });
          if (method === "GET" && path === "/test-datasets") return sendJson(res, 200, { datasets: store.testDatasets() });
          if (method === "GET" && parts[0] === "test-datasets" && parts[1]) {
            const file = store.testDatasetPath(parts[1]);
            if (!file) return sendError(res, 404, "Dataset tidak ditemukan");
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", `attachment; filename="${basename(file)}"`);
            return res.end(readFileSync(file));
          }

          // ---- butuh login
          if (parts[0] === "sessions" || parts[0] === "executive") {
            if (!store.loggedIn) return sendError(res, 401, "Silakan login terlebih dahulu");
          }

          if (method === "GET" && path === "/executive") return sendJson(res, 200, store.executive());

          if (parts[0] === "sessions" && parts.length === 1) {
            if (method === "GET") {
              const sessions = store.list();
              return sendJson(res, 200, {
                sessions,
                total_sessions: sessions.length,
                total_feedback: sessions.reduce((acc, s) => acc + s.valid_rows, 0),
                active_count: sessions.filter((s) => ["discovering", "analyzing", "review_aspects"].includes(s.status)).length,
              });
            }
            if (method === "POST") {
              const contentType = req.headers["content-type"] ?? "";
              if (contentType.includes("application/json")) {
                const body = await readJson<{ preset?: string; name?: string }>(req);
                if (!body.preset) return sendError(res, 400, "Preset wajib diisi");
                return sendJson(res, 201, store.createFromPreset(body.preset, body.name ?? ""));
              }
              const { fields, file } = parseMultipart(await readBody(req), contentType);
              if (!file) return sendError(res, 400, "File wajib diunggah");
              if (!/\.csv$/i.test(file.filename)) {
                return sendError(res, 400, "Mode mock hanya bisa membaca file .csv (XLSX butuh backend asli)");
              }
              return sendJson(
                res,
                201,
                store.createFromUpload(file.filename, file.content.toString("utf8"), {
                  name: fields.name,
                  textColumn: fields.text_column,
                  dateColumn: fields.date_column,
                })
              );
            }
          }

          if (parts[0] === "sessions" && parts[1]) {
            const id = parts[1];
            const action = parts[2] ?? "";
            const stored = store.get(id);
            if (!stored) return sendError(res, 404, "Sesi tidak ditemukan");

            if (!action && method === "GET") return sendJson(res, 200, { session: stored.session, aspects: stored.aspects });
            if (!action && method === "PATCH") {
              const body = await readJson<{ name?: string; text_column?: string; date_column?: string }>(req);
              return sendJson(res, 200, store.updateMeta(id, body));
            }
            if (!action && method === "DELETE") {
              store.delete(id);
              res.statusCode = 204;
              return res.end();
            }
            if (action === "discover-aspects" && method === "POST") {
              store.startDiscover(id);
              return sendJson(res, 202, { status: "discovering", session_id: id });
            }
            if (action === "aspects" && method === "PUT") {
              const body = await readJson<{ aspects?: ConfirmAspectPayload[] }>(req);
              return sendJson(res, 200, { aspects: store.saveAspects(id, body.aspects ?? []) });
            }
            if (action === "analyze" && method === "POST") {
              store.startAnalyze(id);
              return sendJson(res, 202, { status: "analyzing", session_id: id });
            }
            if (action === "dashboard" && method === "GET") {
              const q = Object.fromEntries(url.searchParams.entries());
              return sendJson(res, 200, store.dashboard(id, q));
            }
            if (action === "export" && method === "GET") {
              if (url.searchParams.get("format") !== "csv") {
                return sendError(res, 501, "Ekspor XLSX tidak tersedia di mode mock; gunakan CSV");
              }
              res.statusCode = 200;
              res.setHeader("Content-Type", "text/csv; charset=utf-8");
              res.setHeader("Content-Disposition", `attachment; filename="svara_${id}.csv"`);
              return res.end(store.exportCsv(id));
            }
            if (action === "events" && method === "GET") {
              res.writeHead(200, {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache",
                Connection: "keep-alive",
              });
              const push = () => {
                const current = store.get(id);
                if (!current) return stop();
                const evt = store.event(current);
                res.write(`data: ${JSON.stringify(evt)}\n\n`);
                if (evt.status === "review_aspects" || evt.status === "completed" || evt.status === "failed") stop();
              };
              const timer = setInterval(push, 700);
              const stop = () => {
                clearInterval(timer);
                res.end();
              };
              req.on("close", () => clearInterval(timer));
              push();
              return;
            }
          }

          return sendError(res, 404, `Mock: endpoint ${method} ${path} tidak dikenal`);
        } catch (err) {
          return sendError(res, 500, err instanceof Error ? err.message : "Mock error");
        }
      });
    },
  };
}
