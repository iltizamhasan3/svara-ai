import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AspectBreakdown, ExecutiveSessionRow, TrendPoint } from "../lib/types";

export function SentimentLegend() {
  return (
    <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#535B68]">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-[#1F7A4D]" /> Positive
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-[#636D7C]" /> Neutral
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-[#B3361F]" /> Negative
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
      <div className="py-8 text-center text-[13px] text-[#636D7C]">
        Belum ada sesi analisis selesai untuk dibandingkan.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {sessions.map((s) => (
        <button
          key={s.session_id}
          type="button"
          onClick={() => onSelectSession?.(s.session_id)}
          className="group block min-h-[44px] w-full rounded-[10px] border border-transparent p-2 text-left transition-colors hover:border-[#C9D7FA] hover:bg-[#EEF3FE]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
        >
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[14px]">
            <span className="font-bold text-[#1B2430] group-hover:text-[#2F5BEA]">
              {s.name}
            </span>
            <span className="text-[13px] text-[#5B6573] tabular-nums">
              {s.total_units} klausa ·{" "}
              <span className="font-bold text-[#1F7A4D]">{s.positive_pct}% pos</span> ·{" "}
              <span className="font-bold text-[#B3361F]">{s.negative_pct}% neg</span>
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#EEF0F3]">
            {s.positive_pct > 0 ? (
              <div style={{ width: `${s.positive_pct}%` }} className="bg-[#1F7A4D]" />
            ) : null}
            {s.neutral_pct > 0 ? (
              <div style={{ width: `${s.neutral_pct}%` }} className="bg-[#636D7C]" />
            ) : null}
            {s.negative_pct > 0 ? (
              <div style={{ width: `${s.negative_pct}%` }} className="bg-[#B3361F]" />
            ) : null}
          </div>
        </button>
      ))}
    </div>
  );
}
