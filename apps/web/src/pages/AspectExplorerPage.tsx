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

  if (loading) return <LoadingSpinner label="Memuat eksplorasi aspek…" />;
  if (error) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error} />
        <Link
          to="/workspace"
          className="inline-flex h-[44px] items-center rounded-[10px] border border-[#D1D5DB] bg-white px-4 text-[14px] font-semibold text-[#111827] hover:bg-[#F9FAFB]"
        >
          Kembali ke Workspace
        </Link>
      </div>
    );
  }
  if (!data || !id) return <LoadingSpinner label="Memuat eksplorasi aspek…" />;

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-bold text-[#1B2430] sm:text-[24px]">{data.session.name}</h1>
          <p className="mt-0.5 text-[13px] text-[#5B6573] tabular-nums">
            {formatNumber(data.session.valid_rows)} feedback ·{" "}
            {formatDateShort(data.session.created_at)}
          </p>
        </div>

        <div className="inline-flex rounded-[8px] border border-[#E3E7ED] bg-white p-1">
          <Link
            to={`/analyses/${id}`}
            className="inline-flex min-h-[44px] items-center rounded-[6px] px-4 text-[14px] font-bold text-[#5B6573] hover:text-[#1B2430]"
          >
            Dashboard
          </Link>
          <span className="inline-flex min-h-[44px] items-center rounded-[6px] bg-[#EEF3FE] px-4 text-[14px] font-bold text-[#2F5BEA]">
            Eksplorasi Aspek
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <Card className="p-3">
            <div className="mb-2 px-2 text-[12px] font-bold uppercase tracking-wide text-[#5B6573]">
              Aspek ({data.aspect_breakdown.length})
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
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                        isActive
                          ? "bg-[#EEF3FE] font-bold text-[#2F5BEA]"
                          : "text-[#4B5563] hover:bg-[#F7F8FA]"
                      }`}
                    >
                      <span className="truncate pr-2">{asp.name}</span>
                      <span className="shrink-0 text-[12px] text-[#5B6573] tabular-nums">
                        {asp.total}
                      </span>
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
                  <h2 className="text-[18px] font-bold text-[#1B2430]">{currentAspect.name}</h2>
                  <p className="text-[13px] text-[#5B6573] tabular-nums">
                    {currentAspect.total} klausa ·{" "}
                    <span className="font-bold text-[#1F7A4D]">
                      {currentAspect.positive_pct}% Positif
                    </span>{" "}
                    · {currentAspect.neutral_pct}% Netral ·{" "}
                    <span className="font-bold text-[#B3361F]">
                      {currentAspect.negative_pct}% Negatif
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#EEF0F3]">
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
                  <div className="mb-2 text-[12px] text-[#5B6573]">
                    Kata kunci teratas · klik untuk memfilter tabel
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
                  aria-label="Cari kata kunci"
                  value={search}
                  onChange={(e) => {
                    setActiveKeyword("");
                    setSearch(e.target.value);
                  }}
                  placeholder="Cari kata kunci…"
                  className="w-full pl-9 sm:w-[240px]"
                />
              </div>

              <SelectInput
                aria-label="Filter sentimen"
                value={sentimentFilter}
                onChange={(e) => handleSelectSentiment(e.target.value)}
              >
                <option value="">Semua sentimen</option>
                <option value="positive">Positif</option>
                <option value="neutral">Netral</option>
                <option value="negative">Negatif</option>
              </SelectInput>
            </div>

            {filteredUnits.length === 0 ? (
              <EmptyState
                title="Tidak ada feedback yang cocok"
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
                    <tr className="border-b border-[#E3E7ED] text-[12px] font-bold uppercase text-[#5B6573]">
                      <th className="py-3 pr-3">Baris</th>
                      <th className="px-3 py-3">Feedback Asli</th>
                      <th className="px-3 py-3">Sentimen</th>
                      <th className="px-3 py-3">Keyakinan</th>
                      <th className="py-3 pl-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E7ED] text-[14px]">
                    {filteredUnits.map((u) => (
                      <tr
                        key={u.id}
                        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 52px" }}
                        className="hover:bg-[#F7F8FA]"
                      >
                        <td className="py-3 pr-3 text-[13px] text-[#636D7C] tabular-nums">
                          #{u.source_row_number}
                        </td>
                        <td className="max-w-[440px] px-3 py-3 text-[#1B2430]">{u.text}</td>
                        <td className="px-3 py-3">
                          <SentimentBadge sentiment={u.sentiment} />
                        </td>
                        <td className="px-3 py-3 text-[13px] text-[#5B6573] tabular-nums">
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
        title="Detail feedback"
        onClose={() => setDetailUnit(null)}
        maxWidthClass="max-w-[540px]"
      >
        {detailUnit ? (
          <div className="space-y-4 text-[14px]">
            <div className="rounded-[10px] border border-[#E3E7ED] bg-[#F7F8FA] p-4 text-[#1B2430]">
              &ldquo;{detailUnit.text}&rdquo;
            </div>

            <div className="grid grid-cols-2 gap-3 text-[13px] tabular-nums">
              <div>
                <span className="text-[#636D7C]">Baris sumber:</span>{" "}
                <strong>#{detailUnit.source_row_number}</strong>
              </div>
              <div>
                <span className="text-[#636D7C]">Aspek:</span>{" "}
                <strong>{detailUnit.aspect_name}</strong> ({Math.round(detailUnit.aspect_similarity * 100)}%)
              </div>
              <div>
                <span className="text-[#636D7C]">Prediksi:</span>{" "}
                <SentimentBadge sentiment={detailUnit.sentiment} />
              </div>
              {detailUnit.feedback_date ? (
                <div>
                  <span className="text-[#636D7C]">Tanggal:</span>{" "}
                  <strong>{detailUnit.feedback_date}</strong>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-[#E3E7ED] pt-3">
              <div className="text-[12px] font-bold uppercase text-[#5B6573]">
                Distribusi Probabilitas Ensemble IndoBERT
              </div>
              {[
                { label: "Positif", val: detailUnit.prob_positive, color: "bg-[#1F7A4D]" },
                { label: "Netral", val: detailUnit.prob_neutral, color: "bg-[#636D7C]" },
                { label: "Negatif", val: detailUnit.prob_negative, color: "bg-[#B3361F]" },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-[13px]">
                    <span className="text-[#4B5563]">{bar.label}</span>
                    <span className="font-bold text-[#1B2430] tabular-nums">
                      {(bar.val * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF0F3]">
                    <div
                      style={{ width: `${Math.round(bar.val * 100)}%` }}
                      className={`h-full ${bar.color}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="text-right">
              <SecondaryButton onClick={() => setDetailUnit(null)}>Tutup</SecondaryButton>
            </div>
          </div>
        ) : null}
      </Modal>
    </PageTransition>
  );
}
