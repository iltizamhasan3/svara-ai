import { useState } from "react";
import { Link } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Cpu,
  Database,
  FileSpreadsheet,
  GitMerge,
  GraduationCap,
  Landmark,
  Layers,
  Mountain,
  Package,
  Sliders,
  Stethoscope,
  TrainFront,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { CircleBadge, CountUp, Sparkle, StampFrame, Swoosh } from "../components/decor";
import { APPLE_EASE, APPLE_SPRING, Reveal, StaggerItem, StaggerList } from "../lib/motion";

const LIVE_SAMPLES = [
  {
    id: "restaurant",
    domain: "Restaurant",
    source: "demo_restoran.csv",
    raw: "Makanannya enak sekali dan bumbunya meresap, tetapi pelayanannya sangat lambat saat jam makan siang.",
    polarity: { positive: 50, neutral: 0, negative: 50 },
    clauses: [
      {
        text: "Makanannya enak sekali dan bumbunya meresap",
        aspect: "Makanan & Rasa",
        sentiment: "Positive",
        tone: "positive" as const,
        confidence: 97,
      },
      {
        text: "pelayanannya sangat lambat saat jam makan siang",
        aspect: "Pelayanan & Waktu Tunggu",
        sentiment: "Negative",
        tone: "negative" as const,
        confidence: 95,
      },
    ],
  },
  {
    id: "puskesmas",
    domain: "Healthcare",
    source: "01_puskesmas_kesehatan_35rows.csv",
    raw: "Dokternya ramah dan jelasin keluhan dengan sabar, tapi antrean pendaftaran pagi lama banget.",
    polarity: { positive: 50, neutral: 0, negative: 50 },
    clauses: [
      {
        text: "Dokternya ramah dan jelasin keluhan dengan sabar",
        aspect: "Loket & Dokter",
        sentiment: "Positive",
        tone: "positive" as const,
        confidence: 96,
      },
      {
        text: "antrean pendaftaran pagi lama banget",
        aspect: "Antrean & Pendaftaran",
        sentiment: "Negative",
        tone: "negative" as const,
        confidence: 94,
      },
    ],
  },
  {
    id: "fintech",
    domain: "Digital Bank",
    source: "04_bank_digital_fintech_80rows.csv",
    raw: "Transfer antar bank gratis dan masuk real time, cuma kode OTP SMS sering telat masuk lebih dari 3 menit.",
    polarity: { positive: 50, neutral: 0, negative: 50 },
    clauses: [
      {
        text: "Transfer antar bank gratis dan masuk real time",
        aspect: "Transfer & Biaya",
        sentiment: "Positive",
        tone: "positive" as const,
        confidence: 95,
      },
      {
        text: "kode OTP SMS sering telat masuk lebih dari 3 menit",
        aspect: "Login & Notifikasi",
        sentiment: "Negative",
        tone: "negative" as const,
        confidence: 92,
      },
    ],
  },
  {
    id: "transport",
    domain: "Public Transit",
    source: "02_transportasi_umum_50rows.csv",
    raw: "Tap kartu di gate masuk super cepat, namun AC di gerbong tengah hari ini cuma keluar angin panas.",
    polarity: { positive: 50, neutral: 0, negative: 50 },
    clauses: [
      {
        text: "Tap kartu di gate masuk super cepat",
        aspect: "Kartu & Gate",
        sentiment: "Positive",
        tone: "positive" as const,
        confidence: 94,
      },
      {
        text: "AC di gerbong tengah hari ini cuma keluar angin panas",
        aspect: "Gerbong & Kenyamanan",
        sentiment: "Negative",
        tone: "negative" as const,
        confidence: 97,
      },
    ],
  },
];

const PIPELINE_STAGES = [
  {
    step: "01",
    title: "Upload Dataset",
    icon: FileSpreadsheet,
    headline: "Baca CSV dan Excel tanpa perlu rapikan manual",
    summary:
      "Parser Go otomatis mendeteksi UTF-8 BOM, fallback Latin-1, pemisah koma/titik koma/tab, serta kolom feedback dan tanggal sebelum proses ML dimulai.",
    highlights: [
      "Mendukung .csv dan .xlsx hingga 25 MB",
      "Auto-detect delimiter dan kolom feedback utama",
      "Preview baris langsung sebelum menjalankan pipeline",
    ],
  },
  {
    step: "02",
    title: "Hybrid Aspect Discovery",
    icon: Layers,
    headline: "Ekstraksi topik seimbang lintas domain tanpa hardcode",
    summary:
      "Ulasan kontras dipecah menjadi klausa, lalu dikelompokkan dengan Hybrid Semantic-Lexical Ward Clustering (MiniLM ONNX + TF-IDF/SVD) dan c-TF-IDF agar setiap topik utama terdeteksi merata.",
    highlights: [
      "Normalisasi 150+ slang Indonesia dan akhiran posesif -nya",
      "Menghindari collapse ke 2 klaster atau tumpukan Umum / Lainnya",
      "Progres live dikirim bertahap melalui Server-Sent Events (SSE)",
    ],
  },
  {
    step: "03",
    title: "Aspect Review",
    icon: GitMerge,
    headline: "Human-in-the-Loop checkpoint sebelum penilaian sentimen",
    summary:
      "Tim analis dapat menyaring, mengganti nama dan kata kunci, menggabungkan dua topik serupa, atau menambahkan aspek manual agar sesuai konteks evaluasi bisnis.",
    highlights: [
      "Proporsi cakupan klausa tampil langsung di setiap kartu aspek",
      "Merge beberapa topik tumpang tindih beserta contoh ulasannya",
      "Tambah aspek manual tanpa perlu training ulang model",
    ],
  },
  {
    step: "04",
    title: "IndoBERT Ensemble",
    icon: Sliders,
    headline: "Multi-prototype mapping dan IndoBERT-Large + IndoBERT INT8",
    summary:
      "Setiap klausa dipetakan ke aspek terkonfirmasi menggunakan multi-prototype similarity (nama, keywords, sample centroid, lexical boost), lalu dinilai dengan ensemble INT8 terkalibrasi + High-Precision Neutral Gate.",
    highlights: [
      "0.8994 Human Mean Macro-F1 lintas SmSA, HoASA, dan PRDECT-ID",
      "High-Precision Neutral Gate mencegah keluhan implisit masuk netral",
      "Probabilitas Positive, Neutral, dan Negative tercatat per klausa",
    ],
  },
  {
    step: "05",
    title: "Dashboard & Export",
    icon: Database,
    headline: "Priority hotspot, Aspect Explorer, dan ekspor CSV/XLSX",
    summary:
      "Langsung sorot aspek dengan rasio keluhan tertinggi, telusuri bukti klausa per kata kunci di Aspect Explorer, bandingkan sesi di Executive Overview, dan ekspor ke CSV atau Excel 2 sheet.",
    highlights: [
      "Paritas angka 100% antara Dashboard, CSV, dan XLSX",
      "Perbandingan tren lintas sesi dalam Workspace Executive",
      "Riwayat sesi tersimpan rapi dan dapat dibuka ulang kapan saja",
    ],
  },
];

const BENCHMARK_BARS = [
  {
    name: "PRDECT-ID E-Commerce",
    score: 96.13,
    note: "Macro-F1 pada ulasan produk e-commerce Indonesia lintas kategori",
  },
  {
    name: "IndoNLU SmSA (3-Class)",
    score: 91.25,
    note: "Macro-F1 pada kalimat ulasan dan opini bahasa Indonesia berlabel manusia",
  },
  {
    name: "HoASA Hotel ABSA",
    score: 82.44,
    note: "Macro-F1 pada ulasan hotel Indonesia berbasis aspek layanan, kamar, dan fasilitas",
  },
];

// Nilai hex dari palet (navy, biru, hijau, biru gelap, pasir gelap, merah, pasir),
// ditulis hex karena dipakai di style inline, bukan class Tailwind.
const STAGE2_TOPICS = [
  { name: "Menu & Bersih", pct: 24, color: "#1D2A57" },
  { name: "Sambal & Kematangan", pct: 18, color: "#6792CC" },
  { name: "Pelayanan & Pesanan", pct: 16, color: "#2E7A57" },
  { name: "Makanan & Harga", pct: 14, color: "#365A92" },
  { name: "Meja & Rapat", pct: 10, color: "#7A5F46" },
  { name: "Parkir & Area", pct: 8, color: "#B24A3B" },
  { name: "AC & Lantai", pct: 7, color: "#D7C0AA" },
];

const UNSEEN_DOMAINS = [
  { name: "Puskesmas", domain: "Healthcare", rows: "35 rows" },
  { name: "KRL & Bus Kota", domain: "Public Transit", rows: "50 rows" },
  { name: "SIAKAD Kampus", domain: "Higher Ed", rows: "65 rows" },
  { name: "Bank Digital", domain: "Fintech", rows: "80 rows" },
  { name: "Wisata Alam", domain: "Tourism", rows: "45 rows" },
  { name: "Ekspedisi Kurir", domain: "Logistics (;)", rows: "95 rows" },
];

// Warna sorotan potongan kalimat di Raw Feedback (hex palet, dipakai animasi motion).
const CLAUSE_TINT = {
  none: "rgba(196,219,242,0)",
  split: "rgba(196,219,242,0.9)",
  positive: "rgba(46,122,87,0.2)",
  negative: "rgba(178,74,59,0.2)",
};

// Memecah kalimat mentah menjadi potongan teks; potongan yang sama persis dengan
// teks klausa diberi indeks klausanya agar bisa disorot. Murni untuk tampilan.
function splitRawByClauses(raw: string, clauseTexts: string[]) {
  const segments: { text: string; clauseIdx: number | null }[] = [];
  const found = clauseTexts
    .map((text, idx) => ({ text, idx, start: raw.indexOf(text) }))
    .filter((c) => c.start >= 0)
    .sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const c of found) {
    if (c.start < cursor) continue;
    if (c.start > cursor) segments.push({ text: raw.slice(cursor, c.start), clauseIdx: null });
    segments.push({ text: c.text, clauseIdx: c.idx });
    cursor = c.start + c.text.length;
  }
  if (cursor < raw.length) segments.push({ text: raw.slice(cursor), clauseIdx: null });
  return segments;
}

// Ikon dan variasi latar kartu dataset (murni tampilan), dipetakan dari nama dataset.
const DOMAIN_ICONS: Record<string, LucideIcon> = {
  Puskesmas: Stethoscope,
  "KRL & Bus Kota": TrainFront,
  "SIAKAD Kampus": GraduationCap,
  "Bank Digital": Landmark,
  "Wisata Alam": Mountain,
  "Ekspedisi Kurir": Truck,
};

const DOMAIN_CARD_TONES = [
  { card: "bg-white", icon: "bg-mist-soft text-sky-deep" },
  { card: "bg-mist-soft", icon: "bg-white text-sky-deep" },
  { card: "bg-sand-soft/70", icon: "bg-white text-sand-ink" },
];

function StageVisualPreview({ step }: { step: string }) {
  if (step === "01") {
    return (
      <div className="mt-5 rounded-[12px] border border-sand-line bg-cream p-4">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          <span>Auto-Detected Schema</span>
          <span className="font-mono">UTF-8 · delimiter &quot;,&quot;</span>
        </div>
        <div className="grid grid-cols-3 gap-2 font-mono text-[12px]">
          <div className="rounded-[8px] border border-sand-line bg-white px-2.5 py-2 text-ink-muted">
            id
          </div>
          <div className="rounded-[8px] border border-sand-line bg-white px-2.5 py-2 text-ink-muted">
            tanggal (date)
          </div>
          <div className="rounded-[8px] border border-sky bg-mist-soft px-2.5 py-2 font-semibold text-sky-deep">
            feedback (text)
          </div>
        </div>
      </div>
    );
  }
  if (step === "02") {
    return (
      <div className="mt-5 rounded-[12px] border border-sand-line bg-cream p-4">
        <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          <span>Discovered Topic Balance (demo_restoran.csv)</span>
          <span className="font-mono">{STAGE2_TOPICS.length} aspects · 97% mapped</span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-sand-soft">
          {STAGE2_TOPICS.map((topic) => (
            <div
              key={topic.name}
              style={{ width: `${topic.pct}%`, backgroundColor: topic.color }}
              title={`${topic.name}: ${topic.pct}%`}
            />
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
          {STAGE2_TOPICS.map((topic) => (
            <span
              key={topic.name}
              className="inline-flex items-center gap-1.5 rounded-full border border-sand-line bg-white px-2.5 py-0.5 text-ink-primary"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: topic.color }}
              />
              <span>{topic.name}</span>
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (step === "03") {
    return (
      <div className="mt-5 rounded-[12px] border border-sand-line bg-cream p-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          Human-in-the-Loop Controls
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="rounded-[8px] border border-sky bg-mist-soft px-2.5 py-1 font-semibold text-sky-deep">
            Menu &amp; Promo
          </span>
          <span className="font-mono text-ink-muted">+</span>
          <span className="rounded-[8px] border border-sky bg-mist-soft px-2.5 py-1 font-semibold text-sky-deep">
            Makanan &amp; Rasa
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          <span className="rounded-[8px] bg-navy px-2.5 py-1 font-semibold text-white">
            Makanan &amp; Menu (Merged)
          </span>
        </div>
      </div>
    );
  }
  if (step === "04") {
    return (
      <div className="mt-5 space-y-2 rounded-[12px] border border-sand-line bg-cream p-4">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          <span>Calibrated Ensemble Probabilities</span>
          <span className="font-mono text-sentiment-negText">Neutral Gate Active</span>
        </div>
        {[
          { label: "Negative", pct: 86, color: "bg-sentiment-neg" },
          { label: "Neutral", pct: 11, color: "bg-sentiment-neu" },
          { label: "Positive", pct: 3, color: "bg-sentiment-pos" },
        ].map((row) => (
          <div key={row.label} className="grid grid-cols-12 items-center gap-2 text-[12px]">
            <span className="col-span-3 font-medium text-ink-primary">{row.label}</span>
            <div className="col-span-7 h-2 overflow-hidden rounded-full bg-sand-soft">
              <div style={{ width: `${row.pct}%` }} className={`h-full ${row.color}`} />
            </div>
            <span className="col-span-2 text-right font-mono font-semibold text-ink-primary tabular-nums">
              {row.pct}%
            </span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="mt-5 rounded-[12px] border border-sand-line bg-cream p-4">
      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
        <span>Export-Ready Outputs</span>
        <span className="font-mono">100% Dashboard Parity</span>
      </div>
      <div className="flex flex-wrap gap-2 text-[12px] font-semibold">
        <span className="rounded-[8px] border border-sand-line bg-white px-3 py-1.5 text-ink-primary">
          CSV (UTF-8 BOM)
        </span>
        <span className="rounded-[8px] bg-navy px-3 py-1.5 text-white">
          Excel XLSX (Summary + Units)
        </span>
        <span className="rounded-[8px] border border-sand-line bg-white px-3 py-1.5 text-ink-primary">
          Executive Overview
        </span>
      </div>
    </div>
  );
}

export function LandingPage() {
  const [activeSampleId, setActiveSampleId] = useState(LIVE_SAMPLES[0].id);
  const [activeStageIdx, setActiveStageIdx] = useState(0);

  const activeSample =
    LIVE_SAMPLES.find((s) => s.id === activeSampleId) ?? LIVE_SAMPLES[0];
  const activeStage = PIPELINE_STAGES[activeStageIdx];
  const StageIcon = activeStage.icon;

  // State tampilan baru: klausa yang sedang di-hover, terikat ke tab aktif.
  const [hoveredClause, setHoveredClause] = useState<{ sampleId: string; idx: number } | null>(
    null
  );
  const reduceMotion = useReducedMotion();
  const hoveredIdx = hoveredClause?.sampleId === activeSample.id ? hoveredClause.idx : null;
  const rawSegments = splitRawByClauses(
    activeSample.raw,
    activeSample.clauses.map((c) => c.text)
  );

  return (
    <div className="overflow-x-clip">
      {/* Section 1: Editorial Split Hero (Hick's Law + Fitts's Law + Von Restorff Effect) */}
      <section className="relative mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
        <Sparkle className="pointer-events-none absolute left-[47%] top-12 hidden h-5 w-5 text-sand lg:block" delay={0.4} />
        <Sparkle className="pointer-events-none absolute bottom-14 left-3 hidden h-3 w-3 text-sky sm:block" delay={1.2} />
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: APPLE_EASE }}
            className="space-y-6 lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-sand bg-white/70 px-3.5 py-1.5 text-[12px] font-semibold text-sand-ink">
              <Sparkle className="h-3 w-3 text-sand" />
              <span>Analitik ulasan berbahasa Indonesia</span>
            </div>
            <h1 className="text-[38px] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink-primary sm:text-[52px]">
              Ubah ribuan ulasan mentah menjadi keputusan{" "}
              <span className="relative inline-block text-sky-ink">
                per aspek.
                <Swoosh className="absolute -bottom-3 left-0 h-4 w-full" />
              </span>
            </h1>

            <p className="max-w-[520px] text-[16px] leading-[1.65] text-ink-secondary sm:text-[17px]">
              SVARA AI mengekstrak topik secara otomatis dari dataset CSV dan Excel berbahasa
              Indonesia lintas domain, memberi kendali Human-in-the-Loop Aspect Review, lalu menilai
              sentimen dengan ensemble IndoBERT berbasis ONNX Runtime.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/analyses/new"
                className="inline-flex h-[50px] items-center justify-center gap-2 rounded-full bg-navy px-7 text-[15px] font-semibold text-white shadow-soft transition-[background-color,box-shadow,transform] duration-200 hover:bg-navy-deep hover:shadow-lift motion-safe:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink"
              >
                <span>Start New Analysis</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/workspace"
                className="inline-flex h-[50px] items-center justify-center rounded-full border border-sky bg-white px-6 text-[15px] font-semibold text-ink-primary transition-[background-color,border-color,box-shadow,transform] duration-200 hover:border-sky-ink hover:bg-mist-soft hover:shadow-soft motion-safe:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink"
              >
                Open Workspace
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-sand-line pt-5 text-[13px] font-medium text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-sentiment-pos" aria-hidden="true" />
                Hybrid Aspect Discovery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-sentiment-pos" aria-hidden="true" />
                0.8994 Human Mean Macro-F1
              </span>
            </div>
          </motion.div>

          {/* Inspector preview: header ringan, tiket nama file, klausa beraksen warna sentimen */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: APPLE_EASE }}
            className="relative lg:col-span-6"
          >
            <div aria-hidden="true" className="pointer-events-none absolute -inset-6 rounded-[48px] bg-mist/50 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-4 h-28 w-28 rotate-6 rounded-[30px] bg-sand-soft" />
            <CircleBadge
              text="Aspect · Sentiment · Insight · "
              size={84}
              className="absolute -bottom-[72px] -left-5 z-10 hidden rounded-full bg-cream-soft text-sky-deep shadow-soft sm:inline-flex"
            >
              <Sparkle className="h-5 w-5 text-sand" />
            </CircleBadge>
            <div className="relative overflow-hidden rounded-[28px] bg-white shadow-lift">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
                <div className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-ink-primary">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy">
                    <Sparkle twinkle={false} className="h-3.5 w-3.5 text-sand" />
                  </span>
                  <span>Aspect &amp; Sentiment Inspector</span>
                </div>
                <div className="relative rotate-2 rounded-[6px] border-l-2 border-dashed border-sand-edge bg-cream py-1 pl-3 pr-2.5 font-mono text-[11px] text-sand-ink shadow-[0_2px_6px_-2px_rgba(29,42,87,0.15)] before:absolute before:-left-[7px] before:top-1/2 before:h-3 before:w-3 before:-translate-y-1/2 before:rounded-full before:bg-white">
                  {activeSample.source}
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <Tabs.Root value={activeSampleId} onValueChange={setActiveSampleId}>
                  <Tabs.List
                    aria-label="Sample feedback domains"
                    className="mb-5 grid grid-cols-2 gap-1 rounded-[22px] bg-cream p-1 sm:grid-cols-4 sm:rounded-full"
                  >
                    {LIVE_SAMPLES.map((sample) => {
                      const isSelected = sample.id === activeSampleId;
                      return (
                        <Tabs.Trigger
                          key={sample.id}
                          value={sample.id}
                          className={`relative min-h-[38px] rounded-full px-2 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${
                            isSelected ? "text-white" : "text-ink-muted hover:text-ink-primary"
                          }`}
                        >
                          {isSelected ? (
                            <motion.span
                              layoutId="hero-sample-pill"
                              transition={APPLE_SPRING}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-full bg-navy shadow-soft"
                            />
                          ) : null}
                          <span className="relative z-10 truncate">{sample.domain}</span>
                        </Tabs.Trigger>
                      );
                    })}
                  </Tabs.List>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeSample.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.25, ease: APPLE_EASE }}
                      className="space-y-4"
                    >
                      <div className="rounded-[20px] bg-cream-soft p-4">
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                          Raw Feedback Row
                        </div>
                        <p className="text-[14px] leading-relaxed text-ink-primary">
                          &ldquo;
                          {rawSegments.map((seg, segIdx) =>
                            seg.clauseIdx === null ? (
                              <span key={segIdx} className="text-ink-muted">
                                {seg.text}
                              </span>
                            ) : (
                              <motion.span
                                key={segIdx}
                                initial={reduceMotion ? false : { backgroundColor: CLAUSE_TINT.split }}
                                animate={{
                                  backgroundColor:
                                    hoveredIdx === seg.clauseIdx
                                      ? activeSample.clauses[seg.clauseIdx].tone === "positive"
                                        ? CLAUSE_TINT.positive
                                        : CLAUSE_TINT.negative
                                      : CLAUSE_TINT.none,
                                }}
                                transition={{
                                  duration: hoveredIdx === null ? 0.7 : 0.18,
                                  delay: hoveredIdx === null ? 0.15 + seg.clauseIdx * 0.15 : 0,
                                }}
                                className="rounded-[4px] underline decoration-sand decoration-dotted decoration-2 underline-offset-4 [box-decoration-break:clone]"
                              >
                                {seg.text}
                              </motion.span>
                            )
                          )}
                          &rdquo;
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        {activeSample.clauses.map((clause, idx) => {
                          const isPositive = clause.tone === "positive";
                          return (
                            <motion.div
                              key={clause.aspect}
                              initial={reduceMotion ? false : { opacity: 0, y: -10 }}
                              animate={{ opacity: 1, y: 0 }}
                              whileHover={{ x: 4 }}
                              transition={{ duration: 0.4, delay: 0.15 + idx * 0.12, ease: APPLE_EASE }}
                              onMouseEnter={() => setHoveredClause({ sampleId: activeSample.id, idx })}
                              onMouseLeave={() => setHoveredClause(null)}
                              className={`relative overflow-hidden rounded-[18px] py-3.5 pl-5 pr-3.5 transition-colors duration-200 ${
                                isPositive
                                  ? "bg-sentiment-posBg/60 hover:bg-sentiment-posBg"
                                  : "bg-sentiment-negBg/60 hover:bg-sentiment-negBg"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${
                                  isPositive ? "bg-sentiment-pos" : "bg-sentiment-neg"
                                }`}
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[12px] font-bold text-sky-deep">
                                  Clause {idx + 1} · {clause.aspect}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-full bg-white/80 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums ${
                                    isPositive ? "text-sentiment-posText" : "text-sentiment-negText"
                                  }`}
                                >
                                  {clause.sentiment} · {clause.confidence}%
                                </span>
                              </div>
                              <p className="mt-1.5 text-[13px] text-ink-secondary">
                                &ldquo;{clause.text}&rdquo;
                              </p>
                            </motion.div>
                          );
                        })}
                      </div>

                      <div className="pt-1">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-ink-muted">
                          <span>Clause Polarity Split</span>
                          <span className="font-mono tabular-nums">
                            {activeSample.polarity.positive}% Positive ·{" "}
                            {activeSample.polarity.negative}% Negative
                          </span>
                        </div>
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-sand-soft">
                          <motion.div
                            initial={reduceMotion ? false : { width: 0 }}
                            animate={{ width: `${activeSample.polarity.positive}%` }}
                            transition={{ duration: 0.8, delay: 0.35, ease: APPLE_EASE }}
                            className="bg-sentiment-pos"
                          />
                          <motion.div
                            initial={reduceMotion ? false : { width: 0 }}
                            animate={{ width: `${activeSample.polarity.negative}%` }}
                            transition={{ duration: 0.8, delay: 0.5, ease: APPLE_EASE }}
                            className="bg-sentiment-neg"
                          />
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </Tabs.Root>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Interactive 5-Stage Pipeline with Unique Stage Visuals */}
      <section className="border-y border-mist bg-mist-soft py-16 sm:py-24">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <Reveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <h2 className="text-[28px] font-extrabold tracking-[-0.03em] text-ink-primary sm:text-[36px]">
                Five transparent stages from spreadsheet to decision.
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
                Klik setiap tahap untuk melihat bagaimana data mentah diolah hingga menjadi prioritas
                perbaikan per aspek.
              </p>
            </div>
            <Link
              to="/docs"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-sky-ink hover:text-sky-deep hover:underline"
            >
              <span>Read Technical Docs</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Reveal>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div
              role="tablist"
              aria-label="SVARA AI pipeline stages"
              className="flex gap-2 overflow-x-auto pb-2 lg:col-span-4 lg:flex-col lg:overflow-visible lg:pb-0"
            >
              {PIPELINE_STAGES.map((stage, idx) => {
                const isActive = idx === activeStageIdx;
                return (
                  <button
                    key={stage.step}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => setActiveStageIdx(idx)}
                    className={`relative flex min-h-[54px] shrink-0 items-center gap-3 rounded-[12px] px-4 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink lg:w-full ${
                      isActive
                        ? "text-white"
                        : "text-ink-muted hover:bg-white/80 hover:text-ink-primary"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="pipeline-stage-pill"
                        transition={APPLE_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[12px] bg-navy"
                      />
                    ) : null}
                    <span
                      className={`relative z-10 font-mono text-[12px] font-semibold ${
                        isActive ? "text-mist" : "text-sky-ink"
                      }`}
                    >
                      {stage.step}
                    </span>
                    <span className="relative z-10 text-[14px] font-bold">{stage.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStage.step}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: APPLE_EASE }}
                  className="rounded-[22px] border border-sand-line bg-white p-6 shadow-soft sm:p-8"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy text-sand">
                      <StageIcon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[13px] font-semibold text-ink-muted">
                      Stage {activeStage.step} / 05
                    </span>
                  </div>
                  <h3 className="mt-4 text-[22px] font-bold text-ink-primary">
                    {activeStage.headline}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">
                    {activeStage.summary}
                  </p>

                  <StageVisualPreview step={activeStage.step} />

                  <ul className="mt-5 space-y-2 border-t border-sand-line pt-5">
                    {activeStage.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-[14px] text-ink-primary"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-sentiment-pos"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Benchmark band navy — angka menghitung naik, bar terisi berurutan */}
      <section className="relative overflow-hidden bg-navy py-16 text-white sm:py-24">
        <Sparkle twinkle={false} className="pointer-events-none absolute -left-12 top-8 h-44 w-44 text-white/[0.03]" />
        <Sparkle className="pointer-events-none absolute right-10 top-12 h-4 w-4 text-sand" delay={0.8} />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 right-[-10%] h-80 w-80 rounded-full bg-sky/10 blur-3xl" />
        <div className="relative mx-auto max-w-[1160px] px-4 sm:px-6">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
            <Reveal className="space-y-6 lg:col-span-5">
              <div className="font-mono text-[12px] font-semibold uppercase tracking-wider text-mist">
                Verified Cross-Domain Benchmarks
              </div>
              <StampFrame
                tone="cream"
                className="inline-block -rotate-2 cursor-default motion-safe:hover:animate-wiggle"
                innerClassName="px-7 py-6"
              >
                <CountUp
                  value="0.8994"
                  className="block font-mono text-[56px] font-extrabold leading-none tracking-tight text-navy tabular-nums sm:text-[64px]"
                />
                <div className="mt-2 text-[18px] font-bold text-sand-ink">Human Mean Macro-F1</div>
              </StampFrame>
              <p className="max-w-[420px] text-[14px] leading-relaxed text-mist">
                Rata-rata skor evaluasi ensemble INT8 terkalibrasi (0.55 IndoBERT-Large + 0.45 IndoBERT)
                dengan High-Precision Neutral Gate pada tiga benchmark berlabel manusia.
              </p>
              <div>
                <Link
                  to="/docs#evaluasi"
                  className="inline-flex h-[44px] items-center gap-2 rounded-full bg-white/10 px-5 text-[14px] font-semibold text-white transition-[background-color,transform] duration-200 hover:bg-white/20 motion-safe:hover:-translate-y-0.5"
                >
                  <span>Inspect Full Methodology</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </Reveal>

            <Reveal delay={0.06} className="space-y-5 lg:col-span-7 lg:pt-6">
              <div className="space-y-1 rounded-[28px] bg-white/[0.05] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:p-5">
                {BENCHMARK_BARS.map((bar, idx) => (
                  <div
                    key={bar.name}
                    tabIndex={0}
                    className="group rounded-[20px] px-3 py-3 outline-none transition-colors duration-300 hover:bg-white/[0.07] focus-visible:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-mist/60"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-bold text-white">{bar.name}</span>
                      <span className="font-mono text-[16px] font-bold text-mist tabular-nums transition-colors group-hover:text-white">
                        {bar.score.toFixed(2)}%
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={reduceMotion ? false : { width: 0 }}
                        whileInView={{ width: `${bar.score}%` }}
                        viewport={{ once: true, amount: 0.8 }}
                        transition={{ duration: 1.1, delay: 0.2 + idx * 0.3, ease: APPLE_EASE }}
                        style={reduceMotion ? { width: `${bar.score}%` } : undefined}
                        className="h-full rounded-full bg-gradient-to-r from-sky to-mist transition-shadow duration-300 group-hover:shadow-[0_0_14px_rgba(196,219,242,0.7)]"
                      />
                    </div>
                    <p className="mt-2 overflow-hidden text-[12px] text-mist transition-[max-height,opacity] duration-300 lg:max-h-0 lg:opacity-0 lg:group-hover:max-h-12 lg:group-hover:opacity-100 lg:group-focus-visible:max-h-12 lg:group-focus-visible:opacity-100">
                      {bar.note}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { icon: Package, value: "35.5 MB", label: "API + Web Image" },
                  { icon: Cpu, value: "0 PyTorch", label: "ONNX Runtime CPU" },
                  { icon: Boxes, value: "2 Containers", label: "Go + Python FastAPI" },
                ].map((stat, idx) => {
                  const StatIcon = stat.icon;
                  return (
                    <div
                      key={stat.value}
                      className={`flex items-center gap-3 rounded-[22px] bg-white/[0.06] p-4 transition-[transform,background-color] duration-300 hover:bg-white/[0.1] motion-safe:hover:-translate-y-1 sm:flex-col sm:items-start ${
                        idx === 1 ? "sm:mt-5" : ""
                      }`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sand/15 text-sand">
                        <StatIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="font-mono text-[18px] font-bold text-white tabular-nums">
                          {stat.value}
                        </div>
                        <div className="mt-0.5 text-[12px] text-mist">{stat.label}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Section 4: 6-Domain Unseen Quick-Jump Strip + Peak-End Closing CTA */}
      <section className="mx-auto max-w-[1160px] px-4 py-16 sm:px-6 sm:py-24">
        <Reveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-[26px] font-extrabold tracking-[-0.025em] text-ink-primary sm:text-[32px]">
              Try 6 unseen Indonesian datasets immediately.
            </h2>
            <p className="mt-1.5 max-w-[640px] text-[15px] text-ink-muted">
              Tidak pernah dipakai untuk training model. Unduh lalu drag-and-drop ke halaman New
              Analysis untuk menguji ekstraksi aspek lintas domain.
            </p>
          </div>
        </Reveal>

        <StaggerList className="-mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 pt-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-6 lg:items-start">
          {UNSEEN_DOMAINS.map((item, idx) => {
            const DomainIcon = DOMAIN_ICONS[item.name] ?? FileSpreadsheet;
            const tone = DOMAIN_CARD_TONES[idx % DOMAIN_CARD_TONES.length];
            return (
              <StaggerItem
                key={item.name}
                className={`w-[46%] shrink-0 snap-start sm:w-auto ${idx % 2 === 1 ? "lg:mt-8" : ""}`}
              >
                <Link
                  to="/analyses/new"
                  className={`group flex h-full flex-col justify-between rounded-[24px] p-4 shadow-soft transition-[box-shadow,transform] duration-300 hover:shadow-lift motion-safe:hover:-translate-y-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${tone.card}`}
                >
                  <div>
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-300 motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-110 ${tone.icon}`}
                    >
                      <DomainIcon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <div className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                      {item.domain}
                    </div>
                    <div className="mt-1 text-[15px] font-bold text-ink-primary transition-colors group-hover:text-sky-deep">
                      {item.name}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap font-mono text-[12px] font-medium text-ink-secondary tabular-nums">
                      {item.rows}
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden items-center gap-0.5 text-[11px] font-semibold text-sky-deep opacity-0 lg:inline-flex transition-[opacity,transform] duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:translate-x-[-4px] motion-safe:group-hover:translate-x-0"
                    >
                      Coba analisis
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
              </StaggerItem>
            );
          })}
        </StaggerList>

        {/* Peak-End Rule: CTA penutup berlapis dengan kartu biru muda miring di belakang */}
        <div className="relative mt-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-3 left-6 right-12 top-4 -rotate-[1.5deg] rounded-[32px] bg-mist"
          />
          <Reveal className="relative overflow-hidden rounded-[32px] bg-navy p-7 text-white sm:p-10">
            <Swoosh className="pointer-events-none absolute -right-10 bottom-0 hidden h-24 w-[420px] text-sky/40 sm:block" />
            <span className="pointer-events-none absolute right-8 top-8 motion-safe:animate-float">
              <Sparkle className="h-5 w-5 text-sand" delay={0.3} />
            </span>
            <span
              className="pointer-events-none absolute right-28 top-20 motion-safe:animate-float"
              style={{ animationDelay: "1.6s" }}
            >
              <Sparkle className="h-3 w-3 text-mist" delay={1.4} />
            </span>
            <span
              className="pointer-events-none absolute bottom-10 left-[46%] hidden motion-safe:animate-float md:block"
              style={{ animationDelay: "0.8s" }}
            >
              <Sparkle className="h-2.5 w-2.5 text-sand/70" delay={2} />
            </span>
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-xl">
                <h2 className="text-[24px] font-extrabold tracking-[-0.025em] text-white sm:text-[30px]">
                  Siap memetakan suara pengguna secara objektif?
                </h2>
                <p className="mt-2 text-[15px] leading-relaxed text-mist">
                  Unggah CSV atau Excel pertama Anda, tinjau aspek yang ditemukan, lalu ekspor
                  dashboard sentimen lengkap dalam hitungan detik.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/analyses/new"
                  className="relative inline-flex h-[48px] items-center justify-center gap-2 overflow-hidden rounded-full bg-sand px-7 text-[15px] font-semibold text-navy shadow-[0_10px_24px_-12px_rgba(215,192,170,0.9)] transition-[background-color,transform,box-shadow] duration-200 before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1/3 before:-translate-x-[150%] before:skew-x-[-20deg] before:bg-white/60 before:transition-transform before:duration-700 hover:bg-cream hover:shadow-[0_14px_30px_-12px_rgba(215,192,170,1)] motion-safe:hover:-translate-y-0.5 motion-safe:hover:before:translate-x-[380%]"
                >
                  <span className="relative">Start New Analysis</span>
                  <ArrowRight className="relative h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/workspace"
                  className="inline-flex h-[48px] items-center justify-center rounded-full bg-white/10 px-6 text-[15px] font-semibold text-white transition-[background-color,transform] duration-200 hover:bg-white/20 motion-safe:hover:-translate-y-0.5"
                >
                  Open Workspace
                </Link>
              </div>
              <CircleBadge
                text="Unggah · Tinjau · Ekspor · "
                size={96}
                className="hidden shrink-0 text-sand lg:inline-flex"
              >
                <Sparkle className="h-6 w-6 text-mist" />
              </CircleBadge>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
