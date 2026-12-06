import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import type { AspectBreakdown, ExecutiveSessionRow, TrendPoint } from "../lib/types";

// Satu segmen bar sentimen: membulat, terisi pelan saat terlihat, tooltip saat di-hover.
// Tooltip disembunyikan dengan display:none agar tidak menambah lebar halaman di HP.
function SentimentSegment({
  pct,
  colorClass,
  tooltip,
  title,
  delay = 0,
}: {
  pct: number;
  colorClass: string;
  tooltip: string;
  title?: string;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? false : { width: 0 }}
      whileInView={{ width: `${pct}%` }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
      style={reduceMotion ? { width: `${pct}%` } : undefined}
      title={title}
      className={`group/seg relative h-full min-w-[6px] rounded-full transition-[filter] duration-200 hover:brightness-110 ${colorClass}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-full bg-navy px-2.5 py-1 text-[11px] font-semibold text-white shadow-lift group-hover/seg:block"
      >
        {tooltip}
      </span>
    </motion.div>
  );
}

export function SentimentLegend() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sentiment-posBg px-2.5 py-1 text-sentiment-posText">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sentiment-pos" /> Positive
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sentiment-neuBg px-2.5 py-1 text-sentiment-neuText">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sentiment-neu" /> Neutral
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sentiment-negBg px-2.5 py-1 text-sentiment-negText">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sentiment-neg" /> Negative
      </span>
    </div>
  );
}

export function AspectSentimentChart({
  items,
  onSelectAspect,
}: {
  items: AspectBreakdown[];
  onSelectAspect?: (aspectId: string) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="py-8 text-center text-[13px] text-[#636D7C]">
        Belum ada distribusi aspek untuk ditampilkan.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <button
          key={item.aspect_id}
          type="button"
          onClick={() => onSelectAspect?.(item.aspect_id)}
          className="group block min-h-[44px] w-full rounded-[10px] border border-transparent p-2 text-left transition-colors hover:border-[#C9D7FA] hover:bg-[#EEF3FE]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
        >
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[14px]">
            <span className="font-bold text-[#1B2430] group-hover:text-[#2F5BEA]">
              {item.name}
            </span>
            <span className="text-[13px] text-[#535B68] tabular-nums">
              {item.total} clauses ·{" "}
              <span className="font-bold text-[#B3361F]">{item.negative_pct}% negative</span>
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
            {item.positive_pct > 0 ? (
              <div
                style={{ width: `${item.positive_pct}%` }}
                className="bg-[#1F7A4D]"
                title={`Positive: ${item.positive} (${item.positive_pct}%)`}
              />
            ) : null}
            {item.neutral_pct > 0 ? (
              <div
                style={{ width: `${item.neutral_pct}%` }}
                className="bg-[#636D7C]"
                title={`Neutral: ${item.neutral} (${item.neutral_pct}%)`}
              />
            ) : null}
            {item.negative_pct > 0 ? (
              <div
                style={{ width: `${item.negative_pct}%` }}
                className="bg-[#B3361F]"
                title={`Negative: ${item.negative} (${item.negative_pct}%)`}
              />
            ) : null}
          </div>
        </button>
      ))}
    </div>
  );
}

export function TrendChart({ data }: { data: TrendPoint[] }) {
  if (data.length === 0) return null;
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E3E7ED" vertical={false} />
          <XAxis dataKey="period" tick={{ fontSize: 12, fill: "#5B6573" }} />
          <YAxis tick={{ fontSize: 12, fill: "#5B6573" }} allowDecimals={false} />
          <Tooltip
            contentStyle={{
              borderRadius: 8,
              border: "1px solid #E3E7ED",
              fontSize: 13,
            }}
          />
          <Bar dataKey="positive" name="Positive" stackId="a" fill="#1F7A4D" />
          <Bar dataKey="neutral" name="Neutral" stackId="a" fill="#636D7C" />
          <Bar dataKey="negative" name="Negative" stackId="a" fill="#B3361F" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ExecutiveSessionChart({
  sessions,
  onSelectSession,
}: {
  sessions: ExecutiveSessionRow[];
  onSelectSession?: (sessionId: string) => void;
}) {
  if (sessions.length === 0) {
    return (
      <div className="py-8 text-center text-[13px] text-ink-muted">
        Belum ada sesi analisis selesai untuk dibandingkan.
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {sessions.map((s) => (
        <button
          key={s.session_id}
          type="button"
          onClick={() => onSelectSession?.(s.session_id)}
          className="group block min-h-[44px] w-full rounded-[20px] px-4 py-3.5 text-left transition-colors duration-200 hover:bg-mist-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[14px]">
            <span className="inline-flex items-center gap-2 font-bold text-ink-primary transition-colors group-hover:text-sky-deep">
              {s.name}
              <span
                aria-hidden="true"
                className="hidden items-center gap-1 text-[12px] font-semibold text-sky-deep opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 sm:inline-flex"
              >
                buka Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </span>
            <span className="text-[13px] text-ink-muted tabular-nums">
              {s.total_units} klausa ·{" "}
              <span className="font-bold text-sentiment-posText">{s.positive_pct}% pos</span> ·{" "}
              <span className="font-bold text-sentiment-negText">{s.negative_pct}% neg</span>
            </span>
          </div>
          <div className="flex h-3 w-full gap-[3px]">
            {s.positive_pct > 0 ? (
              <SentimentSegment
                pct={s.positive_pct}
                colorClass="bg-sentiment-pos"
                tooltip={`Positive · ${s.positive_pct}% dari ${s.total_units} klausa`}
              />
            ) : null}
            {s.neutral_pct > 0 ? (
              <SentimentSegment
                pct={s.neutral_pct}
                colorClass="bg-sentiment-neu"
                tooltip={`Neutral · ${s.neutral_pct}% dari ${s.total_units} klausa`}
                delay={0.1}
              />
            ) : null}
            {s.negative_pct > 0 ? (
              <SentimentSegment
                pct={s.negative_pct}
                colorClass="bg-sentiment-neg"
                tooltip={`Negative · ${s.negative_pct}% dari ${s.total_units} klausa`}
                delay={0.2}
              />
            ) : null}
          </div>
        </button>
      ))}
    </div>
  );
}
