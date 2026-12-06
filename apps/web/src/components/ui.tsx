import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { Check, X } from "lucide-react";
import { formatSentimentLabel, formatStatusLabel } from "../lib/format";
import { APPLE_EASE, APPLE_SPRING } from "../lib/motion";
import { cn } from "../lib/utils";
import { Sparkle } from "./decor";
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
      className={cn(
        "rounded-[18px] border border-[#E6DCCF] bg-white p-5 shadow-soft transition-[box-shadow,border-color] duration-300 hover:shadow-lift",
        className
      )}
    >
      {children}
    </div>
  );
}

const WORKFLOW_STEPS = [
  { step: 1, label: "Upload" },
  { step: 2, label: "Aspect Discovery" },
  { step: 3, label: "Aspect Review" },
  { step: 4, label: "Dashboard" },
];

export function WorkflowStepper({ currentStep }: { currentStep: 1 | 2 | 3 | 4 }) {
  return (
    <nav aria-label="Analysis workflow progress" className="overflow-x-auto pb-1">
      <ol className="flex min-w-max items-center gap-2">
        {WORKFLOW_STEPS.map((item, idx) => {
          const isCompleted = item.step < currentStep;
          const isCurrent = item.step === currentStep;
          return (
            <li key={item.step} className="flex items-center gap-2">
              <div
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors",
                  isCompleted
                    ? "border-[#C5DFCD] bg-[#E2F0E6] text-[#276B4C]"
                    : isCurrent
                      ? "border-[#1D2A57] bg-[#1D2A57] text-white shadow-soft"
                      : "border-[#E6DCCF] bg-white text-[#55607F]"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums",
                    isCompleted
                      ? "bg-[#276B4C] text-white"
                      : isCurrent
                        ? "bg-[#C4DBF2] text-[#1D2A57]"
                        : "bg-[#F3ECE5] text-[#55607F]"
                  )}
                >
                  {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : item.step}
                </span>
                <span>{item.label}</span>
              </div>
              {idx < WORKFLOW_STEPS.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-[1.5px] w-5 sm:w-8",
                    item.step < currentStep ? "bg-[#2E7A57]" : "bg-[#D7C0AA]"
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-[12px] bg-[#ECE0D3]", className)} />;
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
      ? "text-[#276B4C]"
      : tone === "negative"
        ? "text-[#A23F31]"
        : tone === "neutral"
          ? "text-[#4F5F7F]"
          : "text-[#1D2A57]";

  return (
    <div className="rounded-[18px] border border-[#E6DCCF] bg-white px-5 py-4 shadow-soft transition-[box-shadow,transform,border-color] duration-300 hover:border-[#D7C0AA] hover:shadow-lift motion-safe:hover:-translate-y-0.5">
      <div className="text-[13px] font-medium text-[#55607F]">{label}</div>
      <div
        className={cn(
          "mt-1 text-[22px] font-bold leading-tight tracking-tight tabular-nums sm:text-[28px]",
          toneClass
        )}
      >
        {value}
      </div>
      {sublabel ? (
        <div className="mt-1 text-[12px] text-[#55607F] tabular-nums">{sublabel}</div>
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
      className={cn(
        "inline-flex h-[44px] items-center justify-center gap-2 rounded-full bg-[#1D2A57] px-5 text-[14px] font-semibold text-white shadow-soft transition-[background-color,box-shadow,transform] duration-200 hover:bg-[#152044] hover:shadow-lift motion-safe:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3E65A0] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0",
        className
      )}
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
      className={cn(
        "inline-flex h-[44px] items-center justify-center gap-2 rounded-full border border-[#6792CC] bg-white px-5 text-[14px] font-semibold text-[#1D2A57] transition-[background-color,border-color,box-shadow,transform] duration-200 hover:border-[#3E65A0] hover:bg-[#E6F0FA] hover:shadow-soft motion-safe:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] active:bg-[#C4DBF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3E65A0] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0",
        className
      )}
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
      className={cn(
        "inline-flex h-[44px] items-center justify-center gap-2 rounded-full bg-[#A23F31] px-5 text-[14px] font-semibold text-white shadow-soft transition-[background-color,box-shadow,transform] duration-200 hover:bg-[#8A3427] hover:shadow-lift motion-safe:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A23F31] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0",
        className
      )}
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
      className={cn(
        "h-[44px] rounded-[12px] border border-[#9C8A74] bg-white px-4 text-[14px] text-[#1D2A57] placeholder:text-[#55607F] transition-[border-color,box-shadow] duration-200 hover:border-[#7A5F46] focus-visible:border-[#3E65A0] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C4DBF2]",
        className
      )}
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
      className={cn(
        "h-[44px] rounded-[12px] border border-[#9C8A74] bg-white px-4 text-[14px] text-[#1D2A57] transition-[border-color,box-shadow] duration-200 hover:border-[#7A5F46] focus-visible:border-[#3E65A0] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C4DBF2]",
        className
      )}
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
      className="rounded-[14px] border border-[#EBC3B8] bg-[#F7E3DD] px-4 py-3 text-[14px] text-[#A23F31]"
    >
      {message}
    </div>
  );
}

export function StatusPill({ status }: { status: SessionStatus }) {
  const styles =
    status === "completed"
      ? "bg-[#E2F0E6] text-[#276B4C]"
      : status === "failed"
        ? "bg-[#F7E3DD] text-[#A23F31]"
        : status === "discovering" || status === "analyzing" || status === "review_aspects"
          ? "bg-[#C4DBF2] text-[#1D2A57]"
          : "bg-[#E6EBF3] text-[#4F5F7F]";
  const isActive = status === "discovering" || status === "analyzing" || status === "review_aspects";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
        styles
      )}
    >
      {/* Titik status; berdenyut pelan untuk sesi yang sedang diproses. */}
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        {isActive ? (
          <span className="absolute inline-flex h-full w-full rounded-full bg-current opacity-50 motion-safe:animate-ping" />
        ) : null}
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
      </span>
      {formatStatusLabel(status)}
    </span>
  );
}

export function SentimentBadge({ sentiment }: { sentiment: SentimentLabel }) {
  const styles =
    sentiment === "positive"
      ? "bg-[#E2F0E6] text-[#276B4C]"
      : sentiment === "negative"
        ? "bg-[#F7E3DD] text-[#A23F31]"
        : "bg-[#E6EBF3] text-[#4F5F7F]";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
        styles
      )}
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
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: APPLE_EASE }}
                className="fixed inset-0 z-50 bg-[#1D2A57]/40 backdrop-blur-[2px] overscroll-contain"
              />
            </Dialog.Overlay>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overscroll-contain">
              <Dialog.Content asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={APPLE_SPRING}
                  className={cn(
                    "max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-[22px] border border-[#E6DCCF] bg-[#FAF6F1] p-6 shadow-[0_24px_60px_-12px_rgba(29,42,87,0.32)] focus:outline-none",
                    maxWidthClass
                  )}
                >
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <Dialog.Title className="text-[17px] font-bold text-[#1D2A57]">
                      {title}
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        aria-label="Tutup modal"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#55607F] transition-colors hover:bg-[#E6F0FA] hover:text-[#1D2A57] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#3E65A0]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </Dialog.Close>
                  </div>
                  {children}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export function LoadingSpinner({ label = "Memuat data…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-3 py-16 text-[14px] text-[#4A5478]"
    >
      <div
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-[#C4DBF2] border-t-[#1D2A57]"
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
    <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-[#D7C0AA] bg-[#FAF6F1] px-6 py-12 text-center">
      {/* Ilustrasi ornamen: tumpukan lembar data dengan sparkle */}
      <div aria-hidden="true" className="relative mb-5 h-[68px] w-[104px]">
        <div className="absolute inset-x-3 bottom-0 h-11 -rotate-6 rounded-[14px] bg-[#C4DBF2]" />
        <div className="absolute inset-x-1 bottom-2 h-11 rotate-3 rounded-[14px] bg-white shadow-soft">
          <div className="mx-3 mt-3 h-1.5 w-12 rounded-full bg-[#ECE0D3]" />
          <div className="mx-3 mt-2 h-1.5 w-8 rounded-full bg-[#ECE0D3]" />
        </div>
        <Sparkle className="absolute -top-0.5 right-1 h-5 w-5 text-[#D7C0AA]" />
        <Sparkle className="absolute left-0 top-3 h-3 w-3 text-[#6792CC]" delay={1.1} />
      </div>
      <div className="text-[16px] font-bold text-[#1D2A57]">{title}</div>
      <p className="mt-1.5 max-w-md text-[14px] text-[#4A5478]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
