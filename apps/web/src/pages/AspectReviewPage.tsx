import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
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
import { Sparkle } from "../components/decor";
import { APPLE_SPRING, PageTransition } from "../lib/motion";
import type { Session } from "../lib/types";

const SHARE_COLORS = [
  "bg-navy",
  "bg-sky",
  "bg-sentiment-pos",
  "bg-sand-ink",
  "bg-sentiment-neg",
  "bg-sky-deep",
  "bg-sand",
  "bg-ink-secondary",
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

      <div className="relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-[28px] bg-mist-soft px-5 pb-6 pt-6 shadow-soft sm:px-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-20 h-52 w-52 rounded-full bg-white/50"
        />
        <Sparkle className="pointer-events-none absolute right-7 top-6 h-5 w-5 text-sand" />
        <div className="relative min-w-0">
          <h1 className="text-[22px] font-extrabold tracking-tight text-ink-primary sm:text-[26px]">
            Aspect Review: {session?.name}
          </h1>
          <p className="mt-1 max-w-[640px] text-[14px] leading-relaxed text-ink-secondary">
            Tinjau topik yang ditemukan model, ubah nama atau keywords, gabungkan aspek serupa, atau
            tambah aspek manual sebelum IndoBERT menghitung sentimen.
          </p>
        </div>

        <div className="relative flex flex-wrap items-center gap-2">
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
      <Card className="space-y-4 rounded-[24px] border-0">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <div className="font-semibold text-ink-primary tabular-nums">
            Topic Coverage:{" "}
            <span className="text-sky-deep">
              {includedCount} / {drafts.length} aspects active
            </span>{" "}
            ({includedUnits} clauses)
          </div>
          <span className="text-ink-muted">
            Tip: pilih minimal 2 kartu dengan tombol &quot;Select Merge&quot; untuk melebur topik
            serupa.
          </span>
        </div>

        {totalDiscoveredUnits > 0 ? (
          <div className="flex h-3 w-full gap-[3px]">
            {drafts.map((aspect, idx) => {
              if (!aspect.included || aspect.unitCount <= 0) return null;
              const widthPct = (aspect.unitCount / totalDiscoveredUnits) * 100;
              return (
                <div
                  key={aspect.id}
                  style={{ width: `${widthPct}%` }}
                  title={`${aspect.name}: ${aspect.unitCount} clauses (${Math.round(widthPct)}%)`}
                  className={`h-full min-w-[6px] rounded-full transition-[width] duration-500 ${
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
                className={`flex h-full flex-col justify-between rounded-[24px] border-0 transition-[background-color,box-shadow,opacity,transform] duration-300 motion-safe:hover:-translate-y-0.5 ${
                  aspect.included
                    ? isMergePicked
                      ? "bg-mist-soft shadow-lift ring-2 ring-sky-ink"
                      : "bg-white"
                    : "bg-cream-soft opacity-60 shadow-none"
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
                        className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink"
                      >
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors duration-200 ${
                            aspect.included
                              ? "border-navy bg-navy text-sand"
                              : "border-sand-edge bg-white"
                          }`}
                        >
                          {aspect.included ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </span>
                      </button>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[16px] font-bold leading-snug text-ink-primary">{aspect.name}</h2>
                          {aspect.isManual ? (
                            <span className="rounded-full bg-sand-soft px-2 py-0.5 text-[11px] font-bold text-sand-ink">
                              Manual
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-[12px] text-ink-muted tabular-nums">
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
                        className={`min-h-[44px] rounded-full px-3.5 text-[12px] font-bold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink ${
                          isMergePicked
                            ? "bg-navy text-white shadow-soft"
                            : "bg-cream text-ink-secondary hover:bg-mist hover:text-ink-primary"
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
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-mist hover:text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-ink"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {aspect.unitCount > 0 ? (
                    <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-cream">
                      <div style={{ width: `${Math.max(4, sharePct)}%` }} className={`h-full rounded-full transition-[width] duration-500 ${barColor}`} />
                    </div>
                  ) : null}

                  {aspect.keywords.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <AnimatePresence initial={false}>
                        {aspect.keywords.map((kw) => (
                          <motion.span
                            key={kw}
                            layout
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.2 }}
                            className={`rounded-full px-2.5 py-1 text-[12px] font-medium text-ink-primary ${
                              isMergePicked ? "bg-white" : "bg-mist-soft"
                            }`}
                          >
                            {kw}
                          </motion.span>
                        ))}
                      </AnimatePresence>
                    </div>
                  ) : null}
                </div>

                {aspect.sampleTexts.length > 0 ? (
                  <div className="mt-4 space-y-1.5 rounded-[16px] bg-cream-soft px-3.5 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                      Sample clauses
                    </div>
                    {aspect.sampleTexts.slice(0, 2).map((sample, sIdx) => (
                      <p key={sIdx} className="line-clamp-2 text-[13px] italic text-ink-secondary">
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
      <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-navy px-4 py-3 text-white shadow-[0_16px_36px_-8px_rgba(21,32,68,0.45)]">
        <div className="flex items-center gap-3">
          <Link
            to="/workspace"
            className="inline-flex h-[44px] items-center justify-center gap-2 rounded-full border border-white/30 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Workspace</span>
          </Link>
          <span className="hidden text-[13px] text-mist tabular-nums sm:inline">
            <strong className="text-white">{includedCount}</strong> of {drafts.length} aspects ready
            for scoring
          </span>
        </div>

        <PrimaryButton
          disabled={submitting || includedCount === 0}
          onClick={handleConfirmAndAnalyze}
          className="bg-sand text-navy hover:bg-cream"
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
            <label htmlFor="edit-aspect-name" className="mb-1.5 block text-[13px] font-bold text-ink-primary">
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
              className="mb-1.5 block text-[13px] font-bold text-ink-primary"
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
              className="mb-1.5 block text-[13px] font-bold text-ink-primary"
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
              className="mb-1.5 block text-[13px] font-bold text-ink-primary"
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
          <p className="text-[13px] text-ink-muted">
            Kata kunci dan contoh ulasan dari aspek terpilih akan digabungkan menjadi satu aspek
            terpadu.
          </p>
          <div>
            <label
              htmlFor="merge-aspect-name"
              className="mb-1.5 block text-[13px] font-bold text-ink-primary"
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
