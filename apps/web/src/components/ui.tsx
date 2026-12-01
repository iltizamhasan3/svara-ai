import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { X } from "lucide-react";
import { formatSentimentLabel, formatStatusLabel } from "../lib/format";
import type { SentimentLabel, SessionStatus } from "../lib/types";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[12px] border border-[#E3E7ED] bg-white p-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  tone = "default",
}: {
  label: string;
  value: string;
  sublabel?: string;
  tone?: "default" | "positive" | "neutral" | "negative";
}) {
  const toneClass =
    tone === "positive"
      ? "text-[#1F7A4D]"
      : tone === "negative"
        ? "text-[#B3361F]"
        : tone === "neutral"
          ? "text-[#5B6573]"
          : "text-[#1B2430]";

  return (
    <div className="rounded-[12px] border border-[#E3E7ED] bg-white px-5 py-4">
      <div className="text-[13px] text-[#5B6573]">{label}</div>
      <div className={`mt-1 text-[22px] font-bold leading-tight tabular-nums sm:text-[28px] ${toneClass}`}>
        {value}
      </div>
      {sublabel ? (
        <div className="mt-1 text-[12px] text-[#636D7C] tabular-nums">{sublabel}</div>
      ) : null}
    </div>
  );
}

export function PrimaryButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex h-[44px] items-center justify-center gap-2 rounded-[8px] bg-[#2F5BEA] px-4 text-[14px] font-bold text-white transition-colors hover:bg-[#2347B8] active:bg-[#1C3AA0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[#CBD2DC] bg-white px-4 text-[14px] font-bold text-[#1B2430] transition-colors hover:bg-[#F7F8FA] active:bg-[#EEF0F3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex h-[44px] items-center justify-center gap-2 rounded-[8px] bg-[#B3361F] px-4 text-[14px] font-bold text-white transition-colors hover:bg-[#9A2B16] active:bg-[#822211] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B3361F] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function TextInput({
  className = "",
  autoComplete = "off",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      autoComplete={autoComplete}
      {...props}
      className={`h-[44px] rounded-[8px] border border-[#CBD2DC] bg-white px-3 text-[14px] text-[#1B2430] placeholder:text-[#636D7C] transition-colors focus-visible:border-[#2F5BEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5BEA]/30 ${className}`}
    />
  );
}

export function SelectInput({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`h-[44px] rounded-[8px] border border-[#CBD2DC] bg-white px-3 text-[14px] text-[#1B2430] transition-colors focus-visible:border-[#2F5BEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5BEA]/30 ${className}`}
    >
      {children}
    </select>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      aria-live="polite"
      className="rounded-[10px] border border-[#FBE7E3] bg-[#FBE7E3] px-4 py-3 text-[14px] text-[#9A2B16]"
    >
      {message}
    </div>
  );
}

export function StatusPill({ status }: { status: SessionStatus }) {
  const styles =
    status === "completed"
      ? "bg-[#E3F4EA] text-[#14633B]"
      : status === "failed"
        ? "bg-[#FBE7E3] text-[#9A2B16]"
        : status === "discovering" || status === "analyzing" || status === "review_aspects"
          ? "bg-[#E4ECFD] text-[#2347B8]"
          : "bg-[#EEF0F3] text-[#5B6573]";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-bold ${styles}`}
    >
      {formatStatusLabel(status)}
    </span>
  );
}

export function SentimentBadge({ sentiment }: { sentiment: SentimentLabel }) {
  const styles =
    sentiment === "positive"
      ? "bg-[#E3F4EA] text-[#14633B]"
      : sentiment === "negative"
        ? "bg-[#FBE7E3] text-[#9A2B16]"
        : "bg-[#EEF0F3] text-[#5B6573]";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-bold ${styles}`}
    >
      {formatSentimentLabel(sentiment)}
    </span>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidthClass = "max-w-[460px]",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocused?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`max-h-[90vh] w-full overflow-y-auto overscroll-contain ${maxWidthClass} rounded-[12px] border border-[#E3E7ED] bg-white p-6 shadow-lg`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="text-[16px] font-bold text-[#1B2430]">{title}</h3>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-[#5B6573] transition-colors hover:bg-[#EEF0F3] hover:text-[#1B2430] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function LoadingSpinner({ label = "Memuat data…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-3 py-16 text-[14px] text-[#5B6573]"
    >
      <div
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-[#C9D7FA] border-t-[#2F5BEA]"
      />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[#CBD2DC] bg-white px-6 py-12 text-center">
      <div className="text-[16px] font-bold text-[#1B2430]">{title}</div>
      <p className="mt-1 max-w-md text-[14px] text-[#5B6573]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
