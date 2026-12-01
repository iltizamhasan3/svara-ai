import { useState } from "react";
import { Link } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderOpen,
  GitMerge,
  Layers,
  Sliders,
} from "lucide-react";
import { APPLE_EASE, APPLE_SPRING, Reveal, StaggerItem, StaggerList } from "../lib/motion";

const LIVE_SAMPLES = [
  {
    id: "puskesmas",
    domain: "Healthcare",
    source: "01_puskesmas_kesehatan_35rows.csv",
    raw: "Dokternya ramah dan jelasin keluhan dengan sabar, tapi antrean pendaftaran pagi lama banget.",
    clauses: [
      {
        text: "Dokternya ramah dan jelasin keluhan dengan sabar",
        aspect: "Pelayanan Dokter & Perawat",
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
    domain: "Digital Banking",
    source: "04_bank_digital_fintech_80rows.csv",
    raw: "Transfer antar bank gratis dan masuk real time, cuma kode OTP SMS sering telat masuk lebih dari 3 menit.",
    clauses: [
      {
        text: "Transfer antar bank gratis dan masuk real time",
        aspect: "Transfer & QRIS",
        sentiment: "Positive",
        tone: "positive" as const,
        confidence: 95,
      },
      {
        text: "kode OTP SMS sering telat masuk lebih dari 3 menit",
        aspect: "Login, OTP & Keamanan",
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
    clauses: [
      {
        text: "Tap kartu di gate masuk super cepat",
        aspect: "E-Ticketing & Gate",
        sentiment: "Positive",
        tone: "positive" as const,
        confidence: 94,
      },
      {
        text: "AC di gerbong tengah hari ini cuma keluar angin panas",
        aspect: "Kenyamanan & AC",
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
    headline: "Siap membaca file CSV dan Excel tanpa perlu dirapikan manual",
    summary:
      "Parser Go otomatis mengenali UTF-8 BOM, fallback Latin-1, pemisah koma, titik koma, maupun tab, serta mendeteksi kolom teks ulasan dan tanggal sebelum analisis dijalankan.",
    highlights: [
      "Mendukung file .csv dan .xlsx hingga 25 MB",
      "Auto-detect delimiter dan kolom teks feedback",
      "6 unseen test datasets lintas domain siap coba langsung",
    ],
  },
  {
    step: "02",
    title: "Aspect Discovery",
    icon: Layers,
    headline: "Pemecahan klausa kontras dan ekstraksi topik lintas domain",
    summary:
      "Ulasan panjang dipecah di kata hubung kontras (tapi, namun, hanya saja, sayangnya), di-encode dengan Multilingual MiniLM ONNX (384-dim), lalu dikelompokkan dengan PCA + HDBSCAN / Agglomerative Cosine dan c-TF-IDF.",
    highlights: [
      "Domain-agnostic: berlaku untuk app, hotel, kampus, fintech, hingga logistik",
      "Normalisasi 150+ slang kolokial Indonesia sebelum inferensi",
      "Progres live dikirim bertahap lewat Server-Sent Events (SSE)",
    ],
  },
  {
    step: "03",
    title: "Aspect Review",
    icon: GitMerge,
    headline: "Human-in-the-Loop checkpoint sebelum skor sentimen dihitung",
    summary:
      "Analis dapat menyetujui atau menyisihkan topik kandidat, mengganti nama dan keywords, menggabungkan dua atau lebih aspek serupa, maupun menambahkan aspek manual sesuai konteks evaluasi.",
    highlights: [
      "Rename aspek & edit keywords untuk membimbing pemetaan semantik",
      "Merge beberapa topik tumpang tindih dalam dua klik",
      "Tambah aspek manual tanpa perlu training ulang model",
    ],
  },
  {
    step: "04",
    title: "IndoBERT Ensemble",
    icon: Sliders,
    headline: "Ensemble IndoBERT + IndoBERTweet dengan High-Precision Neutral Gate",
    summary:
      "Setiap klausa dipetakan ulang ke aspek terkonfirmasi lalu dinilai dengan ensemble terkalibrasi (0.65 IndoBERT + 0.35 IndoBERTweet, temperature-scaled logit blending) plus neutral gate agar keluhan implisit tidak tenggelam di kelas netral.",
    highlights: [
      "0.8933 Human Mean Macro-F1 lintas SmSA, HoASA, dan PRDECT-ID",
      "High-Precision Neutral Gate mencegah keluhan ambigu masuk netral",
      "Skor probabilitas Positive, Neutral, dan Negative per klausa",
    ],
  },
  {
    step: "05",
    title: "Dashboard & Export",
    icon: Database,
    headline: "Visualisasi per aspek, Executive Overview, dan ekspor CSV/XLSX",
    summary:
      "Telusuri distribusi sentimen tiap aspek, daftar keluhan negatif teratas, Aspect Explorer yang bisa difilter per kata kunci, perbandingan lintas sesi di Executive Overview, dan ekspor langsung ke CSV atau Excel 2 sheet.",
    highlights: [
      "Paritas angka 100% antara Dashboard, CSV, dan XLSX",
      "Bandingkan performa sentimen antar sesi di Workspace Executive",
      "Riwayat sesi tersimpan rapi dan dapat dibuka kembali kapan saja",
    ],
  },
];

export function LandingPage() {
  const [activeSampleId, setActiveSampleId] = useState(LIVE_SAMPLES[0].id);
  const [activeStageIdx, setActiveStageIdx] = useState(0);

  const activeSample =
    LIVE_SAMPLES.find((s) => s.id === activeSampleId) ?? LIVE_SAMPLES[0];
  const activeStage = PIPELINE_STAGES[activeStageIdx];
  const StageIcon = activeStage.icon;

  return (
    <div>
      <section className="mx-auto max-w-[1160px] px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: APPLE_EASE }}
            className="space-y-6 lg:col-span-6"
          >
            <h1 className="text-[36px] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#111827] sm:text-[48px]">
              Ubah ribuan ulasan mentah menjadi keputusan per aspek.
            </h1>

            <p className="max-w-[540px] text-[16px] leading-[1.65] text-[#4B5563] sm:text-[17px]">
              SVARA AI memetakan feedback CSV dan Excel berbahasa Indonesia dari domain apa pun,
              memberi kontrol Human-in-the-Loop Aspect Review, lalu menilai sentimen secara akurat
              dengan ensemble IndoBERT dan IndoBERTweet berbasis ONNX Runtime.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/analyses/new"
                className="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#2F5BEA] px-5 text-[15px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#2347B8] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
              >
                <span>Start New Analysis</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/workspace"
                className="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] border border-[#D1D5DB] bg-white px-5 text-[15px] font-semibold text-[#111827] transition-[background-color,border-color,transform] duration-150 hover:border-[#9CA3AF] hover:bg-[#F9FAFB] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
              >
                <span>Open Workspace</span>
              </Link>
              <Link
                to="/docs"
                className="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] px-3 text-[14px] font-semibold text-[#4B5563] transition-colors hover:text-[#111827]"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Docs</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-[13px] text-[#5B6573]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#1F7A4D]" aria-hidden="true" />
                Domain-agnostic Aspect Discovery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#1F7A4D]" aria-hidden="true" />
                0.8933 Human Mean Macro-F1
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.08, ease: APPLE_EASE }}
            className="lg:col-span-6"
          >
            <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-5 shadow-[0_2px_6px_rgba(17,24,39,0.03),0_18px_44px_rgba(17,24,39,0.06)] sm:p-6">
              <div className="mb-4">
                <div className="text-[13px] font-bold text-[#111827]">
                  Live Clause &amp; Sentiment Preview
                </div>
                <div className="text-[12px] text-[#636D7C]">
                  Pilih domain untuk melihat cara SVARA AI memecah ulasan kontras menjadi sentimen
                  per aspek
                </div>
              </div>

              <Tabs.Root value={activeSampleId} onValueChange={setActiveSampleId}>
                <Tabs.List
                  aria-label="Sample feedback domains"
                  className="mb-4 grid grid-cols-3 gap-1 rounded-[12px] bg-[#F4F5F8] p-1"
                >
                  {LIVE_SAMPLES.map((sample) => {
                    const isSelected = sample.id === activeSampleId;
                    return (
                      <Tabs.Trigger
                        key={sample.id}
                        value={sample.id}
                        className={`relative min-h-[40px] rounded-[9px] px-2.5 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] sm:text-[13px] ${
                          isSelected ? "text-[#111827]" : "text-[#5B6573] hover:text-[#111827]"
                        }`}
                      >
                        {isSelected ? (
                          <motion.span
                            layoutId="hero-sample-pill"
                            transition={APPLE_SPRING}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-[9px] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.08)]"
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
                    transition={{ duration: 0.28, ease: APPLE_EASE }}
                    className="space-y-4"
                  >
                    <div className="rounded-[12px] border border-[#E5E7EB] bg-[#F9FAFB] p-4">
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-[#636D7C]">
                        <span>Raw spreadsheet feedback</span>
                        <span className="font-mono">{activeSample.source}</span>
                      </div>
                      <p className="text-[14px] leading-relaxed text-[#111827]">
                        &ldquo;{activeSample.raw}&rdquo;
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {activeSample.clauses.map((clause, idx) => (
                        <div
                          key={clause.aspect}
                          className="rounded-[12px] border border-[#E5E7EB] bg-white p-3.5"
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
                          <p className="mt-1.5 text-[13px] text-[#4B5563]">
                            &ldquo;{clause.text}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </Tabs.Root>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="border-y border-[#E5E7EB] bg-[#F4F5F8] py-16 sm:py-24">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <Reveal className="max-w-2xl">
            <h2 className="text-[26px] font-extrabold tracking-[-0.025em] text-[#111827] sm:text-[34px]">
              Five transparent stages from spreadsheet to insight.
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
              Setiap tahap dapat ditinjau mulai dari pratinjau kolom, review aspek, hingga
              distribusi probabilitas per klausa.
            </p>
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
                    className={`relative flex min-h-[52px] shrink-0 items-center gap-3 rounded-[12px] px-4 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] lg:w-full ${
                      isActive
                        ? "text-[#111827]"
                        : "text-[#5B6573] hover:bg-white/60 hover:text-[#111827]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="pipeline-stage-pill"
                        transition={APPLE_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[12px] border border-[#E5E7EB] bg-white shadow-[0_2px_10px_rgba(17,24,39,0.05)]"
                      />
                    ) : null}
                    <span className="relative z-10 font-mono text-[12px] font-semibold text-[#2F5BEA]">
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
                  transition={{ duration: 0.3, ease: APPLE_EASE }}
                  className="rounded-[18px] border border-[#E5E7EB] bg-white p-6 sm:p-8"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF3FE] text-[#2F5BEA]">
                      <StageIcon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[13px] font-semibold text-[#5B6573]">
                      Stage {activeStage.step} / 05
                    </span>
                  </div>
                  <h3 className="mt-4 text-[22px] font-bold text-[#111827]">
                    {activeStage.headline}
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
                    {activeStage.summary}
                  </p>
                  <ul className="mt-5 space-y-2.5 border-t border-[#E5E7EB] pt-5">
                    {activeStage.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-[14px] text-[#111827]"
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

      <section className="bg-[#111827] py-16 text-white sm:py-24">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
            <Reveal className="lg:col-span-7">
              <h2 className="text-[26px] font-extrabold tracking-[-0.025em] text-white sm:text-[36px]">
                Benchmarked across real Indonesian domains.
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#D1D5DB]">
                Ensemble terkalibrasi (0.65 IndoBERT + 0.35 IndoBERTweet) dengan High-Precision
                Neutral Gate dievaluasi pada benchmark berlabel manusia SmSA, HoASA Hotel, dan
                PRDECT-ID E-Commerce.
              </p>
            </Reveal>
            <Reveal className="lg:col-span-5 lg:text-right">
              <Link
                to="/docs#evaluasi"
                className="inline-flex h-[44px] items-center gap-2 rounded-[10px] border border-white/20 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                <span>View Full Benchmarks</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Reveal>
          </div>

          <StaggerList className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                value: "0.8933",
                label: "Human Mean Macro-F1",
                detail: "Rata-rata SmSA (0.9002), PRDECT-ID (0.9595), dan HoASA (0.8201)",
              },
              {
                value: "95.95%",
                label: "PRDECT-ID Macro-F1",
                detail: "Klasifikasi ulasan produk e-commerce Indonesia lintas kategori",
              },
              {
                value: "82.01%",
                label: "HoASA Hotel Macro-F1",
                detail: "Naik dari 80.53% berkat High-Precision Neutral Gate pada keluhan implisit",
              },
              {
                value: "35.5 MB",
                label: "API + Web Container",
                detail: "Binary Go statis + embedded React SPA; ML ONNX berjalan tanpa PyTorch",
              },
            ].map((stat) => (
              <StaggerItem key={stat.label}>
                <div className="h-full rounded-[16px] border border-white/12 bg-white/[0.04] p-5">
                  <div className="font-mono text-[30px] font-bold tracking-tight text-white tabular-nums">
                    {stat.value}
                  </div>
                  <div className="mt-1 text-[14px] font-semibold text-white">{stat.label}</div>
                  <p className="mt-2 text-[13px] leading-relaxed text-[#D1D5DB]">{stat.detail}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerList>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Reveal className="flex flex-col justify-between rounded-[18px] border border-[#E5E7EB] bg-white p-6 sm:p-8">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF3FE] text-[#2F5BEA]">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-[22px] font-bold text-[#111827]">
                Executive Overview &amp; Export-Ready Reports
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
                Bandingkan distribusi sentimen antar sesi di Workspace Executive, telusuri keluhan
                negatif teratas per aspek, lalu unduh laporan lengkap dalam format CSV (UTF-8 BOM)
                atau Excel XLSX 2 sheet.
              </p>
            </div>
            <div className="mt-6">
              <Link
                to="/workspace"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-[#2F5BEA] hover:text-[#2347B8] hover:underline"
              >
                <span>Explore Workspace</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>

          <Reveal
            delay={0.06}
            className="flex flex-col justify-between rounded-[18px] border border-[#E5E7EB] bg-white p-6 sm:p-8"
          >
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#E3F4EA] text-[#14633B]">
                <FolderOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-[22px] font-bold text-[#111827]">
                Test Immediately with 6 Unseen Datasets
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
                Coba langsung dengan 6 dataset CSV dari domain berbeda (Puskesmas, Transportasi,
                Kampus, Bank Digital, Wisata Alam, dan Logistik ber-delimiter titik koma) yang
                belum pernah dipakai untuk training model.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/analyses/new"
                className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#2F5BEA] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#2347B8]"
              >
                <span>Start New Analysis</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/docs"
                className="inline-flex h-[44px] items-center justify-center rounded-[10px] border border-[#D1D5DB] bg-white px-4 text-[14px] font-semibold text-[#111827] transition-colors hover:bg-[#F9FAFB]"
              >
                Read Docs
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
