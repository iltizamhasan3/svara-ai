import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { BarChart3, Telescope } from "lucide-react";
import { APPLE_SPRING } from "../lib/motion";
import type { Session } from "../lib/types";
import { Sparkle, WaveDivider } from "./decor";
import { WorkflowStepper } from "./ui";

// Header sesi yang dipakai bersama oleh Dashboard dan Aspect Explorer, supaya susunannya
// identik: stepper, band judul (info di kiri, aksi di kanan), lalu baris pindah tampilan.
// Murni tampilan: tujuan link tetap /analyses/:id dan /analyses/:id/aspects.
export function SessionHeader({
  sessionId,
  active,
  title,
  meta,
  actions,
  toolbar,
}: {
  sessionId: string;
  active: "dashboard" | "explorer";
  title: string;
  meta: ReactNode;
  actions: ReactNode;
  toolbar?: ReactNode;
}) {
  const views = [
    { key: "dashboard", label: "Dashboard", to: `/analyses/${sessionId}`, icon: BarChart3 },
    { key: "explorer", label: "Aspect Explorer", to: `/analyses/${sessionId}/aspects`, icon: Telescope },
  ] as const;

  return (
    <div className="space-y-5">
      <WorkflowStepper currentStep={4} />

      <div className="relative overflow-hidden rounded-[28px] bg-mist-soft px-5 pb-5 pt-6 shadow-soft sm:px-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 h-60 w-60 rounded-full bg-white/50"
        />
        <Sparkle className="pointer-events-none absolute right-7 top-5 h-5 w-5 text-sand" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] font-bold uppercase tracking-wide text-sky-deep">
              Hasil analisis
            </p>
            <h1 className="mt-1 text-[22px] font-extrabold tracking-tight text-ink-primary sm:text-[28px]">
              {title}
            </h1>
            <p className="mt-1 text-[13px] text-ink-secondary tabular-nums">{meta}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
        <WaveDivider className="relative mt-5 text-sky/70" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-white p-1 shadow-soft">
          {views.map((view) => {
            const Icon = view.icon;
            const isActive = view.key === active;
            const inner = (
              <>
                {isActive ? (
                  <motion.span
                    layoutId="session-view-pill"
                    transition={APPLE_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-navy shadow-soft"
                  />
                ) : null}
                <Icon className="relative h-4 w-4" aria-hidden="true" />
                <span className="relative">{view.label}</span>
              </>
            );
            const base =
              "relative inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold";
            return isActive ? (
              <span key={view.key} className={`${base} text-white`}>
                {inner}
              </span>
            ) : (
              <Link
                key={view.key}
                to={view.to}
                className={`${base} text-ink-muted transition-colors hover:text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink`}
              >
                {inner}
              </Link>
            );
          })}
        </div>
        {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
      </div>
    </div>
  );
}

// Tombol aksi header (pil) untuk tautan ekspor; gaya seragam di kedua halaman.
export const SESSION_ACTION_LINK =
  "inline-flex h-[44px] items-center gap-2 rounded-full border border-sky bg-white px-5 text-[14px] font-semibold text-ink-primary transition-[background-color,border-color,transform] duration-200 hover:border-sky-ink hover:bg-mist-soft motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink";
export const SESSION_ACTION_LINK_PRIMARY =
  "inline-flex h-[44px] items-center gap-2 rounded-full bg-navy px-5 text-[14px] font-semibold text-white shadow-soft transition-[background-color,transform] duration-200 hover:bg-navy-deep motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink";

// Isi modal Session Info yang sama untuk Dashboard dan Explorer.
export function SessionInfoDetails({ session }: { session: Session }) {
  const rows = [
    { label: "Source file", value: session.filename, mono: true },
    { label: "Feedback column", value: session.text_column, mono: true },
    {
      label: "Rows read / valid / skipped",
      value: `${session.total_rows} / ${session.valid_rows} / ${session.skipped_rows}`,
      mono: false,
    },
  ];
  return (
    <div className="space-y-3 text-[14px] text-ink-secondary">
      <div className="divide-y divide-sand-line overflow-hidden rounded-[18px] bg-white shadow-soft">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="text-[13px] text-ink-muted">{row.label}</span>
            <strong className={`text-ink-primary tabular-nums ${row.mono ? "font-mono text-[13px]" : ""}`}>
              {row.value}
            </strong>
          </div>
        ))}
      </div>
      <div className="rounded-[18px] bg-mist-soft px-4 py-3 text-[13px] leading-relaxed">
        <strong className="text-ink-primary">AI Engine:</strong> ONNX Runtime CPU (Hybrid
        Semantic-Lexical Aspect Discovery + Calibrated IndoBERT-Large + IndoBERT-Base INT8 Ensemble)
      </div>
    </div>
  );
}
