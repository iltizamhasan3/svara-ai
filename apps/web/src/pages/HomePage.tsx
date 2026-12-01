import { useDeferredValue, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { motion } from "motion/react";
import { Download, Lock, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useAuth } from "../components/AuthContext";
import { WORKSPACE_PREFS_KEY, useCookieConsent } from "../components/CookieConsent";
import { ExecutiveSessionChart, SentimentLegend } from "../components/SentimentCharts";
import { GitHubMark, GoogleMark } from "./LoginPage";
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
import {
  deleteSession,
  getExecutiveSummary,
  getExportUrl,
  getOAuthStartUrl,
  listSessions,
  updateSessionMeta,
} from "../lib/api";
import { formatDateShort, formatNumber, getSessionActionRoute } from "../lib/format";
import { APPLE_SPRING, PageTransition } from "../lib/motion";
import type { ExecutiveSummary, Session, SessionsListResponse } from "../lib/types";

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { consent } = useCookieConsent();
  const { authenticated, authRequired, providers, loading: authLoading } = useAuth();
  const isGuestLocked = !authLoading && authRequired && !authenticated;
  const activeTab = searchParams.get("tab") === "executive" ? "executive" : "sessions";

  const [data, setData] = useState<SessionsListResponse | null>(null);
  const [execData, setExecData] = useState<ExecutiveSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    if (!consent?.rememberUiFilters) return;
    try {
      const raw = window.localStorage.getItem(WORKSPACE_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { statusFilter?: string };
      if (typeof parsed.statusFilter === "string" && parsed.statusFilter) {
        setStatusFilter(parsed.statusFilter);
      }
    } catch {
      // Ignore malformed preferences
    }
  }, [consent?.rememberUiFilters]);

  function handleStatusFilterChange(next: string) {
    setStatusFilter(next);
    if (!consent?.rememberUiFilters) return;
    try {
      window.localStorage.setItem(WORKSPACE_PREFS_KEY, JSON.stringify({ statusFilter: next }));
    } catch {
      // Ignore storage quota errors
    }
  }

  const [renameTarget, setRenameTarget] = useState<Session | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      setError("");
      const [sessionsRes, execRes] = await Promise.all([
        listSessions(),
        getExecutiveSummary().catch(() => null),
      ]);
      setData(sessionsRes);
      if (execRes) setExecData(execRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workspace data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (authLoading) return;
    if (isGuestLocked) {
      setLoading(false);
      return;
    }
    void refresh();
  }, [authLoading, isGuestLocked]);

  function handleTabChange(nextTab: string) {
    if (nextTab === "executive") {
      setSearchParams({ tab: "executive" }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }

  if (authLoading || loading) return <LoadingSpinner label="Loading workspace…" />;

  if (isGuestLocked) {
    return (
      <PageTransition className="mx-auto max-w-[460px] py-10 sm:py-16">
        <Card className="space-y-6 p-6 text-center sm:p-8">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#14181F] text-white">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-[22px] font-extrabold tracking-tight text-[#14181F]">
              Sign in to access Workspace
            </h1>
            <p className="text-[14px] text-[#535B68]">
              Masuk dengan Google atau GitHub untuk melihat riwayat sesi dan membuat analisis baru.
            </p>
          </div>
          <div className="space-y-3">
            {providers.google ? (
              <a
                href={getOAuthStartUrl("google", "/workspace")}
                className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-[10px] border border-[#D4D1C7] bg-white px-4 text-[14px] font-semibold text-[#14181F] transition-colors hover:border-[#14181F] hover:bg-[#FAF9F6]"
              >
                <GoogleMark />
                <span>Continue with Google</span>
              </a>
            ) : null}
            {providers.github ? (
              <a
                href={getOAuthStartUrl("github", "/workspace")}
                className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-[10px] bg-[#14181F] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#232A36]"
              >
                <GitHubMark />
                <span>Continue with GitHub</span>
              </a>
            ) : null}
            {!providers.google && !providers.github ? (
              <Link
                to="/login?next=%2Fworkspace"
                className="inline-flex h-[48px] w-full items-center justify-center rounded-[10px] bg-[#2F5BEA] px-4 text-[14px] font-semibold text-white hover:bg-[#2347B8]"
              >
                Open Sign In Page
              </Link>
            ) : null}
          </div>
        </Card>
      </PageTransition>
    );
  }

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
          <h1 className="text-[22px] font-extrabold tracking-tight text-[#111827] sm:text-[26px]">
            Workspace
          </h1>
          <p className="mt-0.5 text-[14px] text-[#5B6573]">
            Kelola riwayat sesi analisis, buka Dashboard hasil, atau pantau perbandingan lintas
            dataset di Executive Overview.
          </p>
        </div>
        <PrimaryButton onClick={() => navigate("/analyses/new")}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Analysis</span>
        </PrimaryButton>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      {isGuestLocked ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E2E0D8] bg-white px-4 py-3 text-[13px] text-[#454D59]">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 shrink-0 text-[#2F5BEA]" aria-hidden="true" />
            <span>
              <strong>Guest Mode:</strong> Kamu dapat meninjau riwayat dan Dashboard. Login dengan
              Google atau GitHub untuk membuat, mengubah, atau menghapus analisis.
            </span>
          </div>
          <Link
            to="/login?next=%2Fworkspace"
            className="inline-flex h-[38px] shrink-0 items-center rounded-[9px] bg-[#14181F] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#232A36]"
          >
            Sign In
          </Link>
        </div>
      ) : null}

      <Tabs.Root value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <Tabs.List
          aria-label="Workspace views"
          className="inline-flex rounded-[12px] border border-[#E2E0D8] bg-white p-1"
        >
          {[
            { id: "sessions", label: `Sessions (${sessions.length})` },
            { id: "executive", label: "Executive Overview" },
          ].map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <Tabs.Trigger
                key={tab.id}
                value={tab.id}
                className={`relative min-h-[40px] rounded-[9px] px-4 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                  isSelected ? "text-white" : "text-[#535B68] hover:text-[#14181F]"
                }`}
              >
                {isSelected ? (
                  <motion.span
                    layoutId="workspace-tab-pill"
                    transition={APPLE_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[9px] bg-[#14181F]"
                  />
                ) : null}
                <span className="relative z-10 tabular-nums">{tab.label}</span>
              </Tabs.Trigger>
            );
          })}
        </Tabs.List>

        <Tabs.Content value="sessions" className="space-y-6 focus:outline-none">
          <div className="grid grid-cols-1 divide-y divide-[#E2E0D8] rounded-[14px] border border-[#E2E0D8] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#535B68]">
                Total Sessions
              </div>
              <div className="mt-1 text-[26px] font-extrabold text-[#14181F] tabular-nums">
                {formatNumber(data?.total_sessions ?? 0)}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#535B68]">
                Feedback Processed
              </div>
              <div className="mt-1 text-[26px] font-extrabold text-[#14181F] tabular-nums">
                {formatNumber(data?.total_feedback ?? 0)}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#535B68]">
                In Progress
              </div>
              <div className="mt-1 text-[26px] font-extrabold text-[#2F5BEA] tabular-nums">
                {formatNumber(data?.active_count ?? 0)}
              </div>
            </div>
          </div>

          {activeSession ? (
            <Card className="border-[#C9D7FA] bg-[#EEF3FE]/50">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className="truncate text-[16px] font-bold text-[#111827]">
                      {activeSession.name}
                    </span>
                    <StatusPill status={activeSession.status} />
                  </div>
                  <div className="mt-1 text-[13px] text-[#5B6573] tabular-nums">
                    Stage: {activeSession.current_stage || "Processing"} · {activeSession.progress}%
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
                  className="inline-flex h-[44px] items-center justify-center rounded-[10px] border border-[#D1D5DB] bg-white px-4 text-[14px] font-semibold text-[#111827] transition-colors hover:bg-[#F9FAFB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
                >
                  {activeSession.status === "review_aspects" ? "Review Aspects" : "View Progress"}
                </Link>
              </div>
            </Card>
          ) : null}

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold text-[#111827]">Analysis History</h2>
              <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                <div className="relative w-full sm:w-auto">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#636D7C]"
                  />
                  <TextInput
                    name="search-analysis"
                    aria-label="Search sessions"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search session or file…"
                    className="w-full pl-9 sm:w-[240px]"
                  />
                </div>
                <SelectInput
                  name="status-filter"
                  value={statusFilter}
                  onChange={(e) => handleStatusFilterChange(e.target.value)}
                  aria-label="Filter status"
                >
                  <option value="all">All statuses</option>
                  <option value="completed">Completed</option>
                  <option value="review_aspects">Review Aspects</option>
                  <option value="discovering">Discovering</option>
                  <option value="analyzing">Analyzing</option>
                  <option value="failed">Failed</option>
                </SelectInput>
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="No analysis sessions yet"
                description="Upload file CSV/XLSX atau coba salah satu Sample Dataset di halaman New Analysis untuk mulai menganalisis."
                action={
                  <PrimaryButton onClick={() => navigate("/analyses/new")}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>New Analysis</span>
                  </PrimaryButton>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-[12px] font-bold uppercase tracking-wide text-[#5B6573]">
                      <th className="py-3 pr-4">Session</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Rows</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="py-3 pl-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] text-[14px]">
                    {filtered.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F9FAFB]">
                        <td className="py-3.5 pr-4">
                          <div className="font-bold text-[#111827]">{s.name}</div>
                          <div className="font-mono text-[12px] text-[#636D7C]">{s.filename}</div>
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
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              to={getSessionActionRoute(s.id, s.status)}
                              className="inline-flex min-h-[44px] items-center rounded-[9px] border border-[#D1D5DB] bg-white px-3.5 text-[13px] font-semibold text-[#111827] transition-colors hover:border-[#2F5BEA] hover:text-[#2F5BEA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                            >
                              {s.status === "completed" ? "Dashboard" : "Open"}
                            </Link>
                            {s.status === "completed" ? (
                              <a
                                href={getExportUrl(s.id, "csv")}
                                aria-label={`Export CSV ${s.name}`}
                                title="Export CSV"
                                className="inline-flex h-11 items-center gap-1 rounded-[9px] border border-[#D1D5DB] bg-white px-3 text-[12px] font-semibold text-[#4B5563] transition-colors hover:bg-[#F9FAFB] hover:text-[#111827]"
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>CSV</span>
                              </a>
                            ) : null}
                            {!isGuestLocked ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenameTarget(s);
                                    setRenameValue(s.name);
                                  }}
                                  aria-label={`Rename ${s.name}`}
                                  title="Rename session"
                                  className="inline-flex h-11 w-11 items-center justify-center rounded-[9px] text-[#5B6573] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                                >
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(s)}
                                  aria-label={`Delete ${s.name}`}
                                  title="Delete session"
                                  className="inline-flex h-11 w-11 items-center justify-center rounded-[9px] text-[#5B6573] transition-colors hover:bg-[#FBE7E3] hover:text-[#B3361F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B3361F]"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </Tabs.Content>

        <Tabs.Content value="executive" className="space-y-6 focus:outline-none">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Completed Sessions"
              value={`${execData?.completed_sessions ?? 0} / ${execData?.total_sessions ?? 0}`}
            />
            <KpiCard
              label="Total Feedback"
              value={formatNumber(execData?.total_feedback ?? 0)}
            />
            <KpiCard
              label="Average Negative"
              value={`${execData?.avg_negative_pct ?? 0}%`}
              tone="negative"
            />
            <KpiCard
              label="Top Complained Aspect"
              value={execData?.top_complained_aspect || "-"}
            />
          </div>

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-bold text-[#111827]">Sentiment Across Sessions</h2>
                <p className="text-[12px] text-[#636D7C]">
                  Klik salah satu sesi di bawah untuk langsung membuka Dashboard detailnya.
                </p>
              </div>
              <SentimentLegend />
            </div>

            {!execData || execData.sessions.length === 0 ? (
              <EmptyState
                title="No completed sessions yet"
                description="Selesaikan minimal satu analisis agar ringkasan perbandingan lintas sesi tampil di sini."
                action={
                  <PrimaryButton onClick={() => navigate("/analyses/new")}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>New Analysis</span>
                  </PrimaryButton>
                }
              />
            ) : (
              <ExecutiveSessionChart
                sessions={execData.sessions}
                onSelectSession={(sessionId) => navigate(`/analyses/${sessionId}`)}
              />
            )}
          </Card>
        </Tabs.Content>
      </Tabs.Root>

      <Modal
        open={renameTarget !== null}
        title="Rename Session"
        onClose={() => setRenameTarget(null)}
      >
        <div className="space-y-4">
          <TextInput
            name="rename-analysis"
            aria-label="New session name"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            className="w-full"
          />
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setRenameTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton disabled={busy || !renameValue.trim()} onClick={handleRename}>
              Save
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        title="Delete this session?"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[#4B5563]">
            Sesi <strong>{deleteTarget?.name}</strong> beserta seluruh hasil aspek dan prediksi
            sentimennya akan dihapus permanen.
          </p>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setDeleteTarget(null)}>Cancel</SecondaryButton>
            <DangerButton disabled={busy} onClick={handleDelete}>
              Delete
            </DangerButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
