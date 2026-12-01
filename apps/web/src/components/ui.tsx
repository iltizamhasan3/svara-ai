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
        "rounded-[14px] border border-[#E2E0D8] bg-white p-5 transition-colors",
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
                  "inline-flex items-center gap-2 rounded-[10px] border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                  isCompleted
                    ? "border-[#CBE5D6] bg-[#E3F4EA] text-[#14633B]"
                    : isCurrent
                      ? "border-[#14181F] bg-[#14181F] text-white"
                      : "border-[#E2E0D8] bg-white text-[#535B68]"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums",
                    isCompleted
                      ? "bg-[#1F7A4D] text-white"
                      : isCurrent
                        ? "bg-[#2F5BEA] text-white"
                        : "bg-[#EFECE6] text-[#535B68]"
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
                    item.step < currentStep ? "bg-[#1F7A4D]" : "bg-[#D5D2C8]"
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
  return <div aria-hidden="true" className={cn("animate-pulse rounded-[10px] bg-[#E8E6DE]", className)} />;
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
          : "text-[#111827]";

  return (
    <div className="rounded-[14px] border border-[#E5E7EB] bg-white px-5 py-4 transition-colors hover:border-[#D1D5DB]">
      <div className="text-[13px] font-medium text-[#5B6573]">{label}</div>
      <div
        className={cn(
          "mt-1 text-[22px] font-bold leading-tight tracking-tight tabular-nums sm:text-[28px]",
          toneClass
        )}
      >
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
      className={cn(
        "inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#2F5BEA] px-4 text-[14px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#2347B8] active:scale-[0.985] active:bg-[#1C3AA0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] disabled:cursor-not-allowed disabled:opacity-50",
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
        "inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] border border-[#D1D5DB] bg-white px-4 text-[14px] font-semibold text-[#111827] transition-[background-color,border-color,transform] duration-150 hover:border-[#9CA3AF] hover:bg-[#F9FAFB] active:scale-[0.985] active:bg-[#F3F4F6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] disabled:cursor-not-allowed disabled:opacity-50",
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
        "inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#B3361F] px-4 text-[14px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#9A2B16] active:scale-[0.985] active:bg-[#822211] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B3361F] disabled:cursor-not-allowed disabled:opacity-50",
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
        "h-[44px] rounded-[10px] border border-[#D1D5DB] bg-white px-3.5 text-[14px] text-[#111827] placeholder:text-[#636D7C] transition-colors focus-visible:border-[#2F5BEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5BEA]/25",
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
        "h-[44px] rounded-[10px] border border-[#D1D5DB] bg-white px-3.5 text-[14px] text-[#111827] transition-colors focus-visible:border-[#2F5BEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5BEA]/25",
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
      className="rounded-[12px] border border-[#F3C6BD] bg-[#FBE7E3] px-4 py-3 text-[14px] text-[#9A2B16]"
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
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
        styles
      )}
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
                className="fixed inset-0 z-50 bg-[#111827]/35 overscroll-contain"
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
                    "max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-[16px] border border-[#E5E7EB] bg-white p-6 shadow-[0_20px_50px_rgba(17,24,39,0.16)] focus:outline-none",
                    maxWidthClass
                  )}
                >
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <Dialog.Title className="text-[17px] font-bold text-[#111827]">
                      {title}
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        aria-label="Tutup modal"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[#5B6573] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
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
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
      <div className="text-[16px] font-bold text-[#111827]">{title}</div>
      <p className="mt-1 max-w-md text-[14px] text-[#5B6573]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
