import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ExecutiveSessionChart, SentimentLegend } from "../components/SentimentCharts";
import { Card, EmptyState, ErrorBanner, KpiCard, LoadingSpinner } from "../components/ui";
import { getExecutiveSummary } from "../lib/api";
import { formatNumber } from "../lib/format";
import { PageTransition } from "../lib/motion";
import type { ExecutiveSummary } from "../lib/types";

export function ExecutivePage() {
  const navigate = useNavigate();
  const [data, setData] = useState<ExecutiveSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    getExecutiveSummary()
      .then(setData)
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Gagal memuat Dashboard Executive.");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Memuat Dashboard Executive…" />;

  return (
    <PageTransition className="space-y-6">
      <div>
        <h1 className="text-[20px] font-bold text-[#1B2430] sm:text-[24px]">Dashboard Executive</h1>
        <p className="mt-0.5 text-[14px] text-[#5B6573] tabular-nums">
          Ringkasan agregat lintas seluruh sesi analisis lokal ({data?.total_sessions ?? 0} sesi).
        </p>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Sesi selesai"
          value={`${data?.completed_sessions ?? 0} / ${data?.total_sessions ?? 0}`}
        />
        <KpiCard
          label="Total feedback"
          value={formatNumber(data?.total_feedback ?? 0)}
        />
        <KpiCard
          label="Rata-rata negatif"
          value={`${data?.avg_negative_pct ?? 0}%`}
          tone="negative"
        />
        <KpiCard
          label="Aspek paling dikeluhkan"
          value={data?.top_complained_aspect || "-"}
        />
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-bold text-[#1B2430]">Sentimen per sesi</h2>
            <p className="text-[12px] text-[#636D7C]">
              Perbandingan distribusi sentimen antar domain dan dataset yang telah dianalisis.
            </p>
          </div>
          <SentimentLegend />
        </div>

        {!data || data.sessions.length === 0 ? (
          <EmptyState
            title="Belum ada sesi analisis selesai"
            description="Selesaikan minimal satu sesi analisis untuk melihat perbandingan lintas sesi di Dashboard Executive."
            action={
              <Link
                to="/analyses/new"
                className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[8px] bg-[#2F5BEA] px-4 text-[14px] font-bold text-white transition-colors hover:bg-[#2347B8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
              >
                + Mulai Analisis Baru
              </Link>
            }
          />
        ) : (
          <ExecutiveSessionChart
            sessions={data.sessions}
            onSelectSession={(sessionId) => navigate(`/analyses/${sessionId}`)}
          />
        )}
      </Card>
    </PageTransition>
  );
}
