import { useState } from "react";
import { Link } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  GitMerge,
  Layers,
  Sliders,
} from "lucide-react";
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

const STAGE2_TOPICS = [
  { name: "Menu & Bersih", pct: 24, color: "#14181F" },
  { name: "Sambal & Kematangan", pct: 18, color: "#2F5BEA" },
  { name: "Pelayanan & Pesanan", pct: 16, color: "#1F7A4D" },
  { name: "Makanan & Harga", pct: 14, color: "#2347B8" },
  { name: "Meja & Rapat", pct: 10, color: "#535B68" },
  { name: "Parkir & Area", pct: 8, color: "#B3361F" },
  { name: "AC & Lantai", pct: 7, color: "#636D7C" },
];

const UNSEEN_DOMAINS = [
  { name: "Puskesmas", domain: "Healthcare", rows: "35 rows" },
  { name: "KRL & Bus Kota", domain: "Public Transit", rows: "50 rows" },
  { name: "SIAKAD Kampus", domain: "Higher Ed", rows: "65 rows" },
  { name: "Bank Digital", domain: "Fintech", rows: "80 rows" },
  { name: "Wisata Alam", domain: "Tourism", rows: "45 rows" },
  { name: "Ekspedisi Kurir", domain: "Logistics (;)", rows: "95 rows" },
];

function StageVisualPreview({ step }: { step: string }) {
  if (step === "01") {
    return (
      <div className="mt-5 rounded-[12px] border border-[#E2E0D8] bg-[#F5F4F0] p-4">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#535B68]">
          <span>Auto-Detected Schema</span>
          <span className="font-mono">UTF-8 · delimiter &quot;,&quot;</span>
        </div>
        <div className="grid grid-cols-3 gap-2 font-mono text-[12px]">
          <div className="rounded-[8px] border border-[#E2E0D8] bg-white px-2.5 py-2 text-[#535B68]">
            id
          </div>
          <div className="rounded-[8px] border border-[#E2E0D8] bg-white px-2.5 py-2 text-[#535B68]">
            tanggal (date)
          </div>
          <div className="rounded-[8px] border border-[#2F5BEA] bg-[#EEF3FE] px-2.5 py-2 font-semibold text-[#2347B8]">
            feedback (text)
          </div>
        </div>
      </div>
    );
  }
  if (step === "02") {
    return (
      <div className="mt-5 rounded-[12px] border border-[#E2E0D8] bg-[#F5F4F0] p-4">
        <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#535B68]">
          <span>Discovered Topic Balance (demo_restoran.csv)</span>
          <span className="font-mono">{STAGE2_TOPICS.length} aspects · 97% mapped</span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#DEDBD2]">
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
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E0D8] bg-white px-2.5 py-0.5 text-[#14181F]"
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
      <div className="mt-5 rounded-[12px] border border-[#E2E0D8] bg-[#F5F4F0] p-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#535B68]">
          Human-in-the-Loop Controls
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="rounded-[8px] border border-[#2F5BEA] bg-[#EEF3FE] px-2.5 py-1 font-semibold text-[#2347B8]">
            Menu &amp; Promo
          </span>
          <span className="font-mono text-[#535B68]">+</span>
          <span className="rounded-[8px] border border-[#2F5BEA] bg-[#EEF3FE] px-2.5 py-1 font-semibold text-[#2347B8]">
            Makanan &amp; Rasa
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-[#535B68]" aria-hidden="true" />
          <span className="rounded-[8px] bg-[#14181F] px-2.5 py-1 font-semibold text-white">
            Makanan &amp; Menu (Merged)
          </span>
        </div>
      </div>
    );
  }
  if (step === "04") {
    return (
      <div className="mt-5 space-y-2 rounded-[12px] border border-[#E2E0D8] bg-[#F5F4F0] p-4">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#535B68]">
          <span>Calibrated Ensemble Probabilities</span>
          <span className="font-mono text-[#9A2B16]">Neutral Gate Active</span>
        </div>
        {[
          { label: "Negative", pct: 86, color: "bg-[#B3361F]" },
          { label: "Neutral", pct: 11, color: "bg-[#636D7C]" },
          { label: "Positive", pct: 3, color: "bg-[#1F7A4D]" },
        ].map((row) => (
          <div key={row.label} className="grid grid-cols-12 items-center gap-2 text-[12px]">
            <span className="col-span-3 font-medium text-[#14181F]">{row.label}</span>
            <div className="col-span-7 h-2 overflow-hidden rounded-full bg-[#E2E0D8]">
              <div style={{ width: `${row.pct}%` }} className={`h-full ${row.color}`} />
            </div>
            <span className="col-span-2 text-right font-mono font-semibold text-[#14181F] tabular-nums">
              {row.pct}%
            </span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="mt-5 rounded-[12px] border border-[#E2E0D8] bg-[#F5F4F0] p-4">
      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#535B68]">
        <span>Export-Ready Outputs</span>
        <span className="font-mono">100% Dashboard Parity</span>
      </div>
      <div className="flex flex-wrap gap-2 text-[12px] font-semibold">
        <span className="rounded-[8px] border border-[#E2E0D8] bg-white px-3 py-1.5 text-[#14181F]">
          CSV (UTF-8 BOM)
        </span>
        <span className="rounded-[8px] bg-[#2F5BEA] px-3 py-1.5 text-white">
          Excel XLSX (Summary + Units)
        </span>
        <span className="rounded-[8px] border border-[#E2E0D8] bg-white px-3 py-1.5 text-[#14181F]">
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

  return (
    <div>
      {/* Section 1: Editorial Split Hero (Hick's Law + Fitts's Law + Von Restorff Effect) */}
      <section className="mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: APPLE_EASE }}
            className="space-y-6 lg:col-span-6"
          >
            <h1 className="text-[38px] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#14181F] sm:text-[52px]">
              Ubah ribuan ulasan mentah menjadi keputusan per aspek.
            </h1>

            <p className="max-w-[520px] text-[16px] leading-[1.65] text-[#454D59] sm:text-[17px]">
              SVARA AI mengekstrak topik secara otomatis dari dataset CSV dan Excel berbahasa
              Indonesia lintas domain, memberi kendali Human-in-the-Loop Aspect Review, lalu menilai
              sentimen dengan ensemble IndoBERT berbasis ONNX Runtime.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/analyses/new"
                className="inline-flex h-[50px] items-center justify-center gap-2 rounded-[12px] bg-[#2F5BEA] px-6 text-[15px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#2347B8] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
              >
                <span>Start New Analysis</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/workspace"
                className="inline-flex h-[50px] items-center justify-center rounded-[12px] border border-[#D4D1C7] bg-white px-5 text-[15px] font-semibold text-[#14181F] transition-[background-color,border-color,transform] duration-150 hover:border-[#14181F] hover:bg-[#FAF9F6] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
              >
                Open Workspace
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#E2E0D8] pt-5 text-[13px] font-medium text-[#535B68]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#1F7A4D]" aria-hidden="true" />
                Hybrid Aspect Discovery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#1F7A4D]" aria-hidden="true" />
                0.8994 Human Mean Macro-F1
              </span>
            </div>
          </motion.div>

          {/* Dark-chrome interactive inspector preview */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: APPLE_EASE }}
            className="lg:col-span-6"
          >
            <div className="overflow-hidden rounded-[20px] border border-[#D4D1C7] bg-white shadow-[0_20px_50px_rgba(20,24,31,0.10)]">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#14181F] px-5 py-3.5 text-white">
                <div className="text-[13px] font-bold tracking-tight">
                  Aspect &amp; Sentiment Inspector
                </div>
                <div className="font-mono text-[11px] text-[#D1D5DB]">{activeSample.source}</div>
              </div>

              <div className="p-5 sm:p-6">
                <Tabs.Root value={activeSampleId} onValueChange={setActiveSampleId}>
                  <Tabs.List
                    aria-label="Sample feedback domains"
                    className="mb-4 grid grid-cols-2 gap-1 rounded-[12px] bg-[#F5F4F0] p-1 sm:grid-cols-4"
                  >
                    {LIVE_SAMPLES.map((sample) => {
                      const isSelected = sample.id === activeSampleId;
                      return (
                        <Tabs.Trigger
                          key={sample.id}
                          value={sample.id}
                          className={`relative min-h-[38px] rounded-[9px] px-2 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                            isSelected ? "text-[#14181F]" : "text-[#535B68] hover:text-[#14181F]"
                          }`}
                        >
                          {isSelected ? (
                            <motion.span
                              layoutId="hero-sample-pill"
                              transition={APPLE_SPRING}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-[9px] bg-white shadow-[0_1px_3px_rgba(20,24,31,0.08)]"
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
                      <div className="rounded-[12px] border border-[#E2E0D8] bg-[#FAF9F6] p-4">
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#535B68]">
                          Raw Feedback Row
                        </div>
                        <p className="text-[14px] leading-relaxed text-[#14181F]">
                          &ldquo;{activeSample.raw}&rdquo;
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        {activeSample.clauses.map((clause, idx) => (
                          <div
                            key={clause.aspect}
                            className="rounded-[12px] border border-[#E2E0D8] bg-white p-3.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[12px] font-bold text-[#2F5BEA]">
                                Clause {idx + 1} · {clause.aspect}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold tabular-nums ${
                                  clause.tone === "positive"
                                    ? "bg-[#E3F4EA] text-[#14633B]"
                                    : "bg-[#FBE7E3] text-[#9A2B16]"
                                }`}
                              >
                                {clause.sentiment} · {clause.confidence}%
                              </span>
                            </div>
                            <p className="mt-1.5 text-[13px] text-[#454D59]">
                              &ldquo;{clause.text}&rdquo;
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="border-t border-[#E2E0D8] pt-3">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#535B68]">
                          <span>Clause Polarity Split</span>
                          <span className="font-mono tabular-nums">
                            {activeSample.polarity.positive}% Positive ·{" "}
                            {activeSample.polarity.negative}% Negative
                          </span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
                          <div
                            style={{ width: `${activeSample.polarity.positive}%` }}
                            className="bg-[#1F7A4D]"
                          />
                          <div
                            style={{ width: `${activeSample.polarity.negative}%` }}
                            className="bg-[#B3361F]"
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
      <section className="border-y border-[#E2E0D8] bg-white py-16 sm:py-24">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <Reveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <h2 className="text-[28px] font-extrabold tracking-[-0.03em] text-[#14181F] sm:text-[36px]">
                Five transparent stages from spreadsheet to decision.
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#535B68]">
                Klik setiap tahap untuk melihat bagaimana data mentah diolah hingga menjadi prioritas
                perbaikan per aspek.
              </p>
            </div>
            <Link
              to="/docs"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-[#2F5BEA] hover:text-[#2347B8] hover:underline"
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
                    className={`relative flex min-h-[54px] shrink-0 items-center gap-3 rounded-[12px] px-4 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] lg:w-full ${
                      isActive
                        ? "text-white"
                        : "text-[#535B68] hover:bg-[#F5F4F0] hover:text-[#14181F]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="pipeline-stage-pill"
                        transition={APPLE_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[12px] bg-[#14181F]"
                      />
                    ) : null}
                    <span
                      className={`relative z-10 font-mono text-[12px] font-semibold ${
                        isActive ? "text-[#93B4FF]" : "text-[#2F5BEA]"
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
                  className="rounded-[18px] border border-[#E2E0D8] bg-[#FAF9F6] p-6 sm:p-8"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#14181F] text-white">
                      <StageIcon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[13px] font-semibold text-[#535B68]">
                      Stage {activeStage.step} / 05
                    </span>
                  </div>
                  <h3 className="mt-4 text-[22px] font-bold text-[#14181F]">
                    {activeStage.headline}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#454D59]">
                    {activeStage.summary}
                  </p>

                  <StageVisualPreview step={activeStage.step} />

                  <ul className="mt-5 space-y-2 border-t border-[#E2E0D8] pt-5">
                    {activeStage.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-[14px] text-[#14181F]"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#1F7A4D]"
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

      {/* Section 3: Full-Bleed Obsidian Ink Benchmark Band (Asymmetric Editorial Contrast) */}
      <section className="bg-[#14181F] py-16 text-white sm:py-24">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
            <Reveal className="space-y-4 lg:col-span-5">
              <div className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#93B4FF]">
                Verified Cross-Domain Benchmarks
              </div>
              <div className="font-mono text-[56px] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[64px]">
                0.8994
              </div>
              <div className="text-[18px] font-bold text-white">Human Mean Macro-F1</div>
              <p className="text-[14px] leading-relaxed text-[#D1D5DB]">
                Rata-rata skor evaluasi ensemble INT8 terkalibrasi (0.55 IndoBERT-Large + 0.45 IndoBERT)
                dengan High-Precision Neutral Gate pada tiga benchmark berlabel manusia.
              </p>
              <div className="pt-2">
                <Link
                  to="/docs#evaluasi"
                  className="inline-flex h-[44px] items-center gap-2 rounded-[10px] border border-white/20 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <span>Inspect Full Methodology</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </Reveal>

            <Reveal delay={0.06} className="space-y-5 lg:col-span-7">
              <div className="space-y-4 rounded-[18px] border border-white/12 bg-white/[0.04] p-6">
                {BENCHMARK_BARS.map((bar) => (
                  <div key={bar.name} className="space-y-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-bold text-white">{bar.name}</span>
                      <span className="font-mono text-[16px] font-bold text-[#93B4FF] tabular-nums">
                        {bar.score.toFixed(2)}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        style={{ width: `${bar.score}%` }}
                        className="h-full rounded-full bg-[#2F5BEA]"
                      />
                    </div>
                    <p className="text-[12px] text-[#D1D5DB]">{bar.note}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 divide-x divide-white/12 rounded-[14px] border border-white/12 bg-white/[0.03] text-center">
                <div className="px-3 py-4">
                  <div className="font-mono text-[20px] font-bold text-white tabular-nums">
                    35.5 MB
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#D1D5DB]">API + Web Image</div>
                </div>
                <div className="px-3 py-4">
                  <div className="font-mono text-[20px] font-bold text-white tabular-nums">
                    0 PyTorch
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#D1D5DB]">ONNX Runtime CPU</div>
                </div>
                <div className="px-3 py-4">
                  <div className="font-mono text-[20px] font-bold text-white tabular-nums">
                    2 Containers
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#D1D5DB]">Go + Python FastAPI</div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Section 4: 6-Domain Unseen Quick-Jump Strip + Peak-End Closing CTA */}
      <section className="mx-auto max-w-[1160px] px-4 py-16 sm:px-6 sm:py-24">
        <Reveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-[26px] font-extrabold tracking-[-0.025em] text-[#14181F] sm:text-[32px]">
              Try 6 unseen Indonesian datasets immediately.
            </h2>
            <p className="mt-1.5 text-[15px] text-[#535B68]">
              Tidak pernah dipakai untuk training model. Unduh lalu drag-and-drop ke halaman New
              Analysis untuk menguji ekstraksi aspek lintas domain.
            </p>
          </div>
        </Reveal>

        <StaggerList className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {UNSEEN_DOMAINS.map((item) => (
            <StaggerItem key={item.name}>
              <Link
                to="/analyses/new"
                className="group flex h-full flex-col justify-between rounded-[14px] border border-[#E2E0D8] bg-white p-4 transition-colors hover:border-[#14181F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
              >
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#535B68]">
                    {item.domain}
                  </div>
                  <div className="mt-1 text-[14px] font-bold text-[#14181F] group-hover:text-[#2F5BEA]">
                    {item.name}
                  </div>
                </div>
                <div className="mt-3 font-mono text-[12px] font-medium text-[#535B68] tabular-nums">
                  {item.rows}
                </div>
              </Link>
            </StaggerItem>
          ))}
        </StaggerList>

        {/* Peak-End Rule: High-contrast decisive closing CTA */}
        <Reveal className="mt-12 overflow-hidden rounded-[20px] bg-[#14181F] p-7 text-white sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-[24px] font-extrabold tracking-[-0.025em] text-white sm:text-[30px]">
                Siap memetakan suara pengguna secara objektif?
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#D1D5DB]">
                Unggah CSV atau Excel pertama Anda, tinjau aspek yang ditemukan, lalu ekspor
                dashboard sentimen lengkap dalam hitungan detik.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/analyses/new"
                className="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#2F5BEA] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#2347B8]"
              >
                <span>Start New Analysis</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/workspace"
                className="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-white/20 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                Open Workspace
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
