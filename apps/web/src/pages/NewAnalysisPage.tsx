import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { motion } from "motion/react";
import {
  ArrowRight,
  Check,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  Play,
  UploadCloud,
} from "lucide-react";
import { useAuth } from "../components/AuthContext";
import { GitHubMark, GoogleMark } from "./LoginPage";
import {
  Card,
  ErrorBanner,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  TextInput,
  WorkflowStepper,
} from "../components/ui";
import {
  createSessionFromPreset,
  getDemoPresets,
  getOAuthStartUrl,
  getTestDatasetDownloadUrl,
  getTestDatasets,
  startDiscoverAspects,
  updateSessionMeta,
  uploadDataset,
} from "../lib/api";
import { formatNumber } from "../lib/format";
import { Sparkle, WaveDivider } from "../components/decor";
import { APPLE_SPRING, PageTransition } from "../lib/motion";
import type { DemoPreset, Session, TestDatasetInfo } from "../lib/types";

export function NewAnalysisPage() {
  const navigate = useNavigate();
  const { authenticated, authRequired, providers, loading: authLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mustLogin = !authLoading && authRequired && !authenticated;

  const [presets, setPresets] = useState<DemoPreset[]>([]);
  const [testDatasets, setTestDatasets] = useState<TestDatasetInfo[]>([]);
  const [sampleTab, setSampleTab] = useState("unseen");
  const [name, setName] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [textCol, setTextCol] = useState("");
  const [dateCol, setDateCol] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getDemoPresets()
      .then(setPresets)
      .catch(() => setPresets([]));
    getTestDatasets()
      .then(setTestDatasets)
      .catch(() => setTestDatasets([]));
  }, []);

  async function handleFile(file: File) {
    setError("");
    setUploading(true);
    try {
      const created = await uploadDataset({
        file,
        name: name.trim() || undefined,
      });
      setSession(created);
      setName(created.name);
      setTextCol(created.text_column);
      setDateCol(created.date_column);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload file.");
    } finally {
      setUploading(false);
    }
  }

  async function handlePreset(preset: DemoPreset) {
    setError("");
    setUploading(true);
    try {
      const created = await createSessionFromPreset(preset.filename, name.trim() || preset.label);
      setSession(created);
      setName(created.name);
      setTextCol(created.text_column);
      setDateCol(created.date_column);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load demo preset.");
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  async function handleStartDiscovery() {
    if (!session) return;
    if (!name.trim()) {
      setError("Analysis name is required.");
      return;
    }
    if (!textCol) {
      setError("Please select the feedback text column.");
      return;
    }
    setError("");
    setStarting(true);
    try {
      await updateSessionMeta(session.id, {
        name: name.trim(),
        text_column: textCol,
        date_column: dateCol,
      });
      await startDiscoverAspects(session.id);
      navigate(`/analyses/${session.id}/processing`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start aspect discovery.");
      setStarting(false);
    }
  }

  return (
    <PageTransition className="space-y-6">
      <WorkflowStepper currentStep={session ? 2 : 1} />

      <div>
        <h1 className="flex items-center gap-2 text-[22px] font-extrabold tracking-tight text-ink-primary sm:text-[26px]">
          New Analysis
          <Sparkle className="h-4 w-4 text-sand" />
        </h1>
        <p className="mt-0.5 text-[14px] text-ink-muted">
          Upload dataset CSV/XLSX dari domain apa pun, cek preview kolom, lalu jalankan Aspect
          Discovery sebelum IndoBERT sentiment scoring.
        </p>
        <WaveDivider className="mt-5" />
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <Card className="space-y-5 rounded-[26px] border-0 p-5 sm:p-6 lg:col-span-8">
          {mustLogin ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-[22px] bg-cream-soft px-6 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-navy text-sand ring-4 ring-mist">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-[19px] font-extrabold text-ink-primary">
                Sign in to start an analysis
              </h2>
              <p className="mt-1.5 max-w-md text-[14px] text-ink-muted">
                Masuk dengan Google atau GitHub untuk mulai menganalisis dataset.
              </p>

              <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
                {providers.google ? (
                  <a
                    href={getOAuthStartUrl("google", "/analyses/new")}
                    className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-sand-edge bg-white px-4 text-[14px] font-semibold text-ink-primary transition-[border-color,transform] duration-200 hover:border-navy motion-safe:hover:-translate-y-0.5"
                  >
                    <GoogleMark />
                    <span>Continue with Google</span>
                  </a>
                ) : null}
                {providers.github ? (
                  <a
                    href={getOAuthStartUrl("github", "/analyses/new")}
                    className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-full bg-navy px-4 text-[14px] font-semibold text-white transition-[background-color,transform] duration-200 hover:bg-navy-deep motion-safe:hover:-translate-y-0.5"
                  >
                    <GitHubMark />
                    <span>Continue with GitHub</span>
                  </a>
                ) : null}
                {!providers.google && !providers.github ? (
                  <Link
                    to="/login?next=%2Fanalyses%2Fnew"
                    className="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-full bg-navy px-4 text-[14px] font-semibold text-white transition-colors hover:bg-navy-deep"
                  >
                    <span>Open Sign In Page</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="analysis-name"
                  className="mb-1.5 block text-[14px] font-bold text-ink-primary"
                >
                  Analysis Name
                </label>
                <TextInput
                  id="analysis-name"
                  name="analysis-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Evaluasi Layanan Puskesmas Q3…"
                  className="w-full"
                />
              </div>

          {!session ? (
            <motion.div
              role="button"
              tabIndex={0}
              aria-label="Upload CSV or XLSX file by clicking or pressing Enter"
              animate={{ scale: dragging ? 1.01 : 1 }}
              transition={APPLE_SPRING}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex min-h-[290px] cursor-pointer flex-col items-center justify-center rounded-[24px] border-2 border-dashed px-6 py-12 text-center transition-[border-color,background-color] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink ${
                dragging
                  ? "border-sky-ink bg-mist-soft"
                  : "border-sand bg-cream-soft hover:border-sky hover:bg-mist-soft/50"
              }`}
            >
              <motion.span
                animate={dragging ? { y: -8, scale: 1.08 } : { y: 0, scale: 1 }}
                transition={APPLE_SPRING}
                className={`relative flex h-16 w-16 items-center justify-center rounded-full shadow-soft transition-colors duration-300 ${
                  dragging ? "bg-navy text-sand" : "bg-white text-sky-ink"
                }`}
              >
                <UploadCloud className="h-8 w-8" aria-hidden="true" />
                <Sparkle className="absolute -right-1 -top-1 h-4 w-4 text-sand" />
              </motion.span>
              <div className="mt-4 text-[16px] font-bold text-ink-primary">
                {uploading
                  ? "Reading & validating spreadsheet…"
                  : "Drag & drop CSV or XLSX here, or click to browse"}
              </div>
              <p className="mt-1.5 max-w-md text-[13px] text-ink-muted">
                Otomatis mendukung CSV (koma, titik koma, tab) dan Excel (.xlsx) hingga 15 MB (25 MB jika dijalankan lokal).
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
            </motion.div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-mist-soft px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-sky-deep shadow-soft">
                    <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="text-[14px] font-bold text-ink-primary">{session.filename}</div>
                    <div className="text-[12px] text-ink-muted tabular-nums">
                      {formatNumber(session.valid_rows)} valid rows · {session.headers.length}{" "}
                      columns
                      {session.skipped_rows > 0
                        ? ` · ${session.skipped_rows} empty rows skipped`
                        : ""}
                    </div>
                  </div>
                </div>
                <SecondaryButton
                  onClick={() => {
                    setSession(null);
                    setTextCol("");
                    setDateCol("");
                  }}
                >
                  Change File
                </SecondaryButton>
              </div>

              <div>
                <h2 className="mb-2 text-[15px] font-bold text-ink-primary">Data Preview</h2>
                <div className="overflow-x-auto rounded-[18px] bg-white shadow-soft">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead className="bg-mist-soft text-[12px] font-bold text-ink-secondary">
                      <tr>
                        {session.headers.map((h) => (
                          <th key={h} className="px-3 py-2.5">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="[&>tr:nth-child(even)]:bg-cream-soft">
                      {session.preview.slice(0, 6).map((row, idx) => (
                        <tr key={idx}>
                          {session.headers.map((h) => (
                            <td
                              key={h}
                              className="max-w-[300px] truncate px-3 py-2 text-ink-secondary"
                              title={row[h]}
                            >
                              {row[h] || "-"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="text-column"
                    className="mb-1.5 block text-[14px] font-bold text-ink-primary"
                  >
                    Feedback Text Column (Required)
                  </label>
                  <SelectInput
                    id="text-column"
                    name="text-column"
                    value={textCol}
                    onChange={(e) => setTextCol(e.target.value)}
                    className="w-full"
                  >
                    {session.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </SelectInput>
                </div>
                <div>
                  <label
                    htmlFor="date-column"
                    className="mb-1.5 block text-[14px] font-bold text-ink-primary"
                  >
                    Date Column (Optional)
                  </label>
                  <SelectInput
                    id="date-column"
                    name="date-column"
                    value={dateCol}
                    onChange={(e) => setDateCol(e.target.value)}
                    className="w-full"
                  >
                    <option value="">No date column</option>
                    {session.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </SelectInput>
                  <p className="mt-1 text-[12px] text-ink-muted">
                    Tanpa kolom tanggal, grafik tren tidak ditampilkan.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-sand-line pt-4">
                <SecondaryButton onClick={() => navigate("/workspace")}>Cancel</SecondaryButton>
                <PrimaryButton disabled={starting} onClick={handleStartDiscovery}>
                  <span>{starting ? "Starting…" : "Detect Aspects"}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </PrimaryButton>
              </div>
            </div>
          )}
            </>
          )}
        </Card>

        <aside className="lg:col-span-4">
          <Card className="rounded-[26px] border-0 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-[14px] font-bold text-ink-primary">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-mist-soft text-sky-deep">
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Sample Datasets</span>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
              Unduh CSV unseen untuk drag &amp; drop, atau jalankan preset instan.
            </p>

            <Tabs.Root value={sampleTab} onValueChange={setSampleTab} className="mt-3">
              <Tabs.List
                aria-label="Sample dataset types"
                className="grid grid-cols-2 gap-1 rounded-full bg-cream p-1"
              >
                <Tabs.Trigger
                  value="unseen"
                  className={`relative min-h-[36px] rounded-full px-2 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${
                    sampleTab === "unseen" ? "text-white" : "text-ink-muted hover:text-ink-primary"
                  }`}
                >
                  {sampleTab === "unseen" ? (
                    <motion.span
                      layoutId="sample-tab-pill"
                      transition={APPLE_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-navy shadow-soft"
                    />
                  ) : null}
                  <span className="relative">Unseen CSV ({testDatasets.length})</span>
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="presets"
                  className={`relative min-h-[36px] rounded-full px-2 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${
                    sampleTab === "presets" ? "text-white" : "text-ink-muted hover:text-ink-primary"
                  }`}
                >
                  {sampleTab === "presets" ? (
                    <motion.span
                      layoutId="sample-tab-pill"
                      transition={APPLE_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-navy shadow-soft"
                    />
                  ) : null}
                  <span className="relative">Quick Demo ({presets.length})</span>
                </Tabs.Trigger>
              </Tabs.List>

              <Tabs.Content
                value="unseen"
                className="mt-3 max-h-[360px] space-y-2.5 overflow-y-auto pr-1 focus:outline-none"
              >
                {testDatasets.map((ds) => (
                  <div
                    key={ds.filename}
                    className="rounded-[18px] bg-cream-soft p-3.5 transition-[background-color,box-shadow,transform] duration-300 hover:bg-white hover:shadow-lift motion-safe:hover:-translate-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-sky-ink">{ds.domain}</span>
                      <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {formatNumber(ds.row_count)} rows · {ds.delimiter === ";" ? ";" : ","}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[13px] font-bold text-ink-primary">{ds.label}</div>
                    <p className="mt-0.5 line-clamp-2 min-h-[36px] text-[12px] text-ink-muted">
                      {ds.description}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11px] text-ink-muted">
                        {ds.filename}
                      </span>
                      <a
                        href={getTestDatasetDownloadUrl(ds.filename)}
                        download={ds.filename}
                        className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-navy px-3 text-[12px] font-semibold text-white transition-colors hover:bg-navy-deep"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>CSV</span>
                      </a>
                    </div>
                  </div>
                ))}
              </Tabs.Content>

              <Tabs.Content
                value="presets"
                className="mt-3 max-h-[360px] space-y-2.5 overflow-y-auto pr-1 focus:outline-none"
              >
                {presets.map((p) => {
                  // Penanda tampilan: preset yang sedang dipakai sesi aktif.
                  const isChosen = session?.filename === p.filename;
                  return (
                  <button
                    key={p.filename}
                    type="button"
                    disabled={uploading || mustLogin}
                    onClick={() => void handlePreset(p)}
                    title={mustLogin ? "Sign in required to run demo preset" : `Run ${p.label}`}
                    className={`group flex min-h-[76px] w-full items-center justify-between gap-3 rounded-[18px] p-3.5 text-left transition-[background-color,box-shadow,transform] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink disabled:opacity-50 ${
                      isChosen
                        ? "bg-mist-soft ring-2 ring-sky-ink"
                        : "bg-cream-soft hover:bg-white hover:shadow-lift motion-safe:hover:-translate-y-0.5"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-sky-ink">{p.domain}</div>
                      <div className="truncate text-[13px] font-bold text-ink-primary">{p.label}</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                        {formatNumber(p.row_count)} rows
                      </div>
                    </div>
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-soft transition-colors duration-300 ${
                        isChosen
                          ? "bg-navy text-sand"
                          : "bg-white text-sky-deep group-hover:bg-navy group-hover:text-white"
                      }`}
                    >
                      {isChosen ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                  );
                })}
              </Tabs.Content>
            </Tabs.Root>
          </Card>
        </aside>
      </div>
    </PageTransition>
  );
}
