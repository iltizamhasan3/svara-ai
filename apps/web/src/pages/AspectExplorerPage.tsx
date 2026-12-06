import { useDeferredValue, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { CalendarDays, Download, Hash, Info, Search, Tag } from "lucide-react";
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
  Modal,
  SecondaryButton,
  SelectInput,
  SentimentBadge,
  TextInput,
} from "../components/ui";
import { SentimentSegment } from "../components/SentimentCharts";
import { StampFrame, WaveDivider } from "../components/decor";
import {
  SESSION_ACTION_LINK,
  SESSION_ACTION_LINK_PRIMARY,
  SessionHeader,
  SessionInfoDetails,
} from "../components/SessionHeader";
import { getDashboard, getExportUrl } from "../lib/api";
import { formatDateShort, formatNumber } from "../lib/format";
import { APPLE_SPRING, PageTransition } from "../lib/motion";
import type { DashboardResponse, UnitPrediction } from "../lib/types";

export function AspectExplorerPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedAspect, setSelectedAspect] = useState(searchParams.get("aspect") || "");
  const sentimentFilter = searchParams.get("sentiment") || "";
  const [search, setSearch] = useState("");
  const [activeKeyword, setActiveKeyword] = useState("");
  const [detailUnit, setDetailUnit] = useState<UnitPrediction | null>(null);
  // State tampilan baru: modal Session Info di header sesi (sama seperti Dashboard).
  const [infoOpen, setInfoOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setError("");
    getDashboard(id)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (!selectedAspect && res.aspect_breakdown.length > 0) {
          setSelectedAspect(res.aspect_breakdown[0].aspect_id);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat eksplorasi aspek.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <LoadingSpinner label="Loading aspect explorer…" />;
  if (error) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error} />
        <Link
          to="/workspace"
          className="inline-flex h-[44px] items-center rounded-[10px] border border-sand-edge bg-white px-4 text-[14px] font-semibold text-ink-primary hover:bg-cream-soft"
        >
          Back to Workspace
        </Link>
      </div>
    );
  }
  if (!data || !id) return <LoadingSpinner label="Loading aspect explorer…" />;

  const currentAspect =
    data.aspect_breakdown.find((a) => a.aspect_id === selectedAspect) ??
    data.aspect_breakdown[0];

  const q = (activeKeyword || deferredSearch).trim().toLowerCase();
  const filteredUnits = data.units.filter((u) => {
    if (currentAspect && u.aspect_id !== currentAspect.aspect_id) return false;
    if (sentimentFilter && u.sentiment !== sentimentFilter) return false;
    if (q && !u.text.toLowerCase().includes(q)) return false;
    return true;
  });

  function updateParams(nextAspect: string, nextSentiment: string) {
    const params: Record<string, string> = {};
    if (nextAspect) params.aspect = nextAspect;
    if (nextSentiment) params.sentiment = nextSentiment;
    setSearchParams(params, { replace: true });
  }

  function handleSelectAspect(aspectId: string) {
    setSelectedAspect(aspectId);
    setActiveKeyword("");
    updateParams(aspectId, sentimentFilter);
  }

  function handleSelectSentiment(val: string) {
    updateParams(currentAspect?.aspect_id || selectedAspect, val);
  }

  return (
    <PageTransition className="space-y-6">
      <SessionHeader
        sessionId={id}
        active="explorer"
        title={data.session.name}
        meta={
          <>
            {formatNumber(data.session.valid_rows)} feedback · {formatNumber(data.total_units)} clauses ·{" "}
            {formatDateShort(data.session.created_at)}
          </>
        }
        actions={
          <>
            <SecondaryButton onClick={() => setInfoOpen(true)}>
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>Session Info</span>
            </SecondaryButton>
            <a href={getExportUrl(id, "csv")} className={SESSION_ACTION_LINK}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
            <a href={getExportUrl(id, "xlsx")} className={SESSION_ACTION_LINK_PRIMARY}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export XLSX</span>
            </a>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="min-w-0 lg:col-span-3">
          <Card className="rounded-[26px] border-0 p-3 lg:sticky lg:top-[84px]">
            <div className="mb-2 px-2 pt-1 text-[12px] font-bold uppercase tracking-wide text-ink-muted">
              Aspects ({data.aspect_breakdown.length})
            </div>
            <div className="space-y-1">
              {data.aspect_breakdown.map((asp) => {
                const isActive = currentAspect?.aspect_id === asp.aspect_id;
                return (
                  <button
                    key={asp.aspect_id}
                    type="button"
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => handleSelectAspect(asp.aspect_id)}
                    className={`relative block min-h-[48px] w-full rounded-[16px] px-3 py-2.5 text-left text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${
                      isActive ? "font-semibold text-white" : "text-ink-secondary hover:bg-mist-soft"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="explorer-aspect-pill"
                        transition={APPLE_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[16px] bg-navy shadow-soft"
                      />
                    ) : null}
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="truncate">{asp.name}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                          isActive ? "bg-white/15 text-mist" : "bg-cream text-ink-muted"
                        }`}
                      >
                        {asp.total}
                      </span>
                    </div>
                    <div className="relative mt-2 flex h-1.5 w-full gap-[2px]">
                      {asp.positive_pct > 0 ? (
                        <div style={{ width: `${asp.positive_pct}%` }} className="min-w-[3px] rounded-full bg-sentiment-pos" />
                      ) : null}
                      {asp.neutral_pct > 0 ? (
                        <div style={{ width: `${asp.neutral_pct}%` }} className="min-w-[3px] rounded-full bg-sentiment-neu" />
                      ) : null}
                      {asp.negative_pct > 0 ? (
                        <div style={{ width: `${asp.negative_pct}%` }} className="min-w-[3px] rounded-full bg-sentiment-neg" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        </aside>

        <div className="min-w-0 space-y-5 lg:col-span-9">
          {currentAspect ? (
            <Card className="space-y-4 rounded-[26px] border-0 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-bold text-ink-primary">{currentAspect.name}</h2>
                  <p className="mt-0.5 text-[13px] text-ink-muted tabular-nums">
                    {currentAspect.total} clauses ·{" "}
                    <span className="font-bold text-sentiment-posText">
                      {currentAspect.positive_pct}% Positive
                    </span>{" "}
                    · <span className="font-bold text-sentiment-neuText">{currentAspect.neutral_pct}% Neutral</span> ·{" "}
                    <span className="font-bold text-sentiment-negText">
                      {currentAspect.negative_pct}% Negative
                    </span>
                  </p>
                </div>
              </div>

              <div key={currentAspect.aspect_id} className="flex h-3 w-full gap-[3px]">
                {currentAspect.positive_pct > 0 ? (
                  <SentimentSegment
                    pct={currentAspect.positive_pct}
                    colorClass="bg-sentiment-pos"
                    tooltip={`Positive · ${currentAspect.positive} klausa (${currentAspect.positive_pct}%)`}
                  />
                ) : null}
                {currentAspect.neutral_pct > 0 ? (
                  <SentimentSegment
                    pct={currentAspect.neutral_pct}
                    colorClass="bg-sentiment-neu"
                    tooltip={`Neutral · ${currentAspect.neutral} klausa (${currentAspect.neutral_pct}%)`}
                    delay={0.1}
                  />
                ) : null}
                {currentAspect.negative_pct > 0 ? (
                  <SentimentSegment
                    pct={currentAspect.negative_pct}
                    colorClass="bg-sentiment-neg"
                    tooltip={`Negative · ${currentAspect.negative} klausa (${currentAspect.negative_pct}%)`}
                    delay={0.2}
                  />
                ) : null}
              </div>

              {currentAspect.keywords.length > 0 ? (
                <div className="rounded-[18px] bg-cream-soft p-4">
                  <div className="mb-2.5 text-[12px] font-semibold text-ink-secondary">
                    Top keywords · klik untuk memfilter tabel
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {currentAspect.keywords.map((kw) => {
                      const active = activeKeyword === kw;
                      return (
                        <button
                          key={kw}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setActiveKeyword(active ? "" : kw)}
                          className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-[13px] transition-[background-color,color,box-shadow,transform] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${
                            active
                              ? "bg-navy font-bold text-white shadow-soft motion-safe:scale-105"
                              : "bg-white text-sky-deep shadow-soft hover:bg-mist"
                          }`}
                        >
                          {kw}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </Card>
          ) : null}

          <Card className="rounded-[26px] border-0 p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-auto">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                />
                <TextInput
                  type="text"
                  aria-label="Search keywords"
                  value={search}
                  onChange={(e) => {
                    setActiveKeyword("");
                    setSearch(e.target.value);
                  }}
                  placeholder="Search keywords…"
                  className="w-full pl-9 sm:w-[240px]"
                />
              </div>

              <SelectInput
                aria-label="Sentiment filter"
                value={sentimentFilter}
                onChange={(e) => handleSelectSentiment(e.target.value)}
              >
                <option value="">All sentiments</option>
                <option value="positive">Positive</option>
                <option value="neutral">Neutral</option>
                <option value="negative">Negative</option>
              </SelectInput>
            </div>

            {filteredUnits.length === 0 ? (
              <EmptyState
                title="No matching clauses"
                description="Coba hapus filter kata kunci atau pilih sentimen lain."
                action={
                  <SecondaryButton
                    onClick={() => {
                      setSearch("");
                      setActiveKeyword("");
                      handleSelectSentiment("");
                    }}
                  >
                    Reset Filter
                  </SecondaryButton>
                }
              />
            ) : (
              <div className="-mx-1 overflow-x-auto px-1">
                <table className="w-full min-w-[620px] border-collapse text-left">
                  <thead>
                    <tr className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                      <th className="rounded-l-[14px] bg-mist-soft py-3 pl-4 pr-3">Row</th>
                      <th className="bg-mist-soft px-3 py-3">Clause Text</th>
                      <th className="bg-mist-soft px-3 py-3">Sentiment</th>
                      <th className="bg-mist-soft px-3 py-3">Confidence</th>
                      <th className="rounded-r-[14px] bg-mist-soft py-3 pl-3 pr-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="text-[14px] [&>tr:nth-child(even)]:bg-cream-soft">
                    {filteredUnits.map((u) => (
                      <tr
                        key={u.id}
                        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 52px" }}
                        className="group transition-colors duration-150 hover:!bg-mist-soft"
                      >
                        <td className="rounded-l-[14px] py-3 pl-4 pr-3 text-[13px] text-ink-muted tabular-nums">
                          #{u.source_row_number}
                        </td>
                        <td className="max-w-[440px] px-3 py-3 text-ink-primary">{u.text}</td>
                        <td className="px-3 py-3">
                          <SentimentBadge sentiment={u.sentiment} />
                        </td>
                        <td className="px-3 py-3 text-[13px] font-semibold text-ink-secondary tabular-nums">
                          {Math.round(u.confidence * 100)}%
                        </td>
                        <td className="rounded-r-[14px] py-3 pl-3 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDetailUnit(u)}
                            className="inline-flex min-h-[40px] items-center rounded-full bg-mist-soft px-3.5 text-[13px] font-bold text-sky-deep transition-colors group-hover:bg-white hover:!bg-navy hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={detailUnit !== null}
        title="Clause Detail"
        onClose={() => setDetailUnit(null)}
        maxWidthClass="max-w-[540px]"
      >
        {detailUnit ? (
          <div className="space-y-6 text-[14px]">
            {/* Kutipan klausa sebagai fokus utama, tanda kutip dekoratif berwarna sesuai sentimen */}
            <div className="relative pl-1 pt-7">
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -left-1 -top-4 select-none font-serif text-[96px] leading-none ${
                  detailUnit.sentiment === "positive"
                    ? "text-sentiment-pos/40"
                    : detailUnit.sentiment === "negative"
                      ? "text-sentiment-neg/40"
                      : "text-sentiment-neu/50"
                }`}
              >
                &ldquo;
              </span>
              <p className="relative text-[19px] font-semibold leading-relaxed text-ink-primary">
                {detailUnit.text}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-muted tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                  Source row {detailUnit.source_row_number}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Aspect <span className="font-semibold text-ink-secondary">{detailUnit.aspect_name}</span>{" "}
                    ({Math.round(detailUnit.aspect_similarity * 100)}%)
                  </span>
                </span>
                {detailUnit.feedback_date ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                      {detailUnit.feedback_date}
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {/* Prediksi: badge sentimen besar + perangko kecil berisi tingkat keyakinan */}
            <div className="flex items-center gap-4">
              <StampFrame tone="white" className="shrink-0 -rotate-3" innerClassName="px-3 py-2 text-center">
                <div className="text-[20px] font-extrabold leading-none text-ink-primary tabular-nums">
                  {Math.round(detailUnit.confidence * 100)}%
                </div>
                <div className="mt-1 text-[11px] text-ink-muted">yakin</div>
              </StampFrame>
              <div>
                <div className="text-[13px] text-ink-muted">Prediction</div>
                <div className="mt-1 [&>span]:px-4 [&>span]:py-1.5 [&>span]:text-[15px]">
                  <SentimentBadge sentiment={detailUnit.sentiment} />
                </div>
              </div>
            </div>

            <WaveDivider className="text-sand/80" />

            {/* Distribusi probabilitas: satu bar gabungan + tiga bar tipis */}
            <div className="space-y-3">
              <div className="text-[14px] font-semibold text-ink-primary">
                Distribusi probabilitas ensemble IndoBERT
              </div>
              <div className="flex h-2 w-full gap-[2px]" aria-hidden="true">
                {[
                  { val: detailUnit.prob_positive, color: "bg-sentiment-pos" },
                  { val: detailUnit.prob_neutral, color: "bg-sentiment-neu" },
                  { val: detailUnit.prob_negative, color: "bg-sentiment-neg" },
                ].map((seg, segIdx) => (
                  <motion.div
                    key={segIdx}
                    initial={reduceMotion ? false : { width: 0 }}
                    animate={{ width: `${seg.val * 100}%` }}
                    transition={{ duration: 0.6, delay: 0.1 + segIdx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${seg.color}`}
                  />
                ))}
              </div>
              {[
                { label: "Positive", val: detailUnit.prob_positive, color: "bg-sentiment-pos" },
                { label: "Neutral", val: detailUnit.prob_neutral, color: "bg-sentiment-neu" },
                { label: "Negative", val: detailUnit.prob_negative, color: "bg-sentiment-neg" },
              ].map((bar, barIdx) => (
                <div key={bar.label} className="grid grid-cols-[72px_1fr_52px] items-center gap-3 text-[13px]">
                  <span className="text-ink-secondary">{bar.label}</span>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-cream">
                    <motion.div
                      initial={reduceMotion ? false : { width: 0 }}
                      animate={{ width: `${Math.round(bar.val * 100)}%` }}
                      transition={{ duration: 0.6, delay: 0.2 + barIdx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full ${bar.color}`}
                    />
                  </div>
                  <span className="text-right font-semibold text-ink-primary tabular-nums">
                    {(bar.val * 100).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>

            <div className="text-right">
              <SecondaryButton onClick={() => setDetailUnit(null)}>Close</SecondaryButton>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={infoOpen} title="Session Info" onClose={() => setInfoOpen(false)}>
        <div className="space-y-4">
          <SessionInfoDetails session={data.session} />
          <div className="text-right">
            <SecondaryButton onClick={() => setInfoOpen(false)}>Close</SecondaryButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
