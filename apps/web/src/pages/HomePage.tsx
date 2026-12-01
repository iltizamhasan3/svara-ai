import { useDeferredValue, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  Card,
  DangerButton,
  EmptyState,
  ErrorBanner,
  KpiCard,
  LoadingSpinner,
  Modal,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusPill,
  TextInput,
} from "../components/ui";
import { deleteSession, listSessions, updateSessionMeta } from "../lib/api";
import { formatDateShort, formatNumber, getSessionActionRoute } from "../lib/format";
import { PageTransition } from "../lib/motion";
import type { Session, SessionsListResponse } from "../lib/types";

export function HomePage() {
  const navigate = useNavigate();
  const [data, setData] = useState<SessionsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const deferredSearch = useDeferredValue(search);

  const [renameTarget, setRenameTarget] = useState<Session | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      setError("");
      const res = await listSessions();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  if (loading) return <LoadingSpinner label="Memuat beranda…" />;

  const sessions = data?.sessions ?? [];
  const activeSession = sessions.find(
    (s) => s.status === "discovering" || s.status === "analyzing" || s.status === "review_aspects"
  );

  const query = deferredSearch.trim().toLowerCase();
  const filtered = sessions.filter((s) => {
    if (statusFilter !== "all" && s.status !== statusFilter) return false;
    if (query && !s.name.toLowerCase().includes(query) && !s.filename.toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });

  async function handleRename() {
    if (!renameTarget || !renameValue.trim()) return;
    setBusy(true);
    try {
      await updateSessionMeta(renameTarget.id, { name: renameValue.trim() });
      setRenameTarget(null);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteSession(deleteTarget.id);
      setDeleteTarget(null);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-bold text-[#111827] sm:text-[24px]">Workspace</h1>
          <p className="mt-0.5 text-[14px] text-[#5B6573]">
            Ringkasan aktivitas dan riwayat analisis feedback lokal Anda.
          </p>
        </div>
        <PrimaryButton onClick={() => navigate("/analyses/new")}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Analisis Baru</span>
        </PrimaryButton>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <KpiCard label="Total sesi analisis" value={formatNumber(data?.total_sessions ?? 0)} />
        <KpiCard label="Total feedback diproses" value={formatNumber(data?.total_feedback ?? 0)} />
        <KpiCard label="Sedang berjalan" value={formatNumber(data?.active_count ?? 0)} />
      </div>

      {activeSession ? (
        <Card className="border-[#C9D7FA] bg-[#EEF3FE]/50">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <span className="truncate text-[16px] font-bold text-[#1B2430]">
                  {activeSession.name}
                </span>
                <StatusPill status={activeSession.status} />
              </div>
              <div className="mt-1 text-[13px] text-[#5B6573] tabular-nums">
                Tahap: {activeSession.current_stage || "Memproses"} · {activeSession.progress}%
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E4ECFD]">
                <div
                  className="h-full rounded-full bg-[#2F5BEA] transition-[width]"
                  style={{ width: `${Math.max(5, activeSession.progress)}%` }}
                />
              </div>
            </div>
            <Link
              to={getSessionActionRoute(activeSession.id, activeSession.status)}
              className="inline-flex h-[44px] items-center justify-center rounded-[8px] border border-[#CBD2DC] bg-white px-4 text-[14px] font-bold text-[#1B2430] transition-colors hover:bg-[#F7F8FA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
            >
              {activeSession.status === "review_aspects" ? "Review Aspek" : "Lihat Proses"}
            </Link>
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-bold text-[#1B2430]">Riwayat Analisis</h2>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <div className="relative w-full sm:w-auto">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#636D7C]"
              />
              <TextInput
                name="search-analysis"
                aria-label="Cari analisis"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari analisis…"
                className="w-full pl-9 sm:w-[220px]"
              />
            </div>
            <SelectInput
              name="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status"
            >
              <option value="all">Semua status</option>
              <option value="completed">Selesai</option>
              <option value="review_aspects">Review Aspek</option>
              <option value="discovering">Deteksi Aspek</option>
              <option value="analyzing">Diproses</option>
              <option value="failed">Gagal</option>
            </SelectInput>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="Belum ada analisis"
            description="Unggah file CSV/XLSX atau coba salah satu Demo Preset lintas domain untuk memulai."
            action={
              <PrimaryButton onClick={() => navigate("/analyses/new")}>
                + Analisis Baru
              </PrimaryButton>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E3E7ED] text-[12px] font-bold uppercase tracking-wide text-[#5B6573]">
                  <th className="py-3 pr-4">Nama</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Feedback</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="py-3 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7ED] text-[14px]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F7F8FA]">
                    <td className="py-3.5 pr-4">
                      <div className="font-bold text-[#1B2430]">{s.name}</div>
                      <div className="text-[12px] text-[#636D7C]">{s.filename}</div>
                    </td>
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
                          className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[#CBD2DC] px-3.5 text-[13px] font-bold text-[#1B2430] transition-colors hover:border-[#2F5BEA] hover:text-[#2F5BEA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                        >
                          Buka
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(s);
                            setRenameValue(s.name);
                          }}
                          aria-label={`Ganti nama analisis ${s.name}`}
                          title="Ganti nama analisis"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[#5B6573] transition-colors hover:bg-[#EEF0F3] hover:text-[#1B2430] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`Hapus analisis ${s.name}`}
                          title="Hapus analisis"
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
        open={renameTarget !== null}
        title="Ganti nama analisis"
        onClose={() => setRenameTarget(null)}
      >
        <div className="space-y-4">
          <TextInput
            name="rename-analysis"
            aria-label="Nama analisis baru"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            className="w-full"
          />
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setRenameTarget(null)}>Batal</SecondaryButton>
            <PrimaryButton disabled={busy || !renameValue.trim()} onClick={handleRename}>
              Simpan
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        title="Hapus analisis ini?"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[#4B5563]">
            Sesi <strong>{deleteTarget?.name}</strong> beserta seluruh hasil aspek dan prediksi
            sentimennya akan dihapus permanen dari database lokal.
          </p>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setDeleteTarget(null)}>Batal</SecondaryButton>
            <DangerButton disabled={busy} onClick={handleDelete}>
              Hapus
            </DangerButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
