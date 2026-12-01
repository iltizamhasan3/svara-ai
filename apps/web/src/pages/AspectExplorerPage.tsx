import { useDeferredValue, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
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
  WorkflowStepper,
} from "../components/ui";
import { getDashboard } from "../lib/api";
import { formatDateShort, formatNumber } from "../lib/format";
import { PageTransition } from "../lib/motion";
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
          className="inline-flex h-[44px] items-center rounded-[10px] border border-[#D4D1C7] bg-white px-4 text-[14px] font-semibold text-[#14181F] hover:bg-[#FAF9F6]"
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
      <WorkflowStepper currentStep={4} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-[#14181F] sm:text-[26px]">
            {data.session.name}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#535B68] tabular-nums">
            {formatNumber(data.session.valid_rows)} feedback ·{" "}
            {formatDateShort(data.session.created_at)}
          </p>
        </div>

        <div className="inline-flex rounded-[10px] border border-[#E2E0D8] bg-white p-1">
          <Link
            to={`/analyses/${id}`}
            className="inline-flex min-h-[40px] items-center rounded-[7px] px-4 text-[13px] font-semibold text-[#535B68] hover:text-[#14181F]"
          >
            Dashboard
          </Link>
          <span className="inline-flex min-h-[40px] items-center rounded-[7px] bg-[#14181F] px-4 text-[13px] font-semibold text-white">
            Aspect Explorer
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <Card className="p-3">
            <div className="mb-2 px-2 text-[12px] font-bold uppercase tracking-wide text-[#535B68]">
              Aspects ({data.aspect_breakdown.length})
            </div>
            <div className="space-y-1.5">
              {data.aspect_breakdown.map((asp) => {
                const isActive = currentAspect?.aspect_id === asp.aspect_id;
                return (
                  <button
                    key={asp.aspect_id}
                    type="button"
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => handleSelectAspect(asp.aspect_id)}
                    className={`block min-h-[48px] w-full rounded-[9px] px-3 py-2 text-left text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                      isActive
                        ? "bg-[#14181F] font-semibold text-white"
                        : "text-[#454D59] hover:bg-[#F5F4F0]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">{asp.name}</span>
                      <span
                        className={`shrink-0 font-mono text-[11px] tabular-nums ${
                          isActive ? "text-[#D1D5DB]" : "text-[#535B68]"
                        }`}
                      >
                        {asp.total}
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-black/15">
                      {asp.positive_pct > 0 ? (
                        <div style={{ width: `${asp.positive_pct}%` }} className="bg-[#1F7A4D]" />
                      ) : null}
                      {asp.neutral_pct > 0 ? (
                        <div style={{ width: `${asp.neutral_pct}%` }} className="bg-[#9CA3AF]" />
                      ) : null}
                      {asp.negative_pct > 0 ? (
                        <div style={{ width: `${asp.negative_pct}%` }} className="bg-[#B3361F]" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        </aside>

        <div className="space-y-5 lg:col-span-9">
          {currentAspect ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-bold text-[#14181F]">{currentAspect.name}</h2>
                  <p className="text-[13px] text-[#535B68] tabular-nums">
                    {currentAspect.total} clauses ·{" "}
                    <span className="font-bold text-[#1F7A4D]">
                      {currentAspect.positive_pct}% Positive
                    </span>{" "}
                    · {currentAspect.neutral_pct}% Neutral ·{" "}
                    <span className="font-bold text-[#B3361F]">
                      {currentAspect.negative_pct}% Negative
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
                {currentAspect.positive_pct > 0 ? (
                  <div style={{ width: `${currentAspect.positive_pct}%` }} className="bg-[#1F7A4D]" />
                ) : null}
                {currentAspect.neutral_pct > 0 ? (
                  <div style={{ width: `${currentAspect.neutral_pct}%` }} className="bg-[#636D7C]" />
                ) : null}
                {currentAspect.negative_pct > 0 ? (
                  <div style={{ width: `${currentAspect.negative_pct}%` }} className="bg-[#B3361F]" />
                ) : null}
              </div>

              {currentAspect.keywords.length > 0 ? (
                <div>
                  <div className="mb-2 text-[12px] text-[#535B68]">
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
                          className={`min-h-[36px] rounded-full border px-3 py-1.5 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                            active
                              ? "border-[#2F5BEA] bg-[#2F5BEA] font-bold text-white"
                              : "border-[#C9D7FA] bg-[#EEF3FE] text-[#2347B8] hover:border-[#2F5BEA]"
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

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-auto">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#636D7C]"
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
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2E0D8] text-[12px] font-bold uppercase text-[#535B68]">
                      <th className="py-3 pr-3">Row</th>
                      <th className="px-3 py-3">Clause Text</th>
                      <th className="px-3 py-3">Sentiment</th>
                      <th className="px-3 py-3">Confidence</th>
                      <th className="py-3 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8] text-[14px]">
                    {filteredUnits.map((u) => (
                      <tr
                        key={u.id}
                        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 52px" }}
                        className="hover:bg-[#FAF9F6]"
                      >
                        <td className="py-3 pr-3 text-[13px] text-[#636D7C] tabular-nums">
                          #{u.source_row_number}
                        </td>
                        <td className="max-w-[440px] px-3 py-3 text-[#14181F]">{u.text}</td>
                        <td className="px-3 py-3">
                          <SentimentBadge sentiment={u.sentiment} />
                        </td>
                        <td className="px-3 py-3 text-[13px] text-[#535B68] tabular-nums">
                          {Math.round(u.confidence * 100)}%
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => setDetailUnit(u)}
                            className="inline-flex min-h-[44px] items-center px-2 text-[13px] font-bold text-[#2F5BEA] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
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
          <div className="space-y-4 text-[14px]">
            <div className="rounded-[10px] border border-[#E2E0D8] bg-[#FAF9F6] p-4 text-[#14181F]">
              &ldquo;{detailUnit.text}&rdquo;
            </div>

            <div className="grid grid-cols-2 gap-3 text-[13px] tabular-nums">
              <div>
                <span className="text-[#535B68]">Source row:</span>{" "}
                <strong>#{detailUnit.source_row_number}</strong>
              </div>
              <div>
                <span className="text-[#535B68]">Aspect:</span>{" "}
                <strong>{detailUnit.aspect_name}</strong> ({Math.round(detailUnit.aspect_similarity * 100)}%)
              </div>
              <div>
                <span className="text-[#535B68]">Prediction:</span>{" "}
                <SentimentBadge sentiment={detailUnit.sentiment} />
              </div>
              {detailUnit.feedback_date ? (
                <div>
                  <span className="text-[#535B68]">Date:</span>{" "}
                  <strong>{detailUnit.feedback_date}</strong>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-[#E2E0D8] pt-3">
              <div className="text-[12px] font-bold uppercase text-[#535B68]">
                IndoBERT Ensemble Probability Distribution
              </div>
              {[
                { label: "Positive", val: detailUnit.prob_positive, color: "bg-[#1F7A4D]" },
                { label: "Neutral", val: detailUnit.prob_neutral, color: "bg-[#636D7C]" },
                { label: "Negative", val: detailUnit.prob_negative, color: "bg-[#B3361F]" },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-[13px]">
                    <span className="text-[#454D59]">{bar.label}</span>
                    <span className="font-bold text-[#14181F] tabular-nums">
                      {(bar.val * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
                    <div
                      style={{ width: `${Math.round(bar.val * 100)}%` }}
                      className={`h-full ${bar.color}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="text-right">
              <SecondaryButton onClick={() => setDetailUnit(null)}>Close</SecondaryButton>
            </div>
          </div>
        ) : null}
      </Modal>
    </PageTransition>
  );
}
