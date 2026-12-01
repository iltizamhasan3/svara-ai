import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Download, Info } from "lucide-react";
import {
  AspectSentimentChart,
  SentimentLegend,
  TrendChart,
} from "../components/SentimentCharts";
import {
  Card,
  KpiCard,
  LoadingSpinner,
  Modal,
  SecondaryButton,
} from "../components/ui";
import { getDashboard, getExportUrl } from "../lib/api";
import { formatDateShort, formatNumber } from "../lib/format";
import type { DashboardResponse } from "../lib/types";

export function DashboardPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [sentimentFilter, setSentimentFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    getDashboard(id, { sentiment: sentimentFilter || undefined })
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, sentimentFilter]);

  if (loading && !data) return <LoadingSpinner label="Memuat dashboard analisis..." />;
  if (!data || !id) {
    return (
      <div className="py-12 text-center text-[14px] text-[#5B6573]">
        Data dashboard tidak ditemukan.
      </div>
    );
  }

  const { session } = data;

  return (
    <div className="space-y-6">
      {/* Header + Tabs */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#1B2430]">{session.name}</h1>
          <p className="mt-0.5 text-[13px] text-[#5B6573]">
            {formatNumber(session.valid_rows)} feedback · {formatNumber(data.total_units)} klausa ·{" "}
            {formatDateShort(session.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton onClick={() => setInfoOpen(true)}>
            <Info className="h-4 w-4" />
            <span>Tentang analisis ini</span>
          </SecondaryButton>
          <a
            href={getExportUrl(id, "csv")}
            className="inline-flex h-[44px] items-center gap-2 rounded-[8px] border border-[#CBD2DC] bg-white px-4 text-[14px] font-bold text-[#1B2430] hover:bg-[#F7F8FA]"
          >
            <Download className="h-4 w-4" />
            <span>CSV</span>
          </a>
          <a
            href={getExportUrl(id, "xlsx")}
            className="inline-flex h-[44px] items-center gap-2 rounded-[8px] bg-[#2F5BEA] px-4 text-[14px] font-bold text-white hover:bg-[#2347B8]"
          >
            <Download className="h-4 w-4" />
            <span>Ekspor XLSX</span>
          </a>
        </div>
      </div>

      {/* Sub-navigation Tabs + Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3E7ED] pb-3">
        <div className="inline-flex rounded-[8px] border border-[#E3E7ED] bg-white p-1">
          <span className="rounded-[6px] bg-[#EEF3FE] px-4 py-1.5 text-[14px] font-bold text-[#2F5BEA]">
            Dashboard
          </span>
          <Link
            to={`/analyses/${id}/aspects`}
            className="rounded-[6px] px-4 py-1.5 text-[14px] font-bold text-[#5B6573] hover:text-[#1B2430]"
          >
            Eksplorasi Aspek
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold text-[#5B6573]">Filter Sentimen:</span>
          <select
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value)}
            className="h-[40px] rounded-[8px] border border-[#CBD2DC] bg-white px-3 text-[14px] focus:border-[#2F5BEA] focus:outline-none"
          >
            <option value="">Semua</option>
            <option value="positive">Positif</option>
            <option value="neutral">Netral</option>
            <option value="negative">Negatif</option>
          </select>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <KpiCard
          label="Total klausa"
          value={formatNumber(data.total_units)}
          sublabel={`dari ${formatNumber(session.valid_rows)} feedback`}
        />
        <KpiCard
          label="Positif"
          value={`${data.positive_pct}%`}
          sublabel={`${formatNumber(data.positive_count)} klausa`}
          tone="positive"
        />
        <KpiCard
          label="Netral"
          value={`${data.neutral_pct}%`}
          sublabel={`${formatNumber(data.neutral_count)} klausa`}
          tone="neutral"
        />
        <KpiCard
          label="Negatif"
          value={`${data.negative_pct}%`}
          sublabel={`${formatNumber(data.negative_count)} klausa`}
          tone="negative"
        />
      </div>

      {/* Main Grid: Aspect Matrix + Top Negative Issues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-[#1B2430]">Sentimen per aspek</h2>
              <p className="text-[12px] text-[#8A94A3]">
                Klik salah satu aspek untuk membuka Eksplorasi Aspek secara mendalam.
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
          <h2 className="mb-1 text-[18px] font-bold text-[#1B2430]">Isu Negatif Teratas</h2>
          <p className="mb-4 text-[12px] text-[#8A94A3]">
            Keluhan negatif dengan tingkat keyakinan IndoBERT tertinggi.
          </p>
          {data.top_negative_issues.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[#8A94A3]">
              Tidak ada keluhan negatif pada filter saat ini.
            </div>
          ) : (
            <div className="space-y-3">
              {data.top_negative_issues.slice(0, 6).map((issue) => (
                <div
                  key={issue.unit_id}
                  className="rounded-[10px] border border-[#E3E7ED] bg-[#F7F8FA] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#FBE7E3] px-2.5 py-0.5 text-[11px] font-bold text-[#9A2B16]">
                      {issue.aspect_name}
                    </span>
                    <span className="text-[12px] font-bold text-[#5B6573]">
                      {Math.round(issue.confidence * 100)}% yakin
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] text-[#1B2430]">&ldquo;{issue.text}&rdquo;</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Optional Trend Chart */}
      {data.trends.length > 1 ? (
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[18px] font-bold text-[#1B2430]">Tren Sentimen per Periode</h2>
            <SentimentLegend />
          </div>
          <TrendChart data={data.trends} />
        </Card>
      ) : null}

      {/* Modal Info */}
      <Modal
        open={infoOpen}
        title="Tentang analisis ini"
        onClose={() => setInfoOpen(false)}
      >
        <div className="space-y-2.5 text-[14px] text-[#4B5563]">
          <div>
            <strong>File sumber:</strong> {session.filename}
          </div>
          <div>
            <strong>Kolom feedback:</strong> {session.text_column}
          </div>
          <div>
            <strong>Baris dibaca / valid / dilewati:</strong> {session.total_rows} /{" "}
            {session.valid_rows} / {session.skipped_rows}
          </div>
          <div>
            <strong>Engine AI:</strong> ONNX Runtime CPU (Multilingual MiniLM + Ensemble IndoBERT
            &amp; IndoBERTweet terkalibrasi)
          </div>
          <div className="pt-2 text-right">
            <SecondaryButton onClick={() => setInfoOpen(false)}>Tutup</SecondaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
