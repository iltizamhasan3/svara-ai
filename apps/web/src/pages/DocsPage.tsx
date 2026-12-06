import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as Accordion from "@radix-ui/react-accordion";
import { Check, ChevronDown, Copy, Download } from "lucide-react";
import { Card } from "../components/ui";
import { Sparkle, WaveDivider } from "../components/decor";
import { getTestDatasetDownloadUrl, getTestDatasets } from "../lib/api";
import { formatNumber } from "../lib/format";
import { PageTransition } from "../lib/motion";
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
    a: "Dataset IGAR berstatus sealed (tidak pernah dipakai untuk training maupun kalibrasi) dan labelnya berasal dari proxy rating bintang 1 sampai 5. Ulasan bintang 3 sering berisi pujian sekaligus keluhan sehingga label tunggalnya ambigu dibanding dataset berlabel manusia seperti SmSA (akurasi 92.0%).",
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
    <div className="relative rounded-[16px] border border-navy-soft bg-navy p-4 text-[13px] text-cream-soft shadow-soft">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label="Salin perintah"
        className="absolute right-2.5 top-2.5 inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-[12px] font-medium text-white transition-colors hover:bg-white/20"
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
      <pre className="overflow-x-auto pr-20 font-mono leading-relaxed">{code}</pre>
    </div>
  );
}

export function DocsPage() {
  const [testDatasets, setTestDatasets] = useState<TestDatasetInfo[]>([]);

  useEffect(() => {
    getTestDatasets()
      .then(setTestDatasets)
      .catch(() => setTestDatasets([]));
  }, []);

  return (
    <PageTransition className="space-y-8">
      <div className="relative">
        <Sparkle className="pointer-events-none absolute right-2 top-1 hidden h-6 w-6 text-sand sm:block" />
        <h1 className="text-[26px] font-extrabold tracking-[-0.025em] text-ink-primary sm:text-[34px]">
          Documentation
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-secondary">
          Panduan arsitektur, deployment Docker &amp; hybrid cloud (Vercel + Hugging Face Spaces),
          format dataset CSV/XLSX, evaluasi lintas domain, dan referensi API.
        </p>
        <WaveDivider className="mt-6" />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className="sticky top-[84px] rounded-[18px] border border-sand-line bg-white p-4 shadow-soft">
            <div className="mb-2 text-[12px] font-bold uppercase tracking-wide text-ink-muted">
              Daftar Isi
            </div>
            <nav aria-label="Daftar isi dokumentasi" className="space-y-1">
              {TOC_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="flex min-h-[40px] items-center rounded-full px-3 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-mist-soft hover:text-ink-primary"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-4 border-t border-sand-line pt-4">
              <Link
                to="/analyses/new"
                className="inline-flex h-[44px] w-full items-center justify-center rounded-full bg-navy px-3 text-[13px] font-semibold text-white shadow-soft transition-[background-color,box-shadow,transform] duration-200 hover:bg-navy-deep hover:shadow-lift motion-safe:hover:-translate-y-0.5"
              >
                Coba Analisis Sekarang
              </Link>
            </div>
          </div>
        </aside>

        <div className="space-y-10 lg:col-span-9">
          <section id="mulai-cepat" className="space-y-4">
            <h2 className="text-[22px] font-bold text-ink-primary">
              1. Quick Start &amp; Deployment (Docker / Hybrid Cloud)
            </h2>
            <p className="text-[14px] leading-relaxed text-ink-secondary">
              SVARA AI terdiri dari 2 kontainer (
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">svara-app</code>{" "}
              35.5 MB dan{" "}
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">svara-ml</code>{" "}
              800 MB tanpa PyTorch). Selain dijalankan via Docker Compose, frontend (
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">apps/web</code>)
              dapat di-deploy terpisah ke <strong>Vercel</strong> dengan mengatur environment
              variable{" "}
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">
                VITE_API_BASE_URL
              </code>{" "}
              mengarah ke backend Docker (misalnya di Hugging Face Spaces atau VPS 2–4 GB RAM).
            </p>
            <CodeBlock
              code={`# 1. Jalankan 2 kontainer (API + Web + ONNX ML)\nmake up\n\n# 2. Jalankan seluruh unit test (Python, Go -race, Bun)\nmake test\n\n# 3. Jalankan uji end-to-end 3 domain\nmake test-e2e`}
            />
          </section>

          <section id="dataset-uji" className="space-y-4">
            <h2 className="text-[22px] font-bold text-ink-primary">
              2. Format CSV &amp; 6 Dataset Uji Unseen
            </h2>
            <p className="text-[14px] leading-relaxed text-ink-secondary">
              Siapkan file{" "}
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">.csv</code> atau{" "}
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">.xlsx</code> yang
              memiliki minimal satu kolom teks ulasan. Kolom tanggal bersifat opsional untuk
              menampilkan grafik tren. Untuk pengujian langsung, unduh salah satu dari 6 dataset
              unseen di bawah (juga tersimpan di folder lokal{" "}
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">
                data/test_upload/
              </code>
              ) lalu geser ke halaman{" "}
              <Link to="/analyses/new" className="font-semibold text-sky-ink hover:underline">
                New Analysis
              </Link>
              .
            </p>

            <Card className="overflow-x-auto p-0">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-sand-line bg-cream-soft text-[12px] font-bold text-ink-muted">
                    <th className="px-4 py-3">Dataset &amp; Domain</th>
                    <th className="px-4 py-3">Baris</th>
                    <th className="px-4 py-3">Pemisah</th>
                    <th className="px-4 py-3 text-right">Unduh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-line">
                  {testDatasets.map((ds) => (
                    <tr key={ds.filename} className="hover:bg-cream-soft">
                      <td className="px-4 py-3">
                        <div className="font-bold text-ink-primary">{ds.label}</div>
                        <div className="text-[12px] text-ink-muted">
                          {ds.domain} · {ds.description}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-ink-primary">
                        {formatNumber(ds.row_count)}
                      </td>
                      <td className="px-4 py-3 font-mono text-ink-secondary">
                        {ds.delimiter === ";" ? "titik koma (;)" : "koma (,)"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={getTestDatasetDownloadUrl(ds.filename)}
                          download={ds.filename}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-sky bg-white px-3.5 text-[12px] font-semibold text-ink-primary transition-colors hover:border-sky-ink hover:bg-mist-soft"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Unduh CSV</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </section>

          <section id="alur-kerja" className="space-y-4">
            <h2 className="text-[22px] font-bold text-ink-primary">
              3. Alur 5 Tahap Human-in-the-Loop ABSA
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  title: "Normalisasi & Segmentasi Klausa",
                  desc: "Membersihkan URL, mention, HTML, huruf berulang ekstrem, memetakan 150+ slang Indonesia, lalu memecah kalimat kontras.",
                },
                {
                  title: "Penemuan Aspek Adaptif",
                  desc: "Embedding Multilingual MiniLM 384-dim + PCA/HDBSCAN atau Agglomerative Cosine dan ekstraksi kata kunci c-TF-IDF.",
                },
                {
                  title: "Review Aspek Interaktif",
                  desc: "Pengguna menyetujui, menamai ulang, menggabungkan, atau menambahkan aspek manual sebelum inferensi sentimen.",
                },
                {
                  title: "Ensemble IndoBERT Terkalibrasi",
                  desc: "Menggabungkan logit terkalibrasi temperatur 0.65 IndoBERT (T=1.2699) dan 0.35 IndoBERTweet (T=2.6371) di ONNX CPU.",
                },
              ].map((block) => (
                <Card
                  key={block.title}
                  className="p-4 transition-[box-shadow,transform] motion-safe:hover:-translate-y-0.5"
                >
                  <div className="flex items-center gap-2 text-[14px] font-bold text-ink-primary">
                    <Sparkle twinkle={false} className="h-3 w-3 text-sand" />
                    <span>{block.title}</span>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">{block.desc}</p>
                </Card>
              ))}
            </div>
          </section>

          <section id="evaluasi" className="space-y-4">
            <h2 className="text-[22px] font-bold text-ink-primary">
              4. Evaluasi Sentimen Lintas Domain
            </h2>
            <p className="text-[14px] leading-relaxed text-ink-secondary">
              Seluruh angka dasar berasal dari{" "}
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">
                data/benchmarks/sentiment_benchmark.json
              </code>{" "}
              dengan kalibrasi temperatur pada split terpisah{" "}
              <code className="rounded bg-mist-soft px-1.5 py-0.5 text-[13px] text-ink-primary">smsa_calib.csv</code>{" "}
              (945 baris), serta evaluasi live ensemble aktif dengan High-Precision Neutral Gate.
            </p>
            <Card className="overflow-x-auto p-0">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-sand-line bg-cream-soft text-[12px] font-bold text-ink-muted">
                    <th className="px-4 py-3">Model / Konfigurasi</th>
                    <th className="px-3 py-3">SmSA</th>
                    <th className="px-3 py-3">HoASA</th>
                    <th className="px-3 py-3">PRDECT-ID</th>
                    <th className="px-3 py-3">IGAR (Sealed)</th>
                    <th className="px-4 py-3 text-right">Human Mean F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-line font-mono text-[12px] tabular-nums">
                  {BENCHMARK_ROWS.map((row) => (
                    <tr
                      key={row.name}
                      className={row.selected ? "bg-mist-soft font-semibold text-ink-primary" : "text-ink-secondary"}
                    >
                      <td className="px-4 py-3 font-sans text-[13px] text-ink-primary">{row.name}</td>
                      <td className="px-3 py-3">{row.smsa}</td>
                      <td className="px-3 py-3">{row.hoasa}</td>
                      <td className="px-3 py-3">{row.prdect}</td>
                      <td className="px-3 py-3">{row.igar}</td>
                      <td className="px-4 py-3 text-right font-bold text-sky-ink">{row.mean}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </section>

          <section id="api-faq" className="space-y-4">
            <h2 className="text-[22px] font-bold text-ink-primary">5. Referensi API &amp; FAQ Teknis</h2>
            <Card className="overflow-x-auto p-0">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-sand-line bg-cream-soft text-[12px] font-bold text-ink-muted">
                    <th className="px-4 py-3">Method &amp; Path</th>
                    <th className="px-4 py-3">Fungsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-line">
                  {[
                    ["GET /api/v1/health", "Status server Go dan kesiapan ONNX ML Engine"],
                    ["GET /api/v1/test-datasets", "Daftar 6 dataset uji unseen siap unduh"],
                    ["POST /api/v1/sessions", "Unggah file CSV/XLSX multipart atau muat demo preset"],
                    ["POST /api/v1/sessions/{id}/discover-aspects", "Jalankan segmentasi dan deteksi kandidat aspek"],
                    ["PUT /api/v1/sessions/{id}/aspects", "Simpan hasil review aspek (rename, merge, manual)"],
                    ["POST /api/v1/sessions/{id}/analyze", "Jalankan pemetaan aspek dan ensemble IndoBERT"],
                    ["GET /api/v1/sessions/{id}/events", "Stream progres real-time berbasis SSE"],
                    ["GET /api/v1/sessions/{id}/export?format=csv|xlsx", "Unduh hasil lengkap CSV (UTF-8 BOM) atau XLSX 2 sheet"],
                  ].map(([ep, desc]) => (
                    <tr key={ep}>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-ink-primary">{ep}</td>
                      <td className="px-4 py-2.5 text-ink-secondary">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <Accordion.Root type="single" collapsible className="space-y-2 pt-2">
              {FAQ_ITEMS.map((item) => (
                <Accordion.Item
                  key={item.id}
                  value={item.id}
                  className="overflow-hidden rounded-[16px] border border-sand-line bg-white shadow-soft transition-colors data-[state=open]:border-sky"
                >
                  <Accordion.Header>
                    <Accordion.Trigger className="group flex min-h-[52px] w-full items-center justify-between gap-4 px-5 py-3 text-left text-[14px] font-bold text-ink-primary hover:bg-cream-soft">
                      <span>{item.q}</span>
                      <ChevronDown
                        className="h-4 w-4 shrink-0 text-sky-ink transition-transform duration-200 group-data-[state=open]:rotate-180"
                        aria-hidden="true"
                      />
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="border-t border-sand-line px-5 py-4 text-[14px] leading-relaxed text-ink-secondary">
                    {item.a}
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
