import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import * as Accordion from "@radix-ui/react-accordion";
import { motion } from "motion/react";
import { Check, ChevronDown, Copy, Download, Lightbulb } from "lucide-react";
import { Card } from "../components/ui";
import { Sparkle, WaveDivider } from "../components/decor";
import { getTestDatasetDownloadUrl, getTestDatasets } from "../lib/api";
import { formatNumber } from "../lib/format";
import { APPLE_SPRING, PageTransition } from "../lib/motion";
import type { TestDatasetInfo } from "../lib/types";

const TOC_ITEMS = [
  { id: "mulai-cepat", label: "Mulai Cepat & Docker" },
  { id: "dataset-uji", label: "Format CSV & 6 Dataset Uji" },
  { id: "alur-kerja", label: "Alur 5 Tahap ABSA" },
  { id: "evaluasi", label: "Evaluasi Lintas Domain" },
  { id: "api-faq", label: "Referensi API & FAQ" },
];

const BENCHMARK_ROWS = [
  {
    name: "baseline_indobert (mdhugol)",
    smsa: "0.9057 (90.7%)",
    hoasa: "0.8053 (82.5%)",
    prdect: "0.9255 (89.0%)",
    igar: "0.5879 (59.3%)",
    mean: "0.8788",
    selected: false,
  },
  {
    name: "indobertweet (Aardiiiiy)",
    smsa: "0.7422 (74.3%)",
    hoasa: "0.6232 (64.3%)",
    prdect: "0.9270 (87.0%)",
    igar: "0.5570 (57.3%)",
    mean: "0.7641",
    selected: false,
  },
  {
    name: "finetuned_indobert (ditolak A/B gate)",
    smsa: "0.8999 (90.0%)",
    hoasa: "0.5402 (80.2%)",
    prdect: "0.9184 (89.0%)",
    igar: "0.5109 (53.7%)",
    mean: "0.7862",
    selected: false,
  },
  {
    name: "baseline_ensemble_prob (0.60 / 0.40)",
    smsa: "0.9123 (91.3%)",
    hoasa: "0.8069 (81.8%)",
    prdect: "0.9397 (91.0%)",
    igar: "0.5946 (60.3%)",
    mean: "0.8863",
    selected: false,
  },
  {
    name: "baseline_ensemble_logit_temp_0.65 + Neutral Gate (FP32 v3)",
    smsa: "0.9112 (91.3%)",
    hoasa: "0.8172 (85.7%)",
    prdect: "0.9559 (94.0%)",
    igar: "0.5428 (57.3%)",
    mean: "0.8948",
    selected: false,
  },
  {
    name: "int8_indobert_large_0.55_indobert_0.45 + Neutral Gate (Aktif v4 INT8)",
    smsa: "0.9125",
    hoasa: "0.8244",
    prdect: "0.9613",
    igar: "0.5655",
    mean: "0.8994",
    selected: true,
  },
];

const FAQ_ITEMS = [
  {
    id: "messy-csv",
    q: "Bagaimana jika file CSV saya berantakan atau memakai pemisah titik koma (;)?",
    a: "Parser Go di services/api/internal/parser otomatis mendeteksi UTF-8 BOM, melakukan fallback ke Latin-1/Windows-1252, mengenali pemisah koma (,), titik koma (;), tab, maupun pipa (|), serta mengaktifkan LazyQuotes agar baris dengan tanda kutip tidak rapi tidak menggagalkan unggahan. Kamu bisa mengujinya langsung memakai file 06_logistik_ekspedisi_95rows.csv.",
  },
  {
    id: "igar-sealed",
    q: "Mengapa akurasi pada IGAR berbeda dengan SmSA, HoASA, dan PRDECT-ID?",
    a: "Dataset IGAR berstatus sealed (tidak pernah dipakai untuk training maupun kalibrasi) dan labelnya berasal dari proxy rating bintang 1 sampai 5. Ulasan bintang 3 sering berisi pujian sekaligus keluhan sehingga label tunggalnya ambigu dibanding dataset berlabel manusia seperti SmSA (Macro-F1 0.9125).",
  },
  {
    id: "ram-usage",
    q: "Berapa konsumsi RAM saat dijalankan penuh di Docker lokal?",
    a: "Kontainer svara-app memakai sekitar 5 MiB (idle) hingga 15 MiB (pasca-inferensi), sementara svara-ml dengan 3 model ONNX v4 INT8 memakai sekitar 1.09 GiB Peak RSS tanpa PyTorch, sehingga cukup ringan untuk VPS 2 GB RAM (+ swap).",
  },
  {
    id: "data-location",
    q: "Di mana data sesi analisis disimpan dan bagaimana cara menghapusnya?",
    a: "Seluruh sesi, klausa, aspek, dan prediksi tersimpan di file SQLite lokal data/storage/svara.db. Kamu bisa menghapus sesi satu per satu lewat tombol Hapus di Workspace/Riwayat, atau menghapus file svara.db saat kontainer dimatikan.",
  },
];

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-[22px] bg-navy text-[13px] text-cream-soft shadow-lift">
      <div className="flex items-center justify-between gap-3 bg-white/[0.06] py-2 pl-4 pr-2">
        <div aria-hidden="true" className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sentiment-neg/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-sand" />
          <span className="h-2.5 w-2.5 rounded-full bg-sentiment-pos" />
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Salin perintah"
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[12px] font-medium text-white transition-[background-color,transform] duration-200 hover:bg-white/20 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mist"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-sentiment-posBg" aria-hidden="true" />
              <span>Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salin</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-5 font-mono leading-relaxed">{code}</pre>
    </div>
  );
}

const TOC_IDS = TOC_ITEMS.map((item) => item.id);

// Menandai section yang sedang dibaca untuk daftar isi (state tampilan baru).
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-90px 0px -60% 0px" }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids]);

  return active;
}

function SectionHeading({ number, children }: { number: number; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-[21px] font-bold text-ink-primary sm:text-[23px]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy font-mono text-[14px] font-semibold text-sand shadow-soft">
        {number}
      </span>
      <span>{children}</span>
    </h2>
  );
}

function Note({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex gap-3 rounded-[22px] bg-mist-soft p-4 sm:p-5 ${className}`}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sky-deep shadow-soft">
        <Lightbulb className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 text-[14px] leading-relaxed text-ink-secondary [overflow-wrap:anywhere]">
        <div className="text-[11px] font-bold uppercase tracking-wide text-sky-deep">Catatan</div>
        <p className="mt-1">{children}</p>
      </div>
    </div>
  );
}

const CODE = "rounded-[6px] bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary";
const CODE_IN_NOTE = "rounded-[6px] bg-white px-1.5 py-0.5 text-[13px] text-ink-primary";
const SOFT_CARD = "min-w-0 rounded-[22px] bg-white p-5 text-[14px] leading-relaxed text-ink-secondary shadow-soft";
const TABLE_WRAP = "overflow-x-auto rounded-[22px] bg-white shadow-soft";
const THEAD_ROW = "bg-mist-soft text-[12px] font-bold text-ink-secondary";
const TBODY_ROW = "transition-colors duration-200 odd:bg-white even:bg-cream-soft hover:bg-mist-soft";

export function DocsPage() {
  const [testDatasets, setTestDatasets] = useState<TestDatasetInfo[]>([]);
  const activeSection = useActiveSection(TOC_IDS);

  useEffect(() => {
    getTestDatasets()
      .then(setTestDatasets)
      .catch(() => setTestDatasets([]));
  }, []);

  return (
    <PageTransition className="space-y-8">
      <div className="relative">
        <Sparkle className="pointer-events-none absolute right-2 top-1 hidden h-6 w-6 text-sand sm:block" />
        <Sparkle className="pointer-events-none absolute right-14 top-12 hidden h-3 w-3 text-sky sm:block" delay={1.3} />
        <h1 className="text-[26px] font-extrabold tracking-[-0.025em] text-ink-primary sm:text-[34px]">
          Documentation
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-secondary">
          Panduan arsitektur, deployment Docker (VPS + Caddy HTTPS, opsional frontend terpisah di
          Vercel), format dataset CSV/XLSX, evaluasi lintas domain, dan referensi API.
        </p>
        <WaveDivider className="mt-6" />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        <aside className="min-w-0 lg:col-span-3">
          <div className="rounded-[24px] bg-white p-4 shadow-soft lg:sticky lg:top-[84px]">
            <div className="mb-2 flex items-center gap-2 px-1 text-[12px] font-bold uppercase tracking-wide text-ink-muted">
              <Sparkle twinkle={false} className="h-3 w-3 text-sand" />
              Daftar Isi
            </div>
            <nav
              aria-label="Daftar isi dokumentasi"
              className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
            >
              {TOC_ITEMS.map((item, idx) => {
                const isActive = item.id === activeSection;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    aria-current={isActive ? "location" : undefined}
                    className={`relative flex min-h-[40px] shrink-0 items-center gap-2.5 rounded-full px-3 text-[13px] font-medium transition-colors hover:text-ink-primary ${
                      isActive ? "text-ink-primary lg:font-semibold" : "text-ink-secondary hover:bg-cream-soft"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="docs-toc-active"
                        transition={APPLE_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 hidden rounded-full bg-mist lg:block"
                      />
                    ) : null}
                    <span
                      aria-hidden="true"
                      className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold ${
                        isActive ? "bg-navy text-sand" : "bg-cream text-ink-secondary"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="relative whitespace-nowrap">{item.label}</span>
                  </a>
                );
              })}
            </nav>
            <div className="mt-4 pt-1">
              <Link
                to="/analyses/new"
                className="inline-flex h-[44px] w-full items-center justify-center rounded-full bg-navy px-3 text-[13px] font-semibold text-white shadow-soft transition-[background-color,box-shadow,transform] duration-200 hover:bg-navy-deep hover:shadow-lift motion-safe:hover:-translate-y-0.5"
              >
                Coba Analisis Sekarang
              </Link>
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-10 lg:col-span-9">
          <section id="mulai-cepat" className="space-y-5">
            <SectionHeading number={1}>
              Quick Start &amp; Deployment (Docker / Hybrid Cloud)
            </SectionHeading>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
              <div className={`${SOFT_CARD} md:col-span-2`}>
                SVARA AI terdiri dari 2 kontainer (<code className={CODE}>svara-app</code> 35.5 MB dan{" "}
                <code className={CODE}>svara-ml</code> 800 MB tanpa PyTorch).
              </div>
              <Note className="md:col-span-3">
                Selain dijalankan via Docker Compose, frontend (
                <code className={CODE_IN_NOTE}>apps/web</code>) dapat di-deploy terpisah ke{" "}
                <strong className="text-ink-primary">Vercel</strong> dengan mengatur environment
                variable <code className={CODE_IN_NOTE}>VITE_API_BASE_URL</code> mengarah ke backend
                Docker (misalnya VPS 2 vCPU / 2 GiB RAM seperti svara-ai.web.id).
              </Note>
            </div>
            <CodeBlock
              code={`# 1. Jalankan 2 kontainer (API + Web + ONNX ML)\nmake up\n\n# 2. Jalankan seluruh unit test (Python, Go -race, Bun)\nmake test\n\n# 3. Jalankan uji end-to-end 3 domain\nmake test-e2e`}
            />
          </section>

          <WaveDivider />

          <section id="dataset-uji" className="space-y-5">
            <SectionHeading number={2}>Format CSV &amp; 6 Dataset Uji Unseen</SectionHeading>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
              <div className={`${SOFT_CARD} md:col-span-3`}>
                Siapkan file <code className={CODE}>.csv</code> atau <code className={CODE}>.xlsx</code>{" "}
                yang memiliki minimal satu kolom teks ulasan.
              </div>
              <Note className="md:col-span-2">
                Kolom tanggal bersifat opsional untuk menampilkan grafik tren.
              </Note>
            </div>
            <p className="text-[14px] leading-relaxed text-ink-secondary">
              Untuk pengujian langsung, unduh salah satu dari 6 dataset unseen di bawah (juga tersimpan
              di folder lokal <code className={CODE}>data/test_upload/</code>) lalu geser ke halaman{" "}
              <Link
                to="/analyses/new"
                className="font-semibold text-sky-ink underline decoration-sand underline-offset-2 transition-colors hover:text-navy hover:decoration-navy"
              >
                New Analysis
              </Link>
              .
            </p>

            <div className={TABLE_WRAP}>
              <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className="px-5 py-3.5">Dataset &amp; Domain</th>
                    <th className="px-4 py-3.5">Baris</th>
                    <th className="px-4 py-3.5">Pemisah</th>
                    <th className="px-5 py-3.5 text-right">Unduh</th>
                  </tr>
                </thead>
                <tbody>
                  {testDatasets.map((ds) => (
                    <tr key={ds.filename} className={TBODY_ROW}>
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-ink-primary">{ds.label}</div>
                        <div className="text-[12px] text-ink-muted">
                          {ds.domain} · {ds.description}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-ink-primary">
                        {formatNumber(ds.row_count)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-ink-secondary">
                        {ds.delimiter === ";" ? "titik koma (;)" : "koma (,)"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <a
                          href={getTestDatasetDownloadUrl(ds.filename)}
                          download={ds.filename}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-navy px-4 text-[12px] font-semibold text-white shadow-soft transition-[background-color,transform] duration-200 hover:bg-navy-deep motion-safe:hover:-translate-y-0.5"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Unduh CSV</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <WaveDivider />

          <section id="alur-kerja" className="space-y-5">
            <SectionHeading number={3}>Alur 5 Tahap Human-in-the-Loop ABSA</SectionHeading>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                {
                  title: "Normalisasi & Segmentasi Klausa",
                  desc: "Membersihkan URL, mention, HTML, huruf berulang ekstrem, memetakan 150+ slang Indonesia, lalu memecah kalimat kontras.",
                },
                {
                  title: "Penemuan Aspek Adaptif",
                  desc: "Embedding MiniLM-L12-v2 ONNX (384-dim) digabung TF-IDF/SVD, lalu dikelompokkan dengan Hybrid Ward Clustering dan ekstraksi kata kunci c-TF-IDF.",
                },
                {
                  title: "Review Aspek Interaktif",
                  desc: "Pengguna menyetujui, menamai ulang, menggabungkan, atau menambahkan aspek manual sebelum inferensi sentimen.",
                },
                {
                  title: "Ensemble IndoBERT Terkalibrasi",
                  desc: "Menggabungkan logit terkalibrasi temperatur 0.55 IndoBERT-Large INT8 (T=3.736) dan 0.45 IndoBERT-Base INT8 (T=1.265) di ONNX Runtime CPU, dilengkapi High-Precision Neutral Gate.",
                },
              ].map((block) => (
                <Card
                  key={block.title}
                  className="h-full rounded-[22px] border-0 bg-white p-5 transition-[box-shadow,transform] duration-300 motion-safe:hover:-translate-y-1"
                >
                  <div className="flex items-center gap-2.5 text-[14px] font-bold text-ink-primary">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sand-soft">
                      <Sparkle twinkle={false} className="h-3 w-3 text-sand-ink" />
                    </span>
                    <span>{block.title}</span>
                  </div>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">{block.desc}</p>
                </Card>
              ))}
            </div>
          </section>

          <WaveDivider />

          <section id="evaluasi" className="space-y-5">
            <SectionHeading number={4}>Evaluasi Sentimen Lintas Domain</SectionHeading>
            <Note>
              Seluruh angka dasar berasal dari{" "}
              <code className={CODE_IN_NOTE}>data/benchmarks/sentiment_benchmark.json</code> dengan
              kalibrasi temperatur pada split terpisah <code className={CODE_IN_NOTE}>smsa_calib.csv</code>{" "}
              (945 baris), serta evaluasi live ensemble aktif dengan High-Precision Neutral Gate.
            </Note>
            <div className={TABLE_WRAP}>
              <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className="px-5 py-3.5">Model / Konfigurasi</th>
                    <th className="px-3 py-3.5">SmSA</th>
                    <th className="px-3 py-3.5">HoASA</th>
                    <th className="px-3 py-3.5">PRDECT-ID</th>
                    <th className="px-3 py-3.5">IGAR (Sealed)</th>
                    <th className="px-5 py-3.5 text-right">Human Mean F1</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[12px] tabular-nums">
                  {BENCHMARK_ROWS.map((row) => (
                    <tr
                      key={row.name}
                      className={
                        row.selected
                          ? "bg-mist font-semibold text-ink-primary"
                          : `${TBODY_ROW} text-ink-secondary`
                      }
                    >
                      <td className="px-5 py-3.5 font-sans text-[13px] text-ink-primary">
                        {row.selected ? (
                          <Sparkle className="mr-1.5 inline-block h-3 w-3 align-[-1px] text-navy" />
                        ) : null}
                        {row.name}
                      </td>
                      <td className="px-3 py-3.5">{row.smsa}</td>
                      <td className="px-3 py-3.5">{row.hoasa}</td>
                      <td className="px-3 py-3.5">{row.prdect}</td>
                      <td className="px-3 py-3.5">{row.igar}</td>
                      <td className="px-5 py-3.5 text-right font-bold text-sky-deep">{row.mean}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <WaveDivider />

          <section id="api-faq" className="space-y-5">
            <SectionHeading number={5}>Referensi API &amp; FAQ Teknis</SectionHeading>
            <div className={TABLE_WRAP}>
              <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className="px-5 py-3.5">Method &amp; Path</th>
                    <th className="px-4 py-3.5">Fungsi</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["GET /api/v1/health", "Status server Go dan kesiapan ONNX ML Engine"],
                    ["GET /api/v1/test-datasets", "Daftar 6 dataset uji unseen siap unduh"],
                    ["POST /api/v1/sessions", "Unggah file CSV/XLSX multipart atau muat demo preset"],
                    ["POST /api/v1/sessions/{id}/discover-aspects", "Jalankan segmentasi dan deteksi kandidat aspek"],
                    ["PUT /api/v1/sessions/{id}/aspects", "Simpan hasil review aspek (rename, merge, manual)"],
                    ["POST /api/v1/sessions/{id}/analyze", "Jalankan pemetaan aspek dan ensemble IndoBERT"],
                    ["GET /api/v1/sessions/{id}/events", "Stream progres real-time berbasis SSE"],
                    ["GET /api/v1/sessions/{id}/export?format=csv|xlsx", "Unduh hasil lengkap CSV (UTF-8 BOM) atau XLSX 2 sheet"],
                  ].map(([ep, desc]) => {
                    const [method, ...pathParts] = ep.split(" ");
                    return (
                      <tr key={ep} className={TBODY_ROW}>
                        <td className="px-5 py-3 font-mono text-[12px] text-ink-primary">
                          <span
                            className={`mr-2 inline-block min-w-[44px] rounded-full px-2 py-0.5 text-center text-[10px] font-bold ${
                              method === "GET"
                                ? "bg-sentiment-posBg text-sentiment-posText"
                                : method === "POST"
                                  ? "bg-mist text-navy"
                                  : "bg-sand-soft text-sand-ink"
                            }`}
                          >
                            {method}
                          </span>
                          {pathParts.join(" ")}
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">{desc}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Accordion.Root type="single" collapsible className="space-y-3 pt-3">
              {FAQ_ITEMS.map((item) => (
                <Accordion.Item
                  key={item.id}
                  value={item.id}
                  className="overflow-hidden rounded-[22px] bg-white shadow-soft transition-shadow duration-300 data-[state=open]:shadow-lift"
                >
                  <Accordion.Header>
                    <Accordion.Trigger className="group flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-[14px] font-bold text-ink-primary transition-colors hover:bg-cream-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-ink">
                      <span>{item.q}</span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mist-soft text-sky-deep transition-[transform,background-color,color] duration-300 group-hover:bg-mist group-data-[state=open]:rotate-180 group-data-[state=open]:bg-navy group-data-[state=open]:text-sand">
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                    <div className="px-5 pb-5 pt-1 text-[14px] leading-relaxed text-ink-secondary">
                      {item.a}
                    </div>
                  </Accordion.Content>
                </Accordion.Item>
              ))}
            </Accordion.Root>
          </section>
        </div>
      </div>
    </PageTransition>
  );
}
