import { useCallback, useDeferredValue, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { driver, type Driver } from "driver.js";
import { motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Lock,
  MessageSquareText,
  MessagesSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../components/AuthContext";
import { WORKSPACE_PREFS_KEY, useCookieConsent } from "../components/CookieConsent";
import { ExecutiveSessionChart, SentimentLegend } from "../components/SentimentCharts";
import { GitHubMark, GoogleMark } from "./LoginPage";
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
import {
  deleteSession,
  getExecutiveSummary,
  getExportUrl,
  getOAuthStartUrl,
  listSessions,
  updateSessionMeta,
} from "../lib/api";
import { formatDateShort, formatNumber, getSessionActionRoute } from "../lib/format";
import { CountUp, CountUpNumber, Sparkle, WaveDivider } from "../components/decor";
import { APPLE_EASE, APPLE_SPRING, PageTransition } from "../lib/motion";
import type { ExecutiveSummary, Session, SessionsListResponse } from "../lib/types";

const WORKSPACE_TOUR_KEY = "svara_workspace_tour_complete";

// Kartu statistik Workspace/Executive: ikon dalam lingkaran, aksen lembut, tinggi seragam.
const STAT_ACCENTS = {
  mist: { card: "bg-mist-soft", icon: "bg-white text-sky-deep", spark: "text-sky" },
  sand: { card: "bg-sand-soft", icon: "bg-white text-sand-ink", spark: "text-sand-ink" },
  cream: { card: "bg-cream-soft", icon: "bg-white text-navy", spark: "text-sand" },
} as const;

function StatCard({
  icon: Icon,
  label,
  accent,
  children,
}: {
  icon: LucideIcon;
  label: string;
  accent: keyof typeof STAT_ACCENTS;
  children: ReactNode;
}) {
  const tone = STAT_ACCENTS[accent];
  return (
    <div
      className={`relative flex h-full min-h-[136px] flex-col justify-between overflow-hidden rounded-[24px] p-5 shadow-soft transition-[box-shadow,transform] duration-300 hover:shadow-lift motion-safe:hover:-translate-y-0.5 ${tone.card}`}
    >
      <Sparkle
        twinkle={false}
        className={`pointer-events-none absolute -right-4 -top-4 h-20 w-20 opacity-20 ${tone.spark}`}
      />
      <div className="relative flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-soft ${tone.icon}`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span className="text-[12px] font-semibold uppercase tracking-wide text-ink-secondary">
          {label}
        </span>
      </div>
      <div className="relative mt-4 flex min-h-[48px] items-end text-[30px] font-extrabold leading-none text-ink-primary tabular-nums">
        {children}
      </div>
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { consent } = useCookieConsent();
  const { user, authenticated, authRequired, providers, loading: authLoading } = useAuth();
  const tourRef = useRef<Driver | null>(null);
  const autoTourStarted = useRef(false);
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

  const startWorkspaceTour = useCallback(() => {
    tourRef.current?.destroy();
    const steps: NonNullable<Parameters<typeof driver>[0]>["steps"] = [
      {
        element: '[data-tour="workspace-intro"]',
        popover: {
          title: "Selamat datang di Workspace",
          description: "Halaman utama untuk mengelola seluruh sesi analisis dan meninjau hasilnya.",
          side: "bottom",
          align: "start",
        },
      },
      {
        element: '[data-tour="workspace-new-analysis"]',
        popover: {
          title: "Mulai analisis baru",
          description: "Buat sesi analisis baru di sini, lalu unggah dataset atau pilih sampel bawaan.",
          side: "left",
          align: "center",
        },
      },
      {
        element: '[data-tour="workspace-views"]',
        popover: {
          title: "Pindah tampilan workspace",
          description: "Gunakan Sessions untuk tiap sesi analisis, atau Executive Overview untuk membandingkan hasilnya.",
          side: "bottom",
          align: "start",
        },
      },
    ];
    if (document.querySelector('[data-tour="workspace-history"]')) {
      steps.push({
        element: '[data-tour="workspace-history"]',
        popover: {
          title: "Riwayat analisis",
          description: "Cari dan filter sesi di sini, lalu buka sesi untuk menelusuri detail aspek dan sentimennya.",
          side: "top",
          align: "start",
        },
      });
    }
    tourRef.current = driver({
      showProgress: true,
      nextBtnText: "Lanjut",
      prevBtnText: "Kembali",
      doneBtnText: "Selesai",
      onDestroyed: () => {
        try {
          window.localStorage.setItem(WORKSPACE_TOUR_KEY, "true");
        } catch {
          // Panduan tetap bisa dibuka ulang dari tombol Workspace.
        }
      },
      steps,
    });
    tourRef.current.drive();
  }, []);

  useEffect(() => {
    return () => {
      tourRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    if (authLoading || loading || isGuestLocked || autoTourStarted.current) return;
    autoTourStarted.current = true;
    try {
      if (window.localStorage.getItem(WORKSPACE_TOUR_KEY) === "true") return;
    } catch {
      // Still offer the introduction when local storage is unavailable.
    }
    const timer = window.setTimeout(startWorkspaceTour, 500);
    return () => window.clearTimeout(timer);
  }, [authLoading, isGuestLocked, loading, startWorkspaceTour]);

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
        <Card className="space-y-6 rounded-[26px] p-6 text-center shadow-lift sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy text-sand ring-4 ring-mist">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-[22px] font-extrabold tracking-tight text-ink-primary">
              Sign in to access Workspace
            </h1>
            <p className="text-[14px] text-ink-muted">
              Masuk dengan Google atau GitHub untuk melihat riwayat sesi dan membuat analisis baru.
            </p>
          </div>
          <div className="space-y-3">
            {providers.google ? (
              <a
                href={getOAuthStartUrl("google", "/workspace")}
                className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full border border-sand-edge bg-white px-4 text-[14px] font-semibold text-ink-primary transition-[background-color,border-color,transform] duration-200 hover:border-navy hover:bg-cream-soft motion-safe:hover:-translate-y-0.5"
              >
                <GoogleMark />
                <span>Continue with Google</span>
              </a>
            ) : null}
            {providers.github ? (
              <a
                href={getOAuthStartUrl("github", "/workspace")}
                className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-navy px-4 text-[14px] font-semibold text-white transition-[background-color,transform] duration-200 hover:bg-navy-deep motion-safe:hover:-translate-y-0.5"
              >
                <GitHubMark />
                <span>Continue with GitHub</span>
              </a>
            ) : null}
            {!providers.google && !providers.github ? (
              <Link
                to="/login?next=%2Fworkspace"
                className="inline-flex h-[48px] w-full items-center justify-center rounded-full bg-navy px-4 text-[14px] font-semibold text-white transition-colors hover:bg-navy-deep"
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
      <div className="relative overflow-hidden rounded-[28px] bg-mist-soft px-5 pb-5 pt-6 shadow-soft sm:px-8 sm:pt-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 h-60 w-60 rounded-full bg-white/50"
        />
        <Sparkle className="pointer-events-none absolute right-8 top-6 h-5 w-5 text-sand" />
        <Sparkle className="pointer-events-none absolute right-24 top-16 hidden h-3 w-3 text-sky sm:block" delay={1.2} />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0" data-tour="workspace-intro">
            <p className="text-[13px] font-semibold text-sky-deep">
              Halo, {user?.name || "Analis"}
            </p>
            <h1 className="mt-1 text-[24px] font-extrabold tracking-tight text-ink-primary sm:text-[30px]">
              Workspace
            </h1>
            <p className="mt-1 max-w-[560px] text-[14px] leading-relaxed text-ink-secondary">
              Kelola riwayat sesi analisis, buka Dashboard hasil, atau pantau perbandingan lintas
              dataset di Executive Overview.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton onClick={startWorkspaceTour} aria-label="Ulangi panduan workspace">
              Panduan
            </SecondaryButton>
            <PrimaryButton
              data-tour="workspace-new-analysis"
              onClick={() => navigate("/analyses/new")}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Analysis</span>
            </PrimaryButton>
          </div>
        </div>
        <WaveDivider className="relative mt-6 text-sky/70" />
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      {isGuestLocked ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-mist-soft px-4 py-3 text-[13px] text-ink-secondary shadow-soft">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 shrink-0 text-sky-ink" aria-hidden="true" />
            <span>
              <strong>Guest Mode:</strong> Kamu dapat meninjau riwayat dan Dashboard. Login dengan
              Google atau GitHub untuk membuat, mengubah, atau menghapus analisis.
            </span>
          </div>
          <Link
            to="/login?next=%2Fworkspace"
            className="inline-flex h-[38px] shrink-0 items-center rounded-full bg-navy px-4 text-[12px] font-semibold text-white transition-colors hover:bg-navy-deep"
          >
            Sign In
          </Link>
        </div>
      ) : null}

      <Tabs.Root
        value={activeTab}
        onValueChange={handleTabChange}
        className="space-y-6"
      >
        <Tabs.List
          aria-label="Workspace views"
          className="inline-flex rounded-full bg-white p-1 shadow-soft"
          data-tour="workspace-views"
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
                className={`relative min-h-[40px] rounded-full px-5 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${
                  isSelected ? "text-white" : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                {isSelected ? (
                  <motion.span
                    layoutId="workspace-tab-pill"
                    transition={APPLE_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-navy shadow-soft"
                  />
                ) : null}
                <span className="relative z-10 tabular-nums">{tab.label}</span>
              </Tabs.Trigger>
            );
          })}
        </Tabs.List>

        <Tabs.Content value="sessions" className="space-y-6 focus:outline-none">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard icon={Layers} label="Total Sessions" accent="mist">
              <CountUpNumber value={data?.total_sessions ?? 0} format={formatNumber} />
            </StatCard>
            <StatCard icon={MessageSquareText} label="Feedback Processed" accent="sand">
              <CountUpNumber value={data?.total_feedback ?? 0} format={formatNumber} />
            </StatCard>
            <StatCard icon={Activity} label="In Progress" accent="cream">
              <CountUpNumber value={data?.active_count ?? 0} format={formatNumber} />
            </StatCard>
          </div>

          {activeSession ? (
            <Card className="relative overflow-hidden border-0 bg-mist-soft">
              <Sparkle className="pointer-events-none absolute right-5 top-4 h-4 w-4 text-sky" />
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className="truncate text-[16px] font-bold text-ink-primary">
                      {activeSession.name}
                    </span>
                    <StatusPill status={activeSession.status} />
                  </div>
                  <div className="mt-1 text-[13px] text-ink-muted tabular-nums">
                    Stage: {activeSession.current_stage || "Processing"} · {activeSession.progress}%
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-navy to-sky transition-[width] duration-700"
                      style={{ width: `${Math.max(5, activeSession.progress)}%` }}
                    />
                  </div>
                </div>
                <Link
                  to={getSessionActionRoute(activeSession.id, activeSession.status)}
                  className="inline-flex h-[44px] items-center justify-center rounded-full bg-navy px-5 text-[14px] font-semibold text-white shadow-soft transition-[background-color,transform] duration-200 hover:bg-navy-deep motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink"
                >
                  {activeSession.status === "review_aspects" ? "Review Aspects" : "View Progress"}
                </Link>
              </div>
            </Card>
          ) : null}

          <section className="space-y-3" data-tour="workspace-history">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold text-ink-primary">Analysis History</h2>
              <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                <div className="relative w-full sm:w-auto">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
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
              <div className="-mx-1 overflow-x-auto px-1 pb-2">
                <table className="w-full min-w-[880px] border-separate border-spacing-y-2.5 text-left">
                  <thead>
                    <tr className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                      <th className="py-1 pl-[68px] pr-4">Session</th>
                      <th className="px-4 py-1">Date</th>
                      <th className="px-4 py-1">Rows</th>
                      <th className="px-4 py-1">Status</th>
                      <th className="py-1 pl-4 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="text-[14px]">
                    {filtered.map((s, idx) => (
                      <motion.tr
                        key={s.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, delay: Math.min(idx, 8) * 0.04, ease: APPLE_EASE }}
                        className="group transition-[filter] duration-300 [filter:drop-shadow(0_1px_2px_rgba(29,42,87,0.06))] hover:[filter:drop-shadow(0_12px_20px_rgba(29,42,87,0.14))]"
                      >
                        <td className="bg-white transition-colors duration-200 group-hover:bg-mist-soft rounded-l-[20px] py-3.5 pl-4 pr-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mist-soft text-sky-deep transition-colors duration-200 group-hover:bg-white">
                              <FileSpreadsheet className="h-[18px] w-[18px]" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[15px] font-bold text-ink-primary">{s.name}</div>
                              <div className="mt-0.5 truncate font-mono text-[12px] text-ink-muted">
                                {s.filename}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="bg-white transition-colors duration-200 group-hover:bg-mist-soft whitespace-nowrap px-4 py-3.5 text-[13px] text-ink-secondary">
                          {formatDateShort(s.created_at)}
                        </td>
                        <td className="bg-white transition-colors duration-200 group-hover:bg-mist-soft whitespace-nowrap px-4 py-3.5 text-[13px] font-semibold text-ink-secondary tabular-nums">
                          {formatNumber(s.valid_rows)}
                        </td>
                        <td className="bg-white transition-colors duration-200 group-hover:bg-mist-soft whitespace-nowrap px-4 py-3.5">
                          <StatusPill status={s.status} />
                        </td>
                        <td className="bg-white transition-colors duration-200 group-hover:bg-mist-soft rounded-r-[20px] py-3.5 pl-4 pr-4">
                          <div className="ml-auto grid w-[300px] grid-cols-[112px_88px_44px_44px] items-center gap-1">
                            <Link
                              to={getSessionActionRoute(s.id, s.status)}
                              className="col-start-1 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-navy px-4 text-[13px] font-semibold text-white transition-colors hover:bg-navy-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink"
                            >
                              {s.status === "completed" ? "Dashboard" : "Open"}
                            </Link>
                            {s.status === "completed" ? (
                              <a
                                href={getExportUrl(s.id, "csv")}
                                aria-label={`Export CSV ${s.name}`}
                                title="Export CSV"
                                className="col-start-2 inline-flex h-11 w-full items-center justify-center gap-1 rounded-full bg-mist-soft px-3 text-[12px] font-semibold text-sky-deep transition-colors hover:bg-mist"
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
                                  className="col-start-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-mist hover:text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink"
                                >
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(s)}
                                  aria-label={`Delete ${s.name}`}
                                  title="Delete session"
                                  className="col-start-4 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-sentiment-negBg hover:text-sentiment-negText focus-visible:outline focus-visible:outline-2 focus-visible:outline-sentiment-neg"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </Tabs.Content>

        <Tabs.Content value="executive" className="space-y-6 focus:outline-none">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={CheckCircle2} label="Completed Sessions" accent="mist">
              <CountUpNumber value={execData?.completed_sessions ?? 0} format={formatNumber} />
              <span className="ml-1.5 text-[18px] font-bold text-ink-muted">
                / {formatNumber(execData?.total_sessions ?? 0)}
              </span>
            </StatCard>
            <StatCard icon={MessagesSquare} label="Total Feedback" accent="sand">
              <CountUpNumber value={execData?.total_feedback ?? 0} format={formatNumber} />
            </StatCard>
            <StatCard icon={TrendingDown} label="Average Negative" accent="cream">
              <CountUp value={String(execData?.avg_negative_pct ?? 0)} />
              <span>%</span>
            </StatCard>
            <StatCard icon={AlertTriangle} label="Top Complained Aspect" accent="mist">
              <span
                className="line-clamp-2 text-[17px] font-bold leading-snug"
                title={execData?.top_complained_aspect || "-"}
              >
                {execData?.top_complained_aspect || "-"}
              </span>
            </StatCard>
          </div>

          <Card className="rounded-[26px] border-0 p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-bold text-ink-primary">Sentiment Across Sessions</h2>
                <p className="text-[12px] text-ink-muted">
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
          <p className="text-[14px] text-ink-secondary">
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
