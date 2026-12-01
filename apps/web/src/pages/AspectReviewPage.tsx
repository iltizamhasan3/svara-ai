import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, GitMerge, Pencil, Plus } from "lucide-react";
import {
  Card,
  ErrorBanner,
  LoadingSpinner,
  Modal,
  PrimaryButton,
  SecondaryButton,
  TextInput,
  WorkflowStepper,
} from "../components/ui";
import {
  getSessionDetail,
  saveConfirmedAspects,
  startAnalyzeSentiment,
} from "../lib/api";
import {
  addManualAspect,
  buildConfirmPayload,
  initDraftAspects,
  mergeDraftAspects,
  parseKeywordInput,
  toggleAspectIncluded,
  updateAspectDraft,
  type AspectDraft,
} from "../lib/aspectReview";
import { APPLE_SPRING, PageTransition } from "../lib/motion";
import type { Session } from "../lib/types";

const SHARE_COLORS = [
  "bg-[#14181F]",
  "bg-[#2F5BEA]",
  "bg-[#1F7A4D]",
  "bg-[#B3361F]",
  "bg-[#636D7C]",
  "bg-[#0F766E]",
  "bg-[#B45309]",
  "bg-[#4338CA]",
];

export function AspectReviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<Session | null>(null);
  const [drafts, setDrafts] = useState<AspectDraft[]>([]);
  const [mergeSelected, setMergeSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [editTarget, setEditTarget] = useState<AspectDraft | null>(null);
  const [editName, setEditName] = useState("");
  const [editKeywords, setEditKeywords] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualKeywords, setManualKeywords] = useState("");

  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeName, setMergeName] = useState("");

  useEffect(() => {
    if (!id) return;
    let active = true;
    getSessionDetail(id)
      .then((detail) => {
        if (!active) return;
        setSession(detail.session);
        setDrafts(initDraftAspects(detail.aspects));
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load candidate aspects.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <LoadingSpinner label="Loading discovered aspects…" />;

  const includedDrafts = drafts.filter((d) => d.included);
  const includedCount = includedDrafts.length;
  const totalDiscoveredUnits = drafts.reduce((acc, d) => acc + d.unitCount, 0);
  const includedUnits = includedDrafts.reduce((acc, d) => acc + d.unitCount, 0);

  function toggleMergeSelect(aspectId: string) {
    setMergeSelected((prev) =>
      prev.includes(aspectId) ? prev.filter((x) => x !== aspectId) : [...prev, aspectId]
    );
  }

  function handleApplyEdit() {
    if (!editTarget || !editName.trim()) return;
    setDrafts((prev) =>
      updateAspectDraft(prev, editTarget.id, {
        name: editName,
        keywords: parseKeywordInput(editKeywords),
      })
    );
    setEditTarget(null);
  }

  function handleApplyMerge() {
    if (mergeSelected.length < 2) return;
    setDrafts((prev) => mergeDraftAspects(prev, mergeSelected, mergeName));
    setMergeSelected([]);
    setMergeName("");
    setMergeOpen(false);
  }

  function handleApplyAddManual() {
    if (!manualName.trim()) return;
    setDrafts((prev) => addManualAspect(prev, manualName, manualKeywords));
    setManualName("");
    setManualKeywords("");
    setAddOpen(false);
  }

  async function handleConfirmAndAnalyze() {
    if (!id) return;
    const payload = buildConfirmPayload(drafts);
    if (payload.length === 0) {
      setError("Pilih minimal satu aspek sebelum menjalankan analisis sentimen.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await saveConfirmedAspects(id, payload);
      await startAnalyzeSentiment(id);
      navigate(`/analyses/${id}/processing`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start sentiment analysis.");
      setSubmitting(false);
    }
  }

  return (
    <PageTransition className="space-y-6 pb-8">
      <WorkflowStepper currentStep={3} />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-[#14181F] sm:text-[26px]">
            Aspect Review: {session?.name}
          </h1>
          <p className="mt-0.5 text-[14px] text-[#535B68]">
            Tinjau topik yang ditemukan model, ubah nama atau keywords, gabungkan aspek serupa, atau
            tambah aspek manual sebelum IndoBERT menghitung sentimen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton
            disabled={mergeSelected.length < 2}
            onClick={() => {
              const names = drafts
                .filter((d) => mergeSelected.includes(d.id))
                .map((d) => d.name)
                .slice(0, 2)
                .join(" & ");
              setMergeName(names);
              setMergeOpen(true);
            }}
          >
            <GitMerge className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">Merge ({mergeSelected.length})</span>
          </SecondaryButton>
          <SecondaryButton onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Manual Aspect</span>
          </SecondaryButton>
        </div>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      {/* Topic Coverage Bar (Law of Common Region + Visual Feedback) */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <div className="font-semibold text-[#14181F] tabular-nums">
            Topic Coverage:{" "}
            <span className="text-[#2F5BEA]">
              {includedCount} / {drafts.length} aspects active
            </span>{" "}
            ({includedUnits} clauses)
          </div>
          <span className="text-[#535B68]">
            Tip: pilih minimal 2 kartu dengan tombol &quot;Select Merge&quot; untuk melebur topik
            serupa.
          </span>
        </div>

        {totalDiscoveredUnits > 0 ? (
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
            {drafts.map((aspect, idx) => {
              if (!aspect.included || aspect.unitCount <= 0) return null;
              const widthPct = (aspect.unitCount / totalDiscoveredUnits) * 100;
              return (
                <div
                  key={aspect.id}
                  style={{ width: `${widthPct}%` }}
                  title={`${aspect.name}: ${aspect.unitCount} clauses (${Math.round(widthPct)}%)`}
                  className={`h-full transition-[width] duration-300 ${
                    SHARE_COLORS[idx % SHARE_COLORS.length]
                  }`}
                />
              );
            })}
          </div>
        ) : null}
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {drafts.map((aspect, idx) => {
          const isMergePicked = mergeSelected.includes(aspect.id);
          const sharePct =
            totalDiscoveredUnits > 0
              ? Math.round((aspect.unitCount / totalDiscoveredUnits) * 100)
              : 0;
          const barColor = SHARE_COLORS[idx % SHARE_COLORS.length];

          return (
            <motion.div key={aspect.id} layout transition={APPLE_SPRING}>
              <Card
                className={`flex h-full flex-col justify-between transition-colors ${
                  aspect.included
                    ? isMergePicked
                      ? "border-[#2F5BEA] ring-2 ring-[#EEF3FE]"
                      : "border-[#E2E0D8]"
                    : "border-[#E2E0D8] bg-[#FAF9F6] opacity-60"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        aria-label={`Include aspect ${aspect.name}`}
                        aria-pressed={aspect.included}
                        onClick={() => setDrafts((prev) => toggleAspectIncluded(prev, aspect.id))}
                        className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                      >
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-[5px] border transition-colors ${
                            aspect.included
                              ? "border-[#14181F] bg-[#14181F] text-white"
                              : "border-[#C5C2B8] bg-white"
                          }`}
                        >
                          {aspect.included ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </span>
                      </button>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[16px] font-bold text-[#14181F]">{aspect.name}</h2>
                          {aspect.isManual ? (
                            <span className="rounded-full bg-[#E4ECFD] px-2 py-0.5 text-[11px] font-bold text-[#2347B8]">
                              Manual
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#535B68] tabular-nums">
                          {aspect.unitCount > 0
                            ? `${sharePct}% share · ${aspect.unitCount} clauses detected`
                            : "Akan dipetakan via multi-prototype similarity"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={isMergePicked}
                        onClick={() => toggleMergeSelect(aspect.id)}
                        className={`min-h-[44px] rounded-[8px] border px-3 text-[12px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                          isMergePicked
                            ? "border-[#2F5BEA] bg-[#EEF3FE] text-[#2F5BEA]"
                            : "border-[#E2E0D8] text-[#535B68] hover:border-[#14181F] hover:text-[#14181F]"
                        }`}
                      >
                        {isMergePicked ? "Selected" : "Select Merge"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditTarget(aspect);
                          setEditName(aspect.name);
                          setEditKeywords(aspect.keywords.join(", "));
                        }}
                        aria-label={`Edit aspect ${aspect.name}`}
                        title="Edit name & keywords"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[#535B68] transition-colors hover:bg-[#F5F4F0] hover:text-[#14181F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {aspect.unitCount > 0 ? (
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
                      <div style={{ width: `${Math.max(4, sharePct)}%` }} className={`h-full ${barColor}`} />
                    </div>
                  ) : null}

                  {aspect.keywords.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {aspect.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-full border border-[#E2E0D8] bg-[#FAF9F6] px-2.5 py-0.5 text-[12px] font-medium text-[#14181F]"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                {aspect.sampleTexts.length > 0 ? (
                  <div className="mt-4 space-y-1.5 border-t border-[#E2E0D8] pt-3">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[#535B68]">
                      Sample clauses
                    </div>
                    {aspect.sampleTexts.slice(0, 2).map((sample, sIdx) => (
                      <p key={sIdx} className="line-clamp-2 text-[13px] italic text-[#454D59]">
                        &ldquo;{sample}&rdquo;
                      </p>
                    ))}
                  </div>
                ) : null}
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Sticky Bottom Action Bar (Fitts's Law + Serial Position Effect + Von Restorff Effect) */}
      <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#14181F]/15 bg-[#14181F] px-4 py-3 text-white shadow-[0_12px_32px_rgba(20,24,31,0.22)]">
        <div className="flex items-center gap-3">
          <Link
            to="/workspace"
            className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] border border-white/20 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Workspace</span>
          </Link>
          <span className="hidden text-[13px] text-[#D1D5DB] tabular-nums sm:inline">
            <strong className="text-white">{includedCount}</strong> of {drafts.length} aspects ready
            for scoring
          </span>
        </div>

        <PrimaryButton
          disabled={submitting || includedCount === 0}
          onClick={handleConfirmAndAnalyze}
        >
          <span className="tabular-nums">
            {submitting
              ? "Running Sentiment Analysis…"
              : `Confirm & Run Sentiment Analysis (${includedCount})`}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </PrimaryButton>
      </div>

      <Modal
        open={editTarget !== null}
        title="Edit Aspect Name & Keywords"
        onClose={() => setEditTarget(null)}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="edit-aspect-name" className="mb-1.5 block text-[13px] font-bold text-[#14181F]">
              Aspect Name
            </label>
            <TextInput
              id="edit-aspect-name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="edit-aspect-keywords"
              className="mb-1.5 block text-[13px] font-bold text-[#14181F]"
            >
              Keywords (pisahkan dengan koma)
            </label>
            <TextInput
              id="edit-aspect-keywords"
              value={editKeywords}
              onChange={(e) => setEditKeywords(e.target.value)}
              placeholder="contoh: harga, biaya, promo, mahal"
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setEditTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton disabled={!editName.trim()} onClick={handleApplyEdit}>
              Save Changes
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal open={addOpen} title="Add Manual Aspect" onClose={() => setAddOpen(false)}>
        <div className="space-y-4">
          <div>
            <label
              htmlFor="manual-aspect-name"
              className="mb-1.5 block text-[13px] font-bold text-[#14181F]"
            >
              Aspect Name
            </label>
            <TextInput
              id="manual-aspect-name"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="Contoh: Keamanan & Pencahayaan"
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="manual-aspect-keywords"
              className="mb-1.5 block text-[13px] font-bold text-[#14181F]"
            >
              Seed Keywords (opsional, pisahkan dengan koma)
            </label>
            <TextInput
              id="manual-aspect-keywords"
              value={manualKeywords}
              onChange={(e) => setManualKeywords(e.target.value)}
              placeholder="contoh: lampu, gelap, satpam, aman"
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setAddOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton disabled={!manualName.trim()} onClick={handleApplyAddManual}>
              Add Aspect
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal
        open={mergeOpen}
        title={`Merge ${mergeSelected.length} Aspects`}
        onClose={() => setMergeOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-[13px] text-[#535B68]">
            Kata kunci dan contoh ulasan dari aspek terpilih akan digabungkan menjadi satu aspek
            terpadu.
          </p>
          <div>
            <label
              htmlFor="merge-aspect-name"
              className="mb-1.5 block text-[13px] font-bold text-[#14181F]"
            >
              Merged Aspect Name
            </label>
            <TextInput
              id="merge-aspect-name"
              value={mergeName}
              onChange={(e) => setMergeName(e.target.value)}
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setMergeOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton disabled={!mergeName.trim()} onClick={handleApplyMerge}>
              Merge Now
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
