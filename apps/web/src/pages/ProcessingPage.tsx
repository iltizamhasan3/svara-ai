import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { Card, PrimaryButton, WorkflowStepper } from "../components/ui";
import {
  getSessionDetail,
  startAnalyzeSentiment,
  startDiscoverAspects,
  subscribeSessionEvents,
} from "../lib/api";
import { Sparkle, WaveDivider } from "../components/decor";
import { PageTransition } from "../lib/motion";
import type { Session } from "../lib/types";

const STAGES = [
  { key: "seg", label: "Preprocessing & Segmentasi Klausa", minProgress: 10 },
  { key: "disc", label: "Penemuan Aspek & Kata Kunci (Domain-Agnostic)", minProgress: 35 },
  { key: "review", label: "Review Aspek oleh Pengguna", minProgress: 50 },
  { key: "sent", label: "Analisis Sentimen Ensemble IndoBERT ONNX", minProgress: 70 },
  { key: "agg", label: "Agregasi Dashboard & Top Negative Issues", minProgress: 92 },
];

export function ProcessingPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<Session | null>(null);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState("Menghubungkan ke server…");
  const [status, setStatus] = useState<Session["status"]>("discovering");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    async function syncInitial() {
      if (!id) return;
      try {
        const detail = await getSessionDetail(id);
        if (cancelled) return;
        setSession(detail.session);
        setProgress(detail.session.progress);
        setStageText(detail.session.current_stage);
        setStatus(detail.session.status);
        setErrorMsg(detail.session.error_message);

        if (detail.session.status === "review_aspects") {
          navigate(`/analyses/${id}/review-aspects`, { replace: true });
        } else if (detail.session.status === "completed") {
          navigate(`/analyses/${id}`, { replace: true });
        }
      } catch {
        // wait for SSE or retry
      }
    }

    void syncInitial();

    const unsub = subscribeSessionEvents(id, (evt) => {
      if (cancelled) return;
      setStatus(evt.status);
      setProgress(evt.progress);
      setStageText(evt.stage);
      if (evt.error_message) setErrorMsg(evt.error_message);

      if (evt.status === "review_aspects") {
        setTimeout(() => navigate(`/analyses/${id}/review-aspects`, { replace: true }), 400);
      } else if (evt.status === "completed") {
        setTimeout(() => navigate(`/analyses/${id}`, { replace: true }), 400);
      }
    });

    const poll = setInterval(() => {
      void syncInitial();
    }, 2500);

    return () => {
      cancelled = true;
      unsub();
      clearInterval(poll);
    };
  }, [id, navigate]);

  async function handleRetry() {
    if (!id) return;
    setErrorMsg("");
    try {
      if (progress < 50) {
        await startDiscoverAspects(id);
        setStatus("discovering");
      } else {
        await startAnalyzeSentiment(id);
        setStatus("analyzing");
      }
    } catch (err) {
      setStatus("failed");
      setErrorMsg(err instanceof Error ? err.message : "Gagal menjalankan ulang analisis.");
    }
  }

  return (
    <PageTransition className="mx-auto max-w-2xl space-y-6">
      <WorkflowStepper currentStep={progress < 50 ? 2 : 3} />

      <div className="relative overflow-hidden rounded-[28px] bg-mist-soft px-5 pb-5 pt-6 shadow-soft sm:px-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-20 h-52 w-52 rounded-full bg-white/50"
        />
        <Sparkle className="pointer-events-none absolute right-7 top-6 h-5 w-5 text-sand" />
        <div className="relative">
          <h1 className="text-[22px] font-extrabold tracking-tight text-ink-primary sm:text-[26px]">
            {session?.name || "Processing Analysis"}
          </h1>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-secondary">
            Analisis sedang diproses oleh ML Engine. Progres diperbarui otomatis secara real-time.
          </p>
        </div>
        <WaveDivider className="relative mt-5 text-sky/70" />
      </div>

      <Card className="space-y-6 rounded-[26px] border-0 p-5 sm:p-7">
        <div className="flex items-center justify-between gap-4" role="status" aria-live="polite">
          <div className="flex min-w-0 items-center gap-4">
            {/* Loader bertema sparkle: berputar selama proses, diam saat gagal */}
            <span aria-hidden="true" className="relative flex h-14 w-14 shrink-0 items-center justify-center">
              <span
                className={`absolute inset-0 rounded-full border-[3px] border-mist ${
                  status === "failed" ? "" : "border-t-navy motion-safe:animate-spin"
                }`}
              />
              <Sparkle
                twinkle={status !== "failed"}
                className={`h-6 w-6 ${status === "failed" ? "text-sentiment-neg" : "text-sand"}`}
              />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] font-bold uppercase tracking-wide text-ink-muted">
                Progres saat ini
              </div>
              <div className="mt-1 text-[15px] font-semibold text-ink-primary">{stageText}</div>
            </div>
          </div>
          <div className="shrink-0 text-[30px] font-extrabold text-ink-primary tabular-nums sm:text-[36px]">
            {progress}%
          </div>
        </div>

        <div className="h-3.5 w-full overflow-hidden rounded-full bg-mist-soft">
          <div
            className={`relative h-full overflow-hidden rounded-full transition-[width] duration-700 ease-out ${
              status === "failed" ? "bg-sentiment-neg" : "bg-gradient-to-r from-navy to-sky"
            }`}
            style={{ width: `${Math.max(4, progress)}%` }}
          >
            <span
              aria-hidden="true"
              className={`absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent ${
                status === "failed" ? "hidden" : "motion-safe:animate-shimmer"
              }`}
            />
          </div>
        </div>

        <div className="relative space-y-1.5">
          <span
            aria-hidden="true"
            className="absolute bottom-6 left-[27px] top-6 w-[2px] rounded-full bg-sand-line"
          />
          {STAGES.map((st, idx) => {
            const nextThreshold = STAGES[idx + 1]?.minProgress ?? 100;
            const isDone = progress >= nextThreshold || status === "completed";
            const isCurrent = !isDone && progress >= st.minProgress && status !== "failed";
            return (
              <div
                key={st.key}
                className={`relative flex items-center justify-between gap-3 rounded-[18px] px-3 py-2.5 text-[14px] transition-colors duration-300 ${
                  isCurrent ? "bg-mist-soft" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      isDone
                        ? "bg-sentiment-posBg text-sentiment-posText"
                        : isCurrent
                          ? "bg-navy text-sand shadow-soft"
                          : "bg-cream text-ink-muted"
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : isCurrent ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </span>
                  <span
                    className={
                      isDone || isCurrent ? "font-bold text-ink-primary" : "text-ink-muted"
                    }
                  >
                    {st.label}
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                    isDone
                      ? "bg-sentiment-posBg text-sentiment-posText"
                      : isCurrent
                        ? "bg-white text-sky-deep"
                        : "text-ink-muted"
                  }`}
                >
                  {isDone ? "Selesai" : isCurrent ? "Diproses" : "Menunggu"}
                </span>
              </div>
            );
          })}
        </div>

        {status === "failed" ? (
          <div
            role="alert"
            aria-live="polite"
            className="flex items-start gap-3 rounded-[18px] bg-sentiment-negBg p-4 text-[14px] text-sentiment-negText"
          >
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-bold">Analisis gagal dijalankan</div>
              <div className="mt-0.5 text-[13px]">{errorMsg || "Terjadi kesalahan pada ML Engine."}</div>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-between gap-3 border-t border-sand-line pt-5">
          <Link
            to="/workspace"
            className="inline-flex h-[44px] items-center justify-center rounded-full border border-sky bg-white px-5 text-[14px] font-semibold text-ink-primary transition-[background-color,transform] duration-200 hover:bg-mist-soft motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink"
          >
            Kembali ke Workspace
          </Link>
          {status === "failed" ? (
            <PrimaryButton onClick={() => void handleRetry()}>Coba Lagi</PrimaryButton>
          ) : null}
        </div>
      </Card>
    </PageTransition>
  );
}
