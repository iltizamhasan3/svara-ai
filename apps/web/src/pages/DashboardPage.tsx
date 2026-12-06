import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, Download, Info, ShieldCheck } from "lucide-react";
import {
  AspectSentimentChart,
  SentimentLegend,
  SentimentSegment,
  TrendChart,
} from "../components/SentimentCharts";
import {
  SESSION_ACTION_LINK,
  SESSION_ACTION_LINK_PRIMARY,
  SessionHeader,
  SessionInfoDetails,
} from "../components/SessionHeader";
import { CountUp, CountUpNumber, Sparkle } from "../components/decor";
import {
  Card,
  ErrorBanner,
  LoadingSpinner,
  Modal,
  SecondaryButton,
  SelectInput,
} from "../components/ui";
import { getDashboard, getExportUrl } from "../lib/api";
import { formatDateShort, formatNumber } from "../lib/format";
import { PageTransition } from "../lib/motion";
import type { DashboardResponse } from "../lib/types";

export function DashboardPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const sentimentFilter = searchParams.get("sentiment") || "";
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);

  function setSentimentFilter(val: string) {
    if (val) {
      setSearchParams({ sentiment: val }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError("");
    getDashboard(id, { sentiment: sentimentFilter || undefined })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load dashboard data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, sentimentFilter]);

  if (loading && !data) return <LoadingSpinner label="Loading analysis dashboard…" />;
  if (error && !data) {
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
  if (!data || !id) {
    return (
      <div className="py-12 text-center text-[14px] text-ink-muted">
        Dashboard data not found.
      </div>
    );
  }

  const { session } = data;

  // Von Restorff Effect: spotlight the #1 highest-negative aspect for immediate decision-making
  const priorityAspect =
    [...data.aspect_breakdown]
      .filter((a) => a.negative > 0)
      .sort((a, b) => b.negative_pct - a.negative_pct || b.negative - a.negative)[0] ?? null;

  return (
    <PageTransition className="space-y-6">
      <SessionHeader
        sessionId={id}
        active="dashboard"
        title={session.name}
        meta={
          <>
            {formatNumber(session.valid_rows)} feedback · {formatNumber(data.total_units)} clauses ·{" "}
            {formatDateShort(session.created_at)}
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
        toolbar={
          <>
            <label htmlFor="dashboard-sentiment-filter" className="text-[13px] font-semibold text-ink-secondary">
              Sentiment Filter:
            </label>
            <SelectInput
              id="dashboard-sentiment-filter"
              value={sentimentFilter}
              onChange={(e) => setSentimentFilter(e.target.value)}
            >
              <option value="">All sentiments</option>
              <option value="positive">Positive</option>
              <option value="neutral">Neutral</option>
              <option value="negative">Negative</option>
            </SelectInput>
          </>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}

      {/* Komposisi sentimen + sorotan aspek prioritas */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col justify-between gap-6 rounded-[26px] border-0 p-5 sm:p-6 lg:col-span-8">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[15px] font-bold text-ink-primary">Sentiment Composition</div>
              <SentimentLegend />
            </div>

            <div className="mt-4 flex h-4 w-full gap-[3px]">
              {data.positive_pct > 0 ? (
                <SentimentSegment
                  pct={data.positive_pct}
                  colorClass="bg-sentiment-pos"
                  title={`Positive: ${data.positive_pct}%`}
                  tooltip={`Positive · ${formatNumber(data.positive_count)} klausa (${data.positive_pct}%)`}
                />
              ) : null}
              {data.neutral_pct > 0 ? (
                <SentimentSegment
                  pct={data.neutral_pct}
                  colorClass="bg-sentiment-neu"
                  title={`Neutral: ${data.neutral_pct}%`}
                  tooltip={`Neutral · ${formatNumber(data.neutral_count)} klausa (${data.neutral_pct}%)`}
                  delay={0.1}
                />
              ) : null}
              {data.negative_pct > 0 ? (
                <SentimentSegment
                  pct={data.negative_pct}
                  colorClass="bg-sentiment-neg"
                  title={`Negative: ${data.negative_pct}%`}
                  tooltip={`Negative · ${formatNumber(data.negative_count)} klausa (${data.negative_pct}%)`}
                  delay={0.2}
                />
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[18px] bg-cream-soft p-4">
              <div className="text-[12px] font-semibold text-ink-secondary">Total Clauses</div>
              <div className="mt-1 text-[26px] font-extrabold leading-tight text-ink-primary tabular-nums">
                <CountUpNumber value={data.total_units} format={formatNumber} />
              </div>
              <div className="text-[11px] text-ink-secondary tabular-nums">
                from {formatNumber(session.valid_rows)} rows
              </div>
            </div>
            <div className="rounded-[18px] bg-sentiment-posBg p-4">
              <div className="text-[12px] font-semibold text-sentiment-posText">Positive</div>
              <div className="mt-1 text-[26px] font-extrabold leading-tight text-sentiment-posText tabular-nums">
                <CountUp value={String(data.positive_pct)} />%
              </div>
              <div className="text-[11px] text-sentiment-posText tabular-nums">
                {formatNumber(data.positive_count)} clauses
              </div>
            </div>
            <div className="rounded-[18px] bg-sentiment-neuBg p-4">
              <div className="text-[12px] font-semibold text-sentiment-neuText">Neutral</div>
              <div className="mt-1 text-[26px] font-extrabold leading-tight text-sentiment-neuText tabular-nums">
                <CountUp value={String(data.neutral_pct)} />%
              </div>
              <div className="text-[11px] text-sentiment-neuText tabular-nums">
                {formatNumber(data.neutral_count)} clauses
              </div>
            </div>
            <div className="rounded-[18px] bg-sentiment-negBg p-4">
              <div className="text-[12px] font-semibold text-sentiment-negText">Negative</div>
              <div className="mt-1 text-[26px] font-extrabold leading-tight text-sentiment-negText tabular-nums">
                <CountUp value={String(data.negative_pct)} />%
              </div>
              <div className="text-[11px] text-sentiment-negText tabular-nums">
                {formatNumber(data.negative_count)} clauses
              </div>
            </div>
          </div>
        </Card>

        {/* Sorotan aspek prioritas: kartu navy dengan aksen pasir */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-[26px] bg-navy p-5 text-white shadow-lift sm:p-6 lg:col-span-4">
          <Sparkle twinkle={false} className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 text-white/[0.05]" />
          <Sparkle className="pointer-events-none absolute right-6 top-6 h-4 w-4 text-sand" delay={0.6} />
          {priorityAspect ? (
            <>
              <div className="relative">
                <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-sand">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Priority Attention</span>
                </div>
                <h2 className="mt-3 text-[22px] font-extrabold leading-snug text-white">
                  {priorityAspect.name}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-mist tabular-nums">
                  <strong className="text-white">{priorityAspect.negative_pct}% negatif</strong> (
                  {priorityAspect.negative} dari {priorityAspect.total} klausa) pada aspek ini
                  memerlukan evaluasi prioritas.
                </p>
              </div>
              <div className="relative mt-5">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/analyses/${id}/aspects?aspect=${encodeURIComponent(priorityAspect.aspect_id)}&sentiment=negative`
                    )
                  }
                  className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded-full bg-sand px-4 text-[13px] font-semibold text-navy transition-[background-color,transform] duration-200 hover:bg-cream motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sand"
                >
                  <span>Inspect Negative Clauses</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <div className="relative flex h-full flex-col justify-center">
              <div className="inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-mist">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Sentiment Status
              </div>
              <div className="mt-3 text-[18px] font-bold text-white">
                Tidak ada hotspot negatif
              </div>
              <p className="mt-1 text-[13px] text-mist">
                Seluruh aspek pada filter saat ini tidak memiliki keluhan negatif dominan.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <Card className="rounded-[26px] border-0 p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-ink-primary">Sentiment by Aspect</h2>
              <p className="text-[12px] text-ink-muted">
                Klik salah satu aspek untuk langsung membuka Aspect Explorer.
              </p>
            </div>
            <SentimentLegend />
          </div>
          <AspectSentimentChart
            items={data.aspect_breakdown}
            onSelectAspect={(aspectId) =>
              navigate(`/analyses/${id}/aspects?aspect=${encodeURIComponent(aspectId)}`)
            }
          />
        </Card>

        <Card className="rounded-[26px] border-0 p-5 sm:p-6 lg:col-span-5">
          <h2 className="mb-1 text-[18px] font-bold text-ink-primary">Top Negative Issues</h2>
          <p className="mb-4 text-[12px] text-ink-muted">
            Keluhan negatif dengan tingkat keyakinan ensemble IndoBERT tertinggi.
          </p>
          {data.top_negative_issues.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-ink-muted">
              Tidak ada keluhan negatif pada filter saat ini.
            </div>
          ) : (
            <div className="max-h-[560px] divide-y divide-sand-line overflow-y-auto overscroll-contain [scrollbar-width:thin]">
              {data.top_negative_issues.slice(0, 6).map((issue, idx) => {
                const confidencePct = Math.round(issue.confidence * 100);
                return (
                  <div key={issue.unit_id} className="py-1.5">
                  <div className="group flex gap-3.5 rounded-[14px] px-2 py-2.5 transition-colors duration-200 hover:bg-cream-soft">
                    <span className="w-6 shrink-0 pt-0.5 font-mono text-[12px] font-semibold text-sand-ink tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1 transition-transform duration-200 motion-safe:group-hover:translate-x-1">
                      <p className="text-[14px] leading-relaxed text-ink-primary">&ldquo;{issue.text}&rdquo;</p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-sentiment-negText">
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sentiment-neg" />
                          {issue.aspect_name}
                        </span>
                        <span className="inline-flex items-center gap-2 text-ink-muted tabular-nums">
                          <span aria-hidden="true" className="h-1 w-12 overflow-hidden rounded-full bg-cream">
                            <span
                              className="block h-full rounded-full bg-sentiment-neg/70"
                              style={{ width: `${confidencePct}%` }}
                            />
                          </span>
                          {confidencePct}% yakin
                        </span>
                      </div>
                    </div>
                  </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {data.trends.length > 1 ? (
        <Card className="rounded-[26px] border-0 p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold text-ink-primary">Sentiment Trend Over Time</h2>
            <SentimentLegend />
          </div>
          <TrendChart data={data.trends} />
        </Card>
      ) : null}

      <Modal open={infoOpen} title="Session Info" onClose={() => setInfoOpen(false)}>
        <div className="space-y-4">
          <SessionInfoDetails session={session} />
          <div className="text-right">
            <SecondaryButton onClick={() => setInfoOpen(false)}>Close</SecondaryButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
