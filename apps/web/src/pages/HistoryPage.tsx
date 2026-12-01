import { useDeferredValue, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, Search, Trash2 } from "lucide-react";
import {
  Card,
  DangerButton,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
  Modal,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusPill,
  TextInput,
} from "../components/ui";
import { deleteSession, getExportUrl, listSessions } from "../lib/api";
import { formatDateShort, formatNumber, getSessionActionRoute } from "../lib/format";
import { PageTransition } from "../lib/motion";
import type { Session } from "../lib/types";

export function HistoryPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<Session | null>(null);
  const deferredSearch = useDeferredValue(search);

  async function load() {
    try {
      setError("");
      const res = await listSessions();
      setSessions(res.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat riwayat analisis.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <LoadingSpinner label="Memuat riwayat analisis…" />;

  const q = deferredSearch.trim().toLowerCase();
  const filtered = sessions.filter((s) => {
    if (statusFilter !== "all" && s.status !== statusFilter) return false;
    if (q && !s.name.toLowerCase().includes(q) && !s.filename.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-bold text-[#1B2430] sm:text-[24px]">Riwayat</h1>
          <p className="mt-0.5 text-[14px] text-[#5B6573]">
            Seluruh sesi analisis yang tersimpan secara persisten di SQLite lokal.
          </p>
        </div>
        <PrimaryButton onClick={() => navigate("/analyses/new")}>+ Analisis Baru</PrimaryButton>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-auto">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#636D7C]"
            />
            <TextInput
              name="history-search"
              aria-label="Cari nama analisis atau file"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama analisis atau file…"
              className="w-full pl-9 sm:w-[260px]"
            />
          </div>
          <SelectInput
            name="history-status"
            aria-label="Filter status riwayat"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Semua status</option>
            <option value="completed">Selesai</option>
            <option value="review_aspects">Review Aspek</option>
            <option value="discovering">Deteksi Aspek</option>
            <option value="analyzing">Diproses</option>
            <option value="failed">Gagal</option>
          </SelectInput>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="Tidak ada sesi yang cocok"
            description="Ubah kata kunci pencarian atau buat analisis baru."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E3E7ED] text-[12px] font-bold uppercase text-[#5B6573]">
                  <th className="py-3 pr-4">Nama Analisis</th>
                  <th className="px-4 py-3">File Sumber</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Baris Valid</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="py-3 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7ED] text-[14px]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F7F8FA]">
                    <td className="py-3.5 pr-4 font-bold text-[#1B2430]">{s.name}</td>
                    <td className="px-4 py-3.5 text-[#5B6573]">{s.filename}</td>
                    <td className="px-4 py-3.5 text-[#4B5563]">
                      {formatDateShort(s.created_at)}
                    </td>
                    <td className="px-4 py-3.5 text-[#4B5563] tabular-nums">
                      {formatNumber(s.valid_rows)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill status={s.status} />
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={getSessionActionRoute(s.id, s.status)}
                          className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[#CBD2DC] px-3.5 text-[13px] font-bold transition-colors hover:border-[#2F5BEA] hover:text-[#2F5BEA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                        >
                          Buka
                        </Link>
                        {s.status === "completed" ? (
                          <a
                            href={getExportUrl(s.id, "csv")}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-[#CBD2DC] px-3 text-[13px] text-[#4B5563] transition-colors hover:bg-[#F7F8FA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                            title="Unduh CSV"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>CSV</span>
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`Hapus analisis ${s.name}`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[#5B6573] transition-colors hover:bg-[#FBE7E3] hover:text-[#B3361F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B3361F]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={deleteTarget !== null}
        title="Hapus analisis ini?"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[#4B5563]">
            Hapus permanen <strong>{deleteTarget?.name}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setDeleteTarget(null)}>Batal</SecondaryButton>
            <DangerButton
              onClick={async () => {
                if (!deleteTarget) return;
                await deleteSession(deleteTarget.id);
                setDeleteTarget(null);
                await load();
              }}
            >
              Hapus
            </DangerButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
