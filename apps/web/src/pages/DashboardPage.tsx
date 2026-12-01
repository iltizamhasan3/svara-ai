import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, Download, Info } from "lucide-react";
import {
  AspectSentimentChart,
  SentimentLegend,
  TrendChart,
} from "../components/SentimentCharts";
import {
  Card,
  ErrorBanner,
  LoadingSpinner,
  Modal,
  SecondaryButton,
  SelectInput,
  WorkflowStepper,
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
          className="inline-flex h-[44px] items-center rounded-[10px] border border-[#D4D1C7] bg-white px-4 text-[14px] font-semibold text-[#14181F] hover:bg-[#FAF9F6]"
        >
          Back to Workspace
        </Link>
      </div>
    );
  }
  if (!data || !id) {
    return (
      <div className="py-12 text-center text-[14px] text-[#535B68]">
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
      <WorkflowStepper currentStep={4} />

      {error ? <ErrorBanner message={error} /> : null}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-[#14181F] sm:text-[26px]">
            {session.name}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#535B68] tabular-nums">
            {formatNumber(session.valid_rows)} feedback · {formatNumber(data.total_units)} clauses ·{" "}
            {formatDateShort(session.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton onClick={() => setInfoOpen(true)}>
            <Info className="h-4 w-4" aria-hidden="true" />
            <span>Session Info</span>
          </SecondaryButton>
          <a
            href={getExportUrl(id, "csv")}
            className="inline-flex h-[44px] items-center gap-2 rounded-[10px] border border-[#D4D1C7] bg-white px-4 text-[14px] font-semibold text-[#14181F] transition-colors hover:border-[#14181F] hover:bg-[#FAF9F6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </a>
          <a
            href={getExportUrl(id, "xlsx")}
            className="inline-flex h-[44px] items-center gap-2 rounded-[10px] bg-[#2F5BEA] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#2347B8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export XLSX</span>
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
        <div className="inline-flex rounded-[10px] border border-[#E2E0D8] bg-white p-1">
          <span className="inline-flex min-h-[40px] items-center rounded-[7px] bg-[#14181F] px-4 text-[13px] font-semibold text-white">
            Dashboard
          </span>
          <Link
            to={`/analyses/${id}/aspects`}
            className="inline-flex min-h-[40px] items-center rounded-[7px] px-4 text-[13px] font-semibold text-[#535B68] transition-colors hover:text-[#14181F]"
          >
            Aspect Explorer
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="dashboard-sentiment-filter" className="text-[13px] font-semibold text-[#535B68]">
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
        </div>
      </div>

      {/* Asymmetric Executive Strip: Sentiment Composition + Priority Attention Spotlight */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col justify-between space-y-5 lg:col-span-8">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-bold uppercase tracking-wide text-[#535B68]">
                Sentiment Composition
              </div>
              <SentimentLegend />
            </div>

            <div className="mt-3 flex h-4 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
              {data.positive_pct > 0 ? (
                <div
                  style={{ width: `${data.positive_pct}%` }}
                  className="bg-[#1F7A4D] transition-[width] duration-300"
                  title={`Positive: ${data.positive_pct}%`}
                />
              ) : null}
              {data.neutral_pct > 0 ? (
                <div
                  style={{ width: `${data.neutral_pct}%` }}
                  className="bg-[#636D7C] transition-[width] duration-300"
                  title={`Neutral: ${data.neutral_pct}%`}
                />
              ) : null}
              {data.negative_pct > 0 ? (
                <div
                  style={{ width: `${data.negative_pct}%` }}
                  className="bg-[#B3361F] transition-[width] duration-300"
                  title={`Negative: ${data.negative_pct}%`}
                />
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-[#E2E0D8] border-t border-[#E2E0D8] pt-4 sm:grid-cols-4">
            <div className="pr-3">
              <div className="text-[12px] font-medium text-[#535B68]">Total Clauses</div>
              <div className="mt-0.5 text-[24px] font-extrabold text-[#14181F] tabular-nums">
                {formatNumber(data.total_units)}
              </div>
              <div className="text-[11px] text-[#535B68] tabular-nums">
                from {formatNumber(session.valid_rows)} rows
              </div>
            </div>
            <div className="px-3">
              <div className="text-[12px] font-medium text-[#535B68]">Positive</div>
              <div className="mt-0.5 text-[24px] font-extrabold text-[#1F7A4D] tabular-nums">
                {data.positive_pct}%
              </div>
              <div className="text-[11px] text-[#535B68] tabular-nums">
                {formatNumber(data.positive_count)} clauses
              </div>
            </div>
            <div className="px-3 pt-3 sm:pt-0">
              <div className="text-[12px] font-medium text-[#535B68]">Neutral</div>
              <div className="mt-0.5 text-[24px] font-extrabold text-[#535B68] tabular-nums">
                {data.neutral_pct}%
              </div>
              <div className="text-[11px] text-[#535B68] tabular-nums">
                {formatNumber(data.neutral_count)} clauses
              </div>
            </div>
            <div className="pl-3 pt-3 sm:pt-0">
              <div className="text-[12px] font-medium text-[#535B68]">Negative</div>
              <div className="mt-0.5 text-[24px] font-extrabold text-[#B3361F] tabular-nums">
                {data.negative_pct}%
              </div>
              <div className="text-[11px] text-[#535B68] tabular-nums">
                {formatNumber(data.negative_count)} clauses
              </div>
            </div>
          </div>
        </Card>

        {/* Priority Attention Spotlight (Von Restorff Effect) */}
        <div className="flex flex-col justify-between rounded-[14px] bg-[#14181F] p-5 text-white lg:col-span-4">
          {priorityAspect ? (
            <>
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#FCA5A5]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Priority Attention</span>
                </div>
                <h2 className="mt-2 text-[20px] font-extrabold leading-snug text-white">
                  {priorityAspect.name}
                </h2>
                <p className="mt-1.5 text-[13px] text-[#D1D5DB] tabular-nums">
                  <strong className="text-white">{priorityAspect.negative_pct}% negatif</strong> (
                  {priorityAspect.negative} dari {priorityAspect.total} klausa) pada aspek ini
                  memerlukan evaluasi prioritas.
                </p>
              </div>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/analyses/${id}/aspects?aspect=${encodeURIComponent(priorityAspect.aspect_id)}&sentiment=negative`
                    )
                  }
                  className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#2F5BEA] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#2347B8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
                >
                  <span>Inspect Negative Clauses</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col justify-center">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#86EFAC]">
                Sentiment Status
              </div>
              <div className="mt-2 text-[18px] font-bold text-white">
                Tidak ada hotspot negatif
              </div>
              <p className="mt-1 text-[13px] text-[#D1D5DB]">
                Seluruh aspek pada filter saat ini tidak memiliki keluhan negatif dominan.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-[#14181F]">Sentiment by Aspect</h2>
              <p className="text-[12px] text-[#535B68]">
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

        <Card className="lg:col-span-5">
          <h2 className="mb-1 text-[18px] font-bold text-[#14181F]">Top Negative Issues</h2>
          <p className="mb-4 text-[12px] text-[#535B68]">
            Keluhan negatif dengan tingkat keyakinan ensemble IndoBERT tertinggi.
          </p>
          {data.top_negative_issues.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[#535B68]">
              Tidak ada keluhan negatif pada filter saat ini.
            </div>
          ) : (
            <div className="space-y-3">
              {data.top_negative_issues.slice(0, 6).map((issue) => (
                <div
                  key={issue.unit_id}
                  className="rounded-[10px] border border-[#E2E0D8] bg-[#FAF9F6] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#FBE7E3] px-2.5 py-0.5 text-[11px] font-bold text-[#9A2B16]">
                      {issue.aspect_name}
                    </span>
                    <span className="font-mono text-[12px] font-semibold text-[#535B68] tabular-nums">
                      {Math.round(issue.confidence * 100)}% conf
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] text-[#14181F]">&ldquo;{issue.text}&rdquo;</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {data.trends.length > 1 ? (
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[18px] font-bold text-[#14181F]">Sentiment Trend Over Time</h2>
            <SentimentLegend />
          </div>
          <TrendChart data={data.trends} />
        </Card>
      ) : null}

      <Modal open={infoOpen} title="Session Info" onClose={() => setInfoOpen(false)}>
        <div className="space-y-2.5 text-[14px] text-[#454D59]">
          <div>
            <strong>Source file:</strong> {session.filename}
          </div>
          <div>
            <strong>Feedback column:</strong> {session.text_column}
          </div>
          <div className="tabular-nums">
            <strong>Rows read / valid / skipped:</strong> {session.total_rows} /{" "}
            {session.valid_rows} / {session.skipped_rows}
          </div>
          <div>
            <strong>AI Engine:</strong> ONNX Runtime CPU (Hybrid Semantic-Lexical Aspect Discovery +
            Calibrated IndoBERT &amp; IndoBERTweet Ensemble)
          </div>
          <div className="pt-2 text-right">
            <SecondaryButton onClick={() => setInfoOpen(false)}>Close</SecondaryButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
