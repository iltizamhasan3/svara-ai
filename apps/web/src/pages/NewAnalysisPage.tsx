import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, Download, FileSpreadsheet, FolderOpen, UploadCloud } from "lucide-react";
import {
  Card,
  ErrorBanner,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  TextInput,
} from "../components/ui";
import {
  createSessionFromPreset,
  getDemoPresets,
  getTestDatasetDownloadUrl,
  getTestDatasets,
  startDiscoverAspects,
  updateSessionMeta,
  uploadDataset,
} from "../lib/api";
import { formatNumber } from "../lib/format";
import { APPLE_SPRING, PageTransition } from "../lib/motion";
import type { DemoPreset, Session, TestDatasetInfo } from "../lib/types";

export function NewAnalysisPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [presets, setPresets] = useState<DemoPreset[]>([]);
  const [testDatasets, setTestDatasets] = useState<TestDatasetInfo[]>([]);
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
      setError(err instanceof Error ? err.message : "Gagal mengunggah file");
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
      setError(err instanceof Error ? err.message : "Gagal memuat preset demo");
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
      setError("Nama analisis wajib diisi.");
      return;
    }
    if (!textCol) {
      setError("Kolom teks feedback wajib dipilih.");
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
      setError(err instanceof Error ? err.message : "Gagal memulai deteksi aspek");
      setStarting(false);
    }
  }

  return (
    <PageTransition className="space-y-6">
      <div>
        <h1 className="text-[20px] font-bold text-[#111827] sm:text-[24px]">Analisis Baru</h1>
        <p className="mt-0.5 text-[14px] text-[#5B6573]">
          Unggah dataset CSV/XLSX dari domain apa pun, periksa pratinjau, lalu deteksi aspek
          sebelum analisis sentimen IndoBERT.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[13px] font-bold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3F4EA] px-3 py-1 text-[#14633B]">
          {session ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : null} 1 Unggah
        </span>
        <span className="text-[#CBD2DC]">→</span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
            session ? "bg-[#E4ECFD] text-[#2347B8]" : "bg-[#EEF0F3] text-[#5B6573]"
          }`}
        >
          2 Pratinjau &amp; Kolom
        </span>
        <span className="text-[#CBD2DC]">→</span>
        <span className="rounded-full bg-[#EEF0F3] px-3 py-1 text-[#5B6573]">
          3 Review Aspek
        </span>
        <span className="text-[#CBD2DC]">→</span>
        <span className="rounded-full bg-[#EEF0F3] px-3 py-1 text-[#5B6573]">4 Hasil</span>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <Card className="space-y-5">
        <div>
          <label
            htmlFor="analysis-name"
            className="mb-1.5 block text-[14px] font-bold text-[#1B2430]"
          >
            Nama analisis (wajib)
          </label>
          <TextInput
            id="analysis-name"
            name="analysis-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Evaluasi Layanan Taman Kota…"
            className="w-full max-w-lg"
          />
        </div>

        {!session ? (
          <>
            <motion.div
              role="button"
              tabIndex={0}
              aria-label="Unggah file CSV atau XLSX dengan klik atau tekan Enter"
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
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 py-12 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] ${
                dragging
                  ? "border-[#2F5BEA] bg-[#EEF3FE]"
                  : "border-[#CBD2DC] bg-[#F7F8FA] hover:border-[#2F5BEA]"
              }`}
            >
              <UploadCloud className="h-10 w-10 text-[#2F5BEA]" aria-hidden="true" />
              <div className="mt-3 text-[15px] font-bold text-[#111827]">
                {uploading
                  ? "Membaca & memvalidasi file…"
                  : "Seret file CSV atau XLSX ke sini, atau klik untuk memilih"}
              </div>
              <p className="mt-1 text-[13px] text-[#5B6573]">
                Mendukung CSV (delimiter koma, titik koma, atau tab) dan Microsoft Excel (.xlsx)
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

            {testDatasets.length > 0 ? (
              <div className="rounded-[14px] border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[14px] font-bold text-[#111827]">
                      <FolderOpen className="h-4 w-4 text-[#2F5BEA]" aria-hidden="true" />
                      <span>Dataset Uji Unseen Siap Drag &amp; Drop ({testDatasets.length} Domain)</span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-[#5B6573]">
                      Dataset ini tidak pernah dipakai untuk training maupun kalibrasi. Unduh lalu
                      geser ke kotak upload di atas, atau tarik langsung dari folder{" "}
                      <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#111827]">
                        data/test_upload/
                      </code>
                      .
                    </p>
                  </div>
                </div>
                <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {testDatasets.map((ds) => (
                    <div
                      key={ds.filename}
                      className="flex flex-col justify-between rounded-[12px] border border-[#E5E7EB] bg-white p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#2F5BEA]">{ds.domain}</span>
                          <span className="rounded-full bg-[#F4F5F8] px-2 py-0.5 font-mono text-[11px] text-[#5B6573] tabular-nums">
                            {formatNumber(ds.row_count)} baris ·{" "}
                            {ds.delimiter === ";" ? "semicolon" : "koma"}
                          </span>
                        </div>
                        <div className="mt-1 text-[14px] font-bold text-[#111827]">{ds.label}</div>
                        <p className="mt-0.5 text-[12px] text-[#5B6573]">{ds.description}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F3F4F6] pt-2.5">
                        <span className="truncate font-mono text-[11px] text-[#636D7C]">
                          {ds.filename}
                        </span>
                        <a
                          href={getTestDatasetDownloadUrl(ds.filename)}
                          download={ds.filename}
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[8px] border border-[#D1D5DB] bg-white px-2.5 text-[12px] font-semibold text-[#111827] transition-colors hover:border-[#2F5BEA] hover:text-[#2F5BEA]"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Unduh CSV</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {presets.length > 0 ? (
              <div className="pt-2">
                <div className="mb-2.5 flex items-center gap-2 text-[13px] font-bold text-[#5B6573]">
                  <FileSpreadsheet className="h-4 w-4 text-[#2F5BEA]" aria-hidden="true" />
                  <span>Atau coba cepat dengan Demo Preset Lintas Domain:</span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {presets.map((p) => (
                    <button
                      key={p.filename}
                      type="button"
                      disabled={uploading}
                      onClick={() => void handlePreset(p)}
                      className="min-h-[44px] rounded-[10px] border border-[#E3E7ED] bg-white p-3.5 text-left transition-colors hover:border-[#2F5BEA] hover:bg-[#EEF3FE]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] disabled:opacity-50"
                    >
                      <div className="text-[12px] font-bold text-[#2F5BEA]">{p.domain}</div>
                      <div className="mt-0.5 text-[14px] font-bold text-[#1B2430]">{p.label}</div>
                      <div className="mt-1 text-[12px] text-[#5B6573] tabular-nums">
                        {formatNumber(p.row_count)} baris
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#C9D7FA] bg-[#EEF3FE]/60 px-4 py-3">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-5 w-5 text-[#2F5BEA]" aria-hidden="true" />
                <div>
                  <div className="text-[14px] font-bold text-[#1B2430]">{session.filename}</div>
                  <div className="text-[12px] text-[#5B6573] tabular-nums">
                    {formatNumber(session.valid_rows)} baris valid · {session.headers.length} kolom
                    {session.skipped_rows > 0
                      ? ` · ${session.skipped_rows} baris kosong dilewati`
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
                Ganti file
              </SecondaryButton>
            </div>

            <div>
              <h2 className="mb-2 text-[16px] font-bold text-[#1B2430]">Pratinjau data</h2>
              <div className="overflow-x-auto rounded-[10px] border border-[#E3E7ED]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="bg-[#F7F8FA] text-[12px] font-bold text-[#5B6573]">
                    <tr>
                      {session.headers.map((h) => (
                        <th key={h} className="border-b border-[#E3E7ED] px-3 py-2.5">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E7ED]">
                    {session.preview.slice(0, 6).map((row, idx) => (
                      <tr key={idx}>
                        {session.headers.map((h) => (
                          <td
                            key={h}
                            className="max-w-[320px] truncate px-3 py-2 text-[#4B5563]"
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
                  className="mb-1.5 block text-[14px] font-bold text-[#1B2430]"
                >
                  Kolom teks feedback (wajib)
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
                  className="mb-1.5 block text-[14px] font-bold text-[#1B2430]"
                >
                  Kolom tanggal (opsional)
                </label>
                <SelectInput
                  id="date-column"
                  name="date-column"
                  value={dateCol}
                  onChange={(e) => setDateCol(e.target.value)}
                  className="w-full"
                >
                  <option value="">Tidak ada kolom tanggal</option>
                  {session.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </SelectInput>
                <p className="mt-1 text-[12px] text-[#636D7C]">
                  Tanpa kolom tanggal, grafik tren tidak ditampilkan.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#E3E7ED] pt-4">
              <SecondaryButton onClick={() => navigate("/workspace")}>Batal</SecondaryButton>
              <PrimaryButton disabled={starting} onClick={handleStartDiscovery}>
                <span>{starting ? "Memulai…" : "Deteksi Aspek"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </PrimaryButton>
            </div>
          </div>
        )}
      </Card>
    </PageTransition>
  );
}
