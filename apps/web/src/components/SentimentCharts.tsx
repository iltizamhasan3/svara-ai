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
import { useTheme } from "./ThemeContext";
import type { AspectBreakdown, ExecutiveSessionRow, TrendPoint } from "../lib/types";

// Satu segmen bar sentimen: membulat, terisi pelan saat terlihat, tooltip saat di-hover.
// Tooltip disembunyikan dengan display:none agar tidak menambah lebar halaman di HP.
export function SentimentSegment({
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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-secondary">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sentiment-pos" /> Positive
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sentiment-neu" /> Neutral
      </span>
      <span className="inline-flex items-center gap-1.5">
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
      <div className="py-8 text-center text-[13px] text-ink-muted">
        Belum ada distribusi aspek untuk ditampilkan.
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {items.map((item) => (
        <button
          key={item.aspect_id}
          type="button"
          onClick={() => onSelectAspect?.(item.aspect_id)}
          className="group block min-h-[44px] w-full rounded-[18px] px-3 py-3 text-left transition-colors duration-200 hover:bg-mist-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink"
        >
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-[14px]">
            <span className="font-bold text-ink-primary transition-colors group-hover:text-sky-deep">
              {item.name}
            </span>
            <span className="inline-flex items-center gap-2 text-[13px] text-ink-muted tabular-nums">
              {item.total} clauses ·{" "}
              <span className="font-bold text-sentiment-negText">{item.negative_pct}% negative</span>
              <ArrowRight
                aria-hidden="true"
                className="hidden h-4 w-4 text-sky-deep opacity-0 transition-[opacity,transform] duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:-translate-x-1 motion-safe:group-hover:translate-x-0 sm:block"
              />
            </span>
          </div>
          <div className="flex h-4 w-full gap-[3px]">
            {item.positive_pct > 0 ? (
              <SentimentSegment
                pct={item.positive_pct}
                colorClass="bg-sentiment-pos"
                title={`Positive: ${item.positive} (${item.positive_pct}%)`}
                tooltip={`Positive · ${item.positive} klausa (${item.positive_pct}%)`}
              />
            ) : null}
            {item.neutral_pct > 0 ? (
              <SentimentSegment
                pct={item.neutral_pct}
                colorClass="bg-sentiment-neu"
                title={`Neutral: ${item.neutral} (${item.neutral_pct}%)`}
                tooltip={`Neutral · ${item.neutral} klausa (${item.neutral_pct}%)`}
                delay={0.1}
              />
            ) : null}
            {item.negative_pct > 0 ? (
              <SentimentSegment
                pct={item.negative_pct}
                colorClass="bg-sentiment-neg"
                title={`Negative: ${item.negative} (${item.negative_pct}%)`}
                tooltip={`Negative · ${item.negative} klausa (${item.negative_pct}%)`}
                delay={0.2}
              />
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] text-ink-muted tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sentiment-pos" />
              {item.positive} positive
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sentiment-neu" />
              {item.neutral} neutral
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sentiment-neg" />
              {item.negative} negative
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const reduceMotion = useReducedMotion();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  if (data.length === 0) return null;
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid strokeDasharray="4 4" stroke={isDark ? "#3b4a60" : "#E6DCCF"} vertical={false} />
          <XAxis
            dataKey="period"
            tick={{ fontSize: 12, fill: isDark ? "#b4bfd0" : "#4A5478" }}
            axisLine={{ stroke: isDark ? "#3b4a60" : "#E6DCCF" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 12, fill: isDark ? "#b4bfd0" : "#4A5478" }}
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: isDark ? "#25354b" : "#E6F0FA", radius: 10 }}
            contentStyle={{
              backgroundColor: isDark ? "#1b2638" : "#ffffff",
              borderRadius: 16,
              border: isDark ? "1px solid #3b4a60" : "none",
              boxShadow: "0 18px 36px -16px rgba(29,42,87,0.35)",
              fontSize: 13,
              color: isDark ? "#e5eaf3" : "#1D2A57",
              padding: "10px 14px",
            }}
            labelStyle={{ fontWeight: 700, color: isDark ? "#e5eaf3" : "#1D2A57", marginBottom: 4 }}
          />
          <Bar dataKey="positive" name="Positive" stackId="a" fill="#2E7A57" animationDuration={900} isAnimationActive={!reduceMotion} />
          <Bar dataKey="neutral" name="Neutral" stackId="a" fill="#6792CC" animationDuration={900} isAnimationActive={!reduceMotion} />
          <Bar
            dataKey="negative"
            name="Negative"
            stackId="a"
            fill="#B24A3B"
            radius={[8, 8, 0, 0]}
            animationDuration={900} isAnimationActive={!reduceMotion}
          />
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
