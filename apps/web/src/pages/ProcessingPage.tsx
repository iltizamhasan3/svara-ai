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

      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight text-[#14181F] sm:text-[26px]">
          {session?.name || "Processing Analysis"}
        </h1>
        <p className="mt-0.5 text-[14px] text-[#535B68]">
          Analisis sedang diproses oleh ML Engine. Progres diperbarui otomatis secara real-time.
        </p>
      </div>

      <Card className="space-y-6">
        <div className="flex items-end justify-between" role="status" aria-live="polite">
          <div>
            <div className="text-[13px] font-bold text-[#5B6573]">Progres saat ini</div>
            <div className="mt-1 text-[14px] text-[#1B2430]">{stageText}</div>
          </div>
          <div className="text-[24px] font-bold text-[#2F5BEA] tabular-nums sm:text-[28px]">{progress}%</div>
        </div>

        <div className="h-3 w-full overflow-hidden rounded-full bg-[#E4ECFD]">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              status === "failed" ? "bg-[#B3361F]" : "bg-[#2F5BEA]"
            }`}
            style={{ width: `${Math.max(4, progress)}%` }}
          />
        </div>

        <div className="space-y-3 border-t border-[#E3E7ED] pt-4">
          {STAGES.map((st, idx) => {
            const nextThreshold = STAGES[idx + 1]?.minProgress ?? 100;
            const isDone = progress >= nextThreshold || status === "completed";
            const isCurrent = !isDone && progress >= st.minProgress && status !== "failed";
            return (
              <div key={st.key} className="flex items-center justify-between gap-2 text-[14px]">
                <div className="flex items-center gap-2.5">
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F7A4D]" aria-hidden="true" />
                  ) : isCurrent ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#2F5BEA]" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[#CBD2DC]" aria-hidden="true" />
                  )}
                  <span className={isDone || isCurrent ? "font-bold text-[#1B2430]" : "text-[#636D7C]"}>
                    {st.label}
                  </span>
                </div>
                <span className="shrink-0 text-[12px] text-[#5B6573]">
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
            className="flex items-start gap-3 rounded-[10px] border border-[#FBE7E3] bg-[#FBE7E3] p-4 text-[14px] text-[#9A2B16]"
          >
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-bold">Analisis gagal dijalankan</div>
              <div className="mt-0.5 text-[13px]">{errorMsg || "Terjadi kesalahan pada ML Engine."}</div>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-between gap-3 border-t border-[#E3E7ED] pt-4">
          <Link
            to="/workspace"
            className="inline-flex h-[44px] items-center justify-center rounded-[10px] border border-[#D1D5DB] bg-white px-4 text-[14px] font-semibold text-[#111827] transition-colors hover:bg-[#F9FAFB] active:bg-[#F3F4F6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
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
