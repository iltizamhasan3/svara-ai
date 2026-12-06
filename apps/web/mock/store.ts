// Mock API khusus development (VITE_MOCK=1). Tidak pernah ikut ke hasil build.
// Data dibaca dari CSV di folder data/ milik repo; angka sentimen di sini berasal
// dari heuristik kata kunci sederhana, BUKAN hasil model IndoBERT sungguhan.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type {
  Aspect,
  AspectBreakdown,
  AuthMeResponse,
  AuthUser,
  ConfirmAspectPayload,
  DashboardResponse,
  DemoPreset,
  ExecutiveSummary,
  ProgressEvent,
  SentimentLabel,
  Session,
  SessionStatus,
  TestDatasetInfo,
  TrendPoint,
  UnitPrediction,
} from "../src/lib/types";

// ---------------------------------------------------------------------------
// CSV

export function detectDelimiter(headerLine: string): string {
  const counts = [",", ";", "\t", "|"].map((d) => [d, headerLine.split(d).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ",";
}

export function parseCsv(raw: string): { headers: string[]; rows: Record<string, string>[]; delimiter: string } {
  const text = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const delimiter = detectDelimiter(text.split("\n", 1)[0] ?? "");
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      record.push(field);
      field = "";
    } else if (ch === "\n") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field || record.length) {
    record.push(field);
    records.push(record);
  }
  const [headerRow = [], ...body] = records.filter((r) => r.some((c) => c.trim() !== ""));
  const headers = headerRow.map((h) => h.trim());
  const rows = body.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headers, rows, delimiter };
}

function pickTextColumn(headers: string[], rows: Record<string, string>[]): string {
  const named = headers.find((h) => /feedback|ulasan|review|komentar|keluhan|teks|text|content/i.test(h));
  if (named) return named;
  let best = headers[0] ?? "";
  let bestLen = -1;
  for (const h of headers) {
    const avg = rows.reduce((acc, r) => acc + (r[h]?.length ?? 0), 0) / Math.max(rows.length, 1);
    if (avg > bestLen) {
      bestLen = avg;
      best = h;
    }
  }
  return best;
}

function pickDateColumn(headers: string[]): string {
  return headers.find((h) => /tanggal|date|waktu|created/i.test(h)) ?? "";
}

// ---------------------------------------------------------------------------
// Katalog preset dan dataset uji (label disalin dari services/api/internal/service/analysis.go)

const PRESET_META: Record<string, { label: string; domain: string; description: string }> = {
  "demo_igar_aplikasi.csv": { label: "Ulasan Aplikasi (IGAR)", domain: "Aplikasi Mobile", description: "120 ulasan aplikasi Indonesia (sealed benchmark sample)" },
  "demo_hoasa_hotel.csv": { label: "Ulasan Hotel (HoASA)", domain: "Hotel & Pariwisata", description: "120 ulasan hotel berbahasa Indonesia (10 aspek layanan)" },
  "demo_restoran.csv": { label: "Feedback Restoran", domain: "Kuliner & Restoran", description: "60 ulasan restoran lengkap dengan kalimat kontras multi-aspek" },
  "demo_taman_kota.csv": { label: "Keluhan Taman Kota", domain: "Taman & Hiburan", description: "60 ulasan fasilitas umum, kebersihan, parkir, dan wahana" },
};

const TEST_META: Record<string, { label: string; domain: string; description: string }> = {
  "01_puskesmas_kesehatan_35rows.csv": { label: "Layanan Puskesmas", domain: "Kesehatan Publik", description: "Poli umum, apotek, ruang tunggu, dan akses parkir" },
  "02_transportasi_umum_50rows.csv": { label: "KRL & Bus Kota", domain: "Transportasi Umum", description: "Ketepatan waktu, AC kabin, e-ticketing, dan petugas" },
  "03_kampus_akademik_65rows.csv": { label: "SIAKAD & Fasilitas Kampus", domain: "Pendidikan Tinggi", description: "Portal KRS, Wi-Fi lab, pengajaran dosen, dan kantin" },
  "04_bank_digital_fintech_80rows.csv": { label: "Aplikasi Bank Digital", domain: "Fintech & Perbankan", description: "Transfer QRIS, login OTP, biaya admin, dan live chat CS" },
  "05_wisata_alam_45rows.csv": { label: "Destinasi Wisata Alam", domain: "Pariwisata Alam", description: "Pemandangan, tiket warung, toilet mushola, dan akses jalan" },
  "06_logistik_ekspedisi_95rows.csv": { label: "Ekspedisi & Kurir Paket", domain: "Logistik & Kurir", description: "Kecepatan kirim, kondisi paket, kurir, resi (delimiter titik koma)" },
};

// ---------------------------------------------------------------------------
// Segmentasi klausa + heuristik sentimen

const CONTRAST = /\s*,?\s*\b(?:tapi|tetapi|namun|sayangnya|cuma|cuman|hanya saja|sedangkan|padahal|walaupun|meskipun|sementara)\b\s*/i;

export function segmentClauses(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .flatMap((sentence) => sentence.split(CONTRAST))
    .map((c) => c.replace(/^[,;\s]+|[.,;!?\s]+$/g, "").trim())
    .filter((c) => c.split(/\s+/).length >= 3);
}

const POSITIVE = ["enak", "lezat", "ramah", "cepat", "bersih", "nyaman", "murah", "mantap", "bagus", "puas", "suka", "rekomendasi", "recommended", "worth", "sejuk", "rindang", "indah", "luas", "aman", "terjangkau", "sigap", "sabar", "membantu", "jelas", "mudah", "lancar", "wangi", "segar", "meresap", "gurih", "rapi", "terbaik", "keren", "oke", "baik", "senang", "cantik", "asri", "tenang", "praktis", "responsif", "sopan", "tepat", "gratis", "ngebut", "kilat", "mulus", "jernih", "memuaskan", "lengkap", "pas", "renyah", "variatif", "menarik", "hangat", "cocok", "creamy", "cekatan", "lembut", "autentik", "hemat", "kental", "menyapa", "favorit", "juara", "nikmat", "empuk"];
const NEGATIVE = ["lambat", "lama", "mahal", "kotor", "kecewa", "buruk", "jelek", "hambar", "asin", "bau", "berisik", "panas", "sempit", "rusak", "susah", "sulit", "error", "gagal", "telat", "antri", "antre", "judes", "kasar", "mengecewakan", "parah", "ribet", "macet", "bocor", "pengap", "kumuh", "licin", "gelap", "kusam", "lemot", "crash", "hilang", "sampah", "bising", "nyangkut", "penyok", "basi", "keras", "cuek", "salah", "berminyak", "habis", "redup", "basah", "penuh", "lupa", "menunggu", "kemahalan", "jorok", "becek", "tercium", "gerah", "kecoa", "lalat", "keluhan", "zonk", "mati", "ngelag", "force", "tertunda"];
const NEGATORS = new Set(["tidak", "tdk", "gak", "ga", "nggak", "enggak", "kurang", "belum", "bukan"]);
const STOPWORDS_SENT = new Set(["terlalu", "begitu", "lagi", "sih", "juga"]);

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function round(n: number, digits = 4): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function scoreSentiment(text: string): Omit<UnitPrediction, "id" | "session_id" | "unit_id" | "source_row_number" | "unit_index" | "text" | "feedback_date" | "aspect_id" | "aspect_name" | "aspect_similarity"> {
  const tokens = tokenize(text);
  let score = 0;
  tokens.forEach((tok, i) => {
    const prev = i > 0 ? tokens[i - 1] : "";
    const negated = NEGATORS.has(prev);
    if (POSITIVE.some((w) => tok.startsWith(w))) score += negated ? -1 : 1;
    else if (NEGATIVE.some((w) => tok.startsWith(w))) score += negated ? 1 : -1;
    // "kurang tertata", "belum juga keluar": kata pelemah sebelum kata netral tetap bernada negatif
    else if ((prev === "kurang" || prev === "belum") && !STOPWORDS_SENT.has(tok)) score -= 1;
  });
  const sentiment: SentimentLabel = score > 0 ? "positive" : score < 0 ? "negative" : "neutral";
  const r = hash(text);
  const confidence = round(sentiment === "neutral" ? 0.55 + r * 0.25 : 0.72 + r * 0.26);
  const rest = 1 - confidence;
  const split = 0.25 + hash(`${text}#`) * 0.5;
  const other = [round(rest * split), round(rest - round(rest * split))];
  const probs =
    sentiment === "positive"
      ? { prob_positive: confidence, prob_neutral: other[0], prob_negative: other[1] }
      : sentiment === "negative"
        ? { prob_positive: other[1], prob_neutral: other[0], prob_negative: confidence }
        : { prob_positive: other[0], prob_neutral: confidence, prob_negative: other[1] };
  return { sentiment, confidence, ...probs };
}

// ---------------------------------------------------------------------------
// Penemuan aspek: leksikon kurasi untuk restoran, frekuensi kata untuk domain lain

const RESTAURANT_ASPECTS: { name: string; keywords: string[] }[] = [
  { name: "Makanan & Rasa", keywords: ["rasa", "makanan", "bumbu", "menu", "sambal", "kuah", "minum", "kopi", "goreng", "lauk"] },
  { name: "Pelayanan & Waktu Tunggu", keywords: ["pelayan", "layan", "staf", "kasir", "tunggu", "pesanan", "chef", "antri", "keluar", "menit"] },
  { name: "Harga & Porsi", keywords: ["harga", "mahal", "murah", "porsi", "bayar", "promo", "paket", "hemat"] },
  { name: "Kebersihan & Suasana", keywords: ["bersih", "kotor", "toilet", "suasana", "meja", "ac", "lantai", "ruang", "musik", "pengap"] },
  { name: "Parkir & Lokasi", keywords: ["parkir", "lokasi", "jalan", "akses", "motor", "mobil", "lampu"] },
];

const HOTEL_ASPECTS: { name: string; keywords: string[] }[] = [
  { name: "Kamar & Kebersihan", keywords: ["kamar", "bersih", "kotor", "kasur", "bantal", "sprei", "handuk", "bau"] },
  { name: "Kamar Mandi & Air", keywords: ["mandi", "air", "shower", "toilet", "wastafel", "kloset"] },
  { name: "AC & Fasilitas", keywords: ["ac", "wifi", "tv", "lift", "kolam", "fasilitas", "listrik"] },
  { name: "Pelayanan & Resepsionis", keywords: ["pelayan", "layan", "resepsionis", "staf", "petugas", "check", "ramah"] },
  { name: "Lokasi & Akses", keywords: ["lokasi", "strategis", "jalan", "dekat", "akses", "parkir"] },
  { name: "Harga & Sarapan", keywords: ["harga", "mahal", "murah", "sarapan", "breakfast", "makan"] },
];

const PARK_ASPECTS: { name: string; keywords: string[] }[] = [
  { name: "Kebersihan & Sampah", keywords: ["bersih", "kotor", "sampah", "toilet", "bau", "tong"] },
  { name: "Fasilitas & Wahana", keywords: ["wahana", "bermain", "ayunan", "bangku", "lintasan", "jogging", "fasilitas"] },
  { name: "Parkir & Tarif Masuk", keywords: ["parkir", "tarif", "tiket", "masuk", "pintu", "bayar"] },
  { name: "Keamanan & Penerangan", keywords: ["aman", "gelap", "lampu", "petugas", "malam", "satpam"] },
  { name: "Suasana & Kenyamanan", keywords: ["rindang", "sejuk", "pohon", "nyaman", "bising", "suara"] },
  { name: "Kolam & Taman Air", keywords: ["kolam", "ikan", "mancur"] },
];

function curatedAspectsFor(domain: string): { name: string; keywords: string[] }[] | null {
  if (/restoran/i.test(domain)) return RESTAURANT_ASPECTS;
  if (/hotel|hoasa/i.test(domain)) return HOTEL_ASPECTS;
  if (/taman/i.test(domain)) return PARK_ASPECTS;
  return null;
}

const STOPWORDS = new Set("yang dan di ke dari ini itu untuk dengan tidak ada juga sudah saya kami kita sangat sekali bisa karena jadi lebih masih banyak tapi tetapi namun atau pada akan kalau buat gak ga nya lagi aja saja sama hari mau bikin semua para oleh dalam agar seperti bagi setiap harus sih banget deh kok yg dgn utk tdk krn dg sy aku kalo udah udh pas biar terus tapi dia mereka nya kurang cukup tolong mohon jam waktu kali satu dua tiga nya punya hanya cuma tempat orang agak sehingga terlalu sering kadang selalu hampir sampai setelah sebelum saat ketika pernah langsung karna tersebut berfungsi".split(" "));

function candidateKeywordsFor(clauses: string[]): { name: string; keywords: string[] }[] {
  const freq = new Map<string, number>();
  for (const c of clauses) {
    for (const tok of new Set(tokenize(c))) {
      if (tok.length < 4 || STOPWORDS.has(tok) || /^\d+$/.test(tok)) continue;
      if (POSITIVE.some((w) => tok.startsWith(w)) || NEGATIVE.some((w) => tok.startsWith(w))) continue;
      freq.set(tok, (freq.get(tok) ?? 0) + 1);
    }
  }
  const seeds = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t);
  return seeds.map((seed) => {
    const co = new Map<string, number>();
    for (const c of clauses) {
      const toks = tokenize(c);
      if (!toks.includes(seed)) continue;
      for (const t of toks) if (t !== seed && freq.has(t)) co.set(t, (co.get(t) ?? 0) + 1);
    }
    const related = [...co.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
    const title = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
    return { name: related[0] ? `${title(seed)} & ${title(related[0])}` : title(seed), keywords: [seed, ...related] };
  });
}

function matchScore(text: string, keywords: string[]): number {
  const toks = tokenize(text);
  return keywords.reduce((acc, raw) => {
    const kw = raw.toLowerCase();
    const hit = toks.some((t) => (kw.length >= 4 ? t.includes(kw) : t === kw));
    return acc + (hit ? 1 : 0);
  }, 0);
}

// ---------------------------------------------------------------------------
// Penyimpanan sesi di memori

interface StoredSession {
  session: Session;
  rows: Record<string, string>[];
  domain: string;
  aspects: Aspect[];
  units: UnitPrediction[];
  phase: { kind: "discover" | "analyze"; startedAt: number } | null;
}

const DISCOVER_STEPS = [
  { at: 0, progress: 10, stage: "Menyiapkan teks feedback" },
  { at: 1200, progress: 12, stage: "Menunggu antrean mesin AI" },
  { at: 2600, progress: 35, stage: "Segmentasi klausa dan ekstraksi aspek" },
  { at: 5200, progress: 80, stage: "Menyimpan unit klausa dan kandidat aspek" },
];
const DISCOVER_DONE_MS = 6800;
const ANALYZE_STEPS = [
  { at: 0, progress: 55, stage: "Memulai pemetaan aspek dan analisis sentimen IndoBERT" },
  { at: 1200, progress: 57, stage: "Menunggu antrean mesin AI" },
  { at: 2800, progress: 75, stage: "Menjalankan inferensi ensemble IndoBERT ONNX" },
  { at: 6000, progress: 92, stage: "Menyimpan hasil prediksi dan menyusun dashboard" },
];
const ANALYZE_DONE_MS = 8000;

export const MOCK_USER: AuthUser = {
  id: "usr_mock_01",
  provider: "google",
  email: "analis.demo@svara-ai.web.id",
  name: "Analis Demo",
  avatar_url: "",
  created_at: "2026-10-01T08:00:00Z",
  updated_at: "2026-12-01T08:00:00Z",
};

export class MockStore {
  private sessions = new Map<string, StoredSession>();
  loggedIn = true;

  constructor(private dataDir: string) {
    this.seed();
  }

  // ---- auth
  authMe(): AuthMeResponse {
    return {
      authenticated: this.loggedIn,
      auth_required: true,
      user: this.loggedIn ? MOCK_USER : null,
      providers: { google: true, github: true },
    };
  }

  // ---- katalog
  presets(): DemoPreset[] {
    return Object.entries(PRESET_META).map(([filename, meta]) => ({
      filename,
      ...meta,
      row_count: this.readCsv(join("demo", filename)).rows.length,
    }));
  }

  testDatasets(): TestDatasetInfo[] {
    const dir = join(this.dataDir, "test_upload");
    return readdirSync(dir)
      .filter((f) => f.endsWith(".csv"))
      .sort()
      .map((filename) => {
        const parsed = this.readCsv(join("test_upload", filename));
        const meta = TEST_META[filename] ?? { label: filename, domain: "Lainnya", description: "" };
        return {
          filename,
          ...meta,
          row_count: parsed.rows.length,
          delimiter: parsed.delimiter,
          size_bytes: statSync(join(dir, filename)).size,
        };
      });
  }

  testDatasetPath(filename: string): string | null {
    const safe = filename.replace(/[^a-zA-Z0-9_.-]/g, "");
    return TEST_META[safe] ? join(this.dataDir, "test_upload", safe) : null;
  }

  private readCsv(relPath: string) {
    return parseCsv(readFileSync(join(this.dataDir, relPath), "utf8"));
  }

  // ---- sesi
  list(): Session[] {
    return [...this.sessions.values()]
      .map((s) => this.tick(s).session)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  get(id: string): StoredSession | undefined {
    const s = this.sessions.get(id);
    return s ? this.tick(s) : undefined;
  }

  delete(id: string): boolean {
    return this.sessions.delete(id);
  }

  createFromPreset(preset: string, name: string): Session {
    const meta = PRESET_META[preset];
    if (!meta) throw new Error("Preset tidak ditemukan");
    const parsed = this.readCsv(join("demo", preset));
    return this.create({ name: name || meta.label, filename: preset, ...parsed, domain: preset }).session;
  }

  createFromUpload(filename: string, csvText: string, opts: { name?: string; textColumn?: string; dateColumn?: string }): Session {
    const parsed = parseCsv(csvText);
    if (!parsed.headers.length || !parsed.rows.length) throw new Error("File CSV kosong atau tidak terbaca");
    const created = this.create({ name: opts.name || filename.replace(/\.[^.]+$/, ""), filename, ...parsed, domain: filename });
    if (opts.textColumn && parsed.headers.includes(opts.textColumn)) created.session.text_column = opts.textColumn;
    if (opts.dateColumn && parsed.headers.includes(opts.dateColumn)) created.session.date_column = opts.dateColumn;
    this.recountRows(created);
    return created.session;
  }

  private create(
    input: { name: string; filename: string; headers: string[]; rows: Record<string, string>[]; domain: string },
    createdAt = new Date(),
    fixedId?: string
  ): StoredSession {
    const id = fixedId ?? `ses_${Math.floor(hash(`${input.filename}${createdAt.getTime()}${Math.random()}`) * 1e12).toString(36)}`;
    const iso = createdAt.toISOString();
    const stored: StoredSession = {
      session: {
        id,
        name: input.name,
        filename: input.filename,
        text_column: pickTextColumn(input.headers, input.rows),
        date_column: pickDateColumn(input.headers),
        headers: input.headers,
        preview: input.rows.slice(0, 6),
        total_rows: input.rows.length,
        valid_rows: 0,
        skipped_rows: 0,
        status: "uploaded",
        progress: 0,
        current_stage: "Menunggu deteksi aspek",
        error_message: "",
        created_at: iso,
        updated_at: iso,
      },
      rows: input.rows,
      domain: input.domain,
      aspects: [],
      units: [],
      phase: null,
    };
    this.recountRows(stored);
    this.sessions.set(id, stored);
    return stored;
  }

  private recountRows(s: StoredSession) {
    const valid = s.rows.filter((r) => (r[s.session.text_column] ?? "").trim().length > 0).length;
    s.session.valid_rows = valid;
    s.session.skipped_rows = s.rows.length - valid;
  }

  updateMeta(id: string, payload: { name?: string; text_column?: string; date_column?: string }): Session | null {
    const s = this.get(id);
    if (!s) return null;
    if (payload.name !== undefined && payload.name.trim()) s.session.name = payload.name.trim();
    if (payload.text_column && s.session.headers.includes(payload.text_column)) s.session.text_column = payload.text_column;
    if (payload.date_column !== undefined && (payload.date_column === "" || s.session.headers.includes(payload.date_column))) {
      s.session.date_column = payload.date_column;
    }
    this.recountRows(s);
    this.touch(s);
    return s.session;
  }

  startDiscover(id: string): StoredSession | null {
    const s = this.get(id);
    if (!s) return null;
    s.phase = { kind: "discover", startedAt: Date.now() };
    s.aspects = [];
    s.units = [];
    this.setProgress(s, "discovering", DISCOVER_STEPS[0].progress, DISCOVER_STEPS[0].stage);
    return s;
  }

  saveAspects(id: string, payload: ConfirmAspectPayload[]): Aspect[] | null {
    const s = this.get(id);
    if (!s) return null;
    const candidates = new Map(s.aspects.map((a) => [a.id, a]));
    s.aspects = payload.map((p, idx) => {
      const base = p.id ? candidates.get(p.id) : undefined;
      return {
        id: base?.id ?? `asp_${id}_m${idx}_${Date.now().toString(36)}`,
        session_id: id,
        name: p.name,
        keywords: p.keywords,
        sample_texts: p.sample_texts ?? base?.sample_texts ?? [],
        unit_count: base?.unit_count ?? 0,
        status: "confirmed",
        is_manual: p.is_manual,
      };
    });
    this.touch(s);
    return s.aspects;
  }

  startAnalyze(id: string): StoredSession | null {
    const s = this.get(id);
    if (!s) return null;
    s.phase = { kind: "analyze", startedAt: Date.now() };
    this.setProgress(s, "analyzing", ANALYZE_STEPS[0].progress, ANALYZE_STEPS[0].stage);
    return s;
  }

  event(s: StoredSession): ProgressEvent {
    const ses = this.tick(s).session;
    return {
      session_id: ses.id,
      status: ses.status,
      progress: ses.progress,
      stage: ses.current_stage,
      message: ses.current_stage,
      error_message: ses.error_message || undefined,
      timestamp: new Date().toISOString(),
    };
  }

  // Majukan simulasi berdasarkan waktu yang sudah berjalan, supaya SSE dan polling selalu konsisten.
  private tick(s: StoredSession): StoredSession {
    if (!s.phase) return s;
    const elapsed = Date.now() - s.phase.startedAt;
    if (s.phase.kind === "discover") {
      if (elapsed >= DISCOVER_DONE_MS) {
        s.phase = null;
        this.finishDiscovery(s);
        return s;
      }
      const step = [...DISCOVER_STEPS].reverse().find((st) => elapsed >= st.at) ?? DISCOVER_STEPS[0];
      this.setProgress(s, "discovering", step.progress, step.stage);
    } else {
      if (elapsed >= ANALYZE_DONE_MS) {
        s.phase = null;
        this.finishAnalysis(s);
        return s;
      }
      const step = [...ANALYZE_STEPS].reverse().find((st) => elapsed >= st.at) ?? ANALYZE_STEPS[0];
      this.setProgress(s, "analyzing", step.progress, step.stage);
    }
    return s;
  }

  private setProgress(s: StoredSession, status: SessionStatus, progress: number, stage: string) {
    if (s.session.status !== status || s.session.progress !== progress || s.session.current_stage !== stage) {
      s.session.status = status;
      s.session.progress = progress;
      s.session.current_stage = stage;
      if (status !== "failed") s.session.error_message = "";
      this.touch(s);
    }
  }

  private touch(s: StoredSession) {
    s.session.updated_at = new Date().toISOString();
  }

  private clausesOf(s: StoredSession) {
    const textCol = s.session.text_column;
    const dateCol = s.session.date_column;
    const out: { row: number; index: number; text: string; date: string }[] = [];
    s.rows.forEach((r, i) => {
      const text = (r[textCol] ?? "").trim();
      if (!text) return;
      const clauses = segmentClauses(text);
      (clauses.length ? clauses : [text]).forEach((c, idx) => {
        out.push({ row: i + 1, index: idx, text: c, date: dateCol ? (r[dateCol] ?? "").slice(0, 10) : "" });
      });
    });
    return out;
  }

  private finishDiscovery(s: StoredSession) {
    const clauses = this.clausesOf(s);
    const seeds = curatedAspectsFor(s.domain) ?? candidateKeywordsFor(clauses.map((c) => c.text));
    const buckets = seeds.map(() => [] as string[]);
    for (const c of clauses) {
      let best = -1;
      let bestScore = 0;
      seeds.forEach((seed, i) => {
        const sc = matchScore(c.text, seed.keywords);
        if (sc > bestScore) {
          bestScore = sc;
          best = i;
        }
      });
      if (best >= 0) buckets[best].push(c.text);
    }
    s.aspects = seeds
      .map((seed, i) => ({
        id: `asp_${s.session.id}_${i}`,
        session_id: s.session.id,
        name: seed.name,
        keywords: seed.keywords.slice(0, 10),
        sample_texts: buckets[i].slice(0, 3),
        unit_count: buckets[i].length,
        status: "candidate" as const,
        is_manual: false,
      }))
      .filter((a) => a.unit_count > 0);
    this.setProgress(s, "review_aspects", 50, "Menunggu review aspek oleh pengguna");
  }

  private finishAnalysis(s: StoredSession) {
    const aspects = s.aspects.length ? s.aspects : [];
    const clauses = this.clausesOf(s);
    s.units = clauses.map((c, n) => {
      let best = aspects[0];
      let bestScore = 0;
      for (const a of aspects) {
        const sc = matchScore(c.text, [...a.keywords, ...tokenize(a.name).filter((t) => t.length >= 4)]);
        if (sc > bestScore) {
          bestScore = sc;
          best = a;
        }
      }
      const unitId = `unit_${s.session.id}_${n}`;
      return {
        id: `pred_${s.session.id}_${n}`,
        session_id: s.session.id,
        unit_id: unitId,
        source_row_number: c.row,
        unit_index: c.index,
        text: c.text,
        feedback_date: c.date,
        aspect_id: best?.id ?? "",
        aspect_name: best?.name ?? "Lainnya",
        aspect_similarity: round(bestScore > 0 ? 0.58 + hash(unitId) * 0.34 : 0.31 + hash(unitId) * 0.12),
        ...scoreSentiment(c.text),
      };
    });
    for (const a of s.aspects) a.unit_count = s.units.filter((u) => u.aspect_id === a.id).length;
    s.session.model_info = {
      embedding_model: "paraphrase-multilingual-MiniLM-L12-v2 (ONNX INT8)",
      sentiment_mode: "ensemble_int8_v4",
      sentiment_models: ["indobert-large-p2-sentiment (0.55)", "indonesia-bert-sentiment-classification (0.45)"],
      note: "mock development: label sentimen dari heuristik kata kunci",
    };
    this.setProgress(s, "completed", 100, "Analisis selesai");
  }

  // ---- dashboard & ringkasan
  dashboard(id: string, q: { aspect_id?: string; sentiment?: string; search?: string; date_from?: string; date_to?: string }): DashboardResponse | null {
    const s = this.get(id);
    if (!s) return null;
    const search = q.search?.toLowerCase() ?? "";
    const units = s.units.filter(
      (u) =>
        (!q.aspect_id || u.aspect_id === q.aspect_id) &&
        (!q.sentiment || u.sentiment === q.sentiment) &&
        (!search || u.text.toLowerCase().includes(search) || u.aspect_name.toLowerCase().includes(search)) &&
        (!q.date_from || (u.feedback_date && u.feedback_date >= q.date_from)) &&
        (!q.date_to || (u.feedback_date && u.feedback_date <= q.date_to))
    );
    const pct = (n: number, total: number) => (total ? round((n / total) * 100, 1) : 0);
    const count = (list: UnitPrediction[], label: SentimentLabel) => list.filter((u) => u.sentiment === label).length;
    const total = units.length;

    const breakdown: AspectBreakdown[] = s.aspects
      .map((a) => {
        const list = units.filter((u) => u.aspect_id === a.id);
        const pos = count(list, "positive");
        const neu = count(list, "neutral");
        const neg = count(list, "negative");
        return {
          aspect_id: a.id,
          name: a.name,
          keywords: a.keywords,
          total: list.length,
          positive: pos,
          neutral: neu,
          negative: neg,
          positive_pct: pct(pos, list.length),
          neutral_pct: pct(neu, list.length),
          negative_pct: pct(neg, list.length),
        };
      })
      .filter((b) => b.total > 0)
      .sort((a, b) => b.total - a.total);

    const trendMap = new Map<string, TrendPoint>();
    for (const u of units) {
      if (!u.feedback_date) continue;
      const period = /^\d{4}-\d{2}-\d{2}/.test(u.feedback_date) ? u.feedback_date.slice(0, 7) : u.feedback_date.slice(0, 10);
      const tp = trendMap.get(period) ?? { period, positive: 0, neutral: 0, negative: 0, total: 0 };
      tp[u.sentiment] += 1;
      tp.total += 1;
      trendMap.set(period, tp);
    }

    const pos = count(units, "positive");
    const neu = count(units, "neutral");
    const neg = count(units, "negative");
    return {
      session: s.session,
      total_units: total,
      positive_count: pos,
      neutral_count: neu,
      negative_count: neg,
      positive_pct: pct(pos, total),
      neutral_pct: pct(neu, total),
      negative_pct: pct(neg, total),
      aspect_breakdown: breakdown,
      top_negative_issues: units
        .filter((u) => u.sentiment === "negative")
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 6)
        .map((u) => ({ aspect_id: u.aspect_id, aspect_name: u.aspect_name, unit_id: u.unit_id, text: u.text, confidence: u.confidence })),
      trends: [...trendMap.values()].sort((a, b) => a.period.localeCompare(b.period)),
      units,
    };
  }

  executive(): ExecutiveSummary {
    const all = this.list();
    const completed = all.filter((s) => s.status === "completed");
    const rows = completed.map((ses) => {
      const d = this.dashboard(ses.id, {})!;
      return {
        session_id: ses.id,
        name: ses.name,
        created_at: ses.created_at,
        total_units: d.total_units,
        positive_pct: d.positive_pct,
        neutral_pct: d.neutral_pct,
        negative_pct: d.negative_pct,
      };
    });
    const negByAspect = new Map<string, number>();
    for (const ses of completed) {
      for (const u of this.sessions.get(ses.id)?.units ?? []) {
        if (u.sentiment === "negative") negByAspect.set(u.aspect_name, (negByAspect.get(u.aspect_name) ?? 0) + 1);
      }
    }
    const top = [...negByAspect.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      total_sessions: all.length,
      completed_sessions: completed.length,
      total_feedback: all.reduce((acc, s) => acc + s.valid_rows, 0),
      avg_negative_pct: rows.length ? round(rows.reduce((acc, r) => acc + r.negative_pct, 0) / rows.length, 1) : 0,
      top_complained_aspect: top?.[0] ?? "",
      sessions: rows,
    };
  }

  exportCsv(id: string): string | null {
    const s = this.get(id);
    if (!s) return null;
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [["source_row_number", "unit_index", "feedback_date", "text", "aspect", "sentiment", "confidence"].join(",")];
    for (const u of s.units) {
      lines.push([u.source_row_number, u.unit_index, esc(u.feedback_date), esc(u.text), esc(u.aspect_name), u.sentiment, u.confidence].join(","));
    }
    return `﻿${lines.join("\r\n")}`;
  }

  // ---- data awal: sesi selesai, menunggu review, dan gagal
  private seed() {
    const make = (id: string, preset: string, name: string, createdAt: string) => {
      const parsed = this.readCsv(join("demo", preset));
      return this.create({ name, filename: preset, ...parsed, domain: preset }, new Date(createdAt), id);
    };

    const restoran = make("demo-restoran", "demo_restoran.csv", "Feedback Restoran — Kuartal III", "2026-11-28T09:15:00Z");
    this.finishDiscovery(restoran);
    restoran.aspects = restoran.aspects.map((a) => ({ ...a, status: "confirmed" }));
    this.finishAnalysis(restoran);

    const hotel = make("demo-hotel", "demo_hoasa_hotel.csv", "Ulasan Hotel (HoASA) — Benchmark", "2026-11-20T13:40:00Z");
    this.finishDiscovery(hotel);
    hotel.aspects = hotel.aspects.map((a) => ({ ...a, status: "confirmed" }));
    this.finishAnalysis(hotel);

    const taman = make("demo-taman", "demo_taman_kota.csv", "Keluhan Taman Kota — Survei Warga", "2026-12-04T07:30:00Z");
    this.finishDiscovery(taman);

    const igar = make("demo-igar", "demo_igar_aplikasi.csv", "Ulasan Aplikasi IGAR", "2026-12-02T10:05:00Z");
    this.setProgress(igar, "failed", 35, "Gagal menjalankan deteksi aspek");
    igar.session.error_message = "ML engine tidak merespons dalam batas waktu (simulasi mock).";

    for (const s of [restoran, hotel, taman, igar]) {
      s.session.updated_at = s.session.created_at;
    }
  }
}
