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
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat kandidat aspek");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <LoadingSpinner label="Memuat kandidat aspek…" />;

  const includedCount = drafts.filter((d) => d.included).length;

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
      setError(err instanceof Error ? err.message : "Gagal memulai analisis sentimen");
      setSubmitting(false);
    }
  }

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-bold text-[#1B2430] sm:text-[24px]">
            Review Aspek Terdeteksi: {session?.name}
          </h1>
          <p className="mt-0.5 text-[14px] text-[#5B6573]">
            Pilih, ubah nama/kata kunci, gabungkan aspek serupa, atau tambahkan aspek baru sebelum
            menjalankan analisis sentimen IndoBERT.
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
            <span className="tabular-nums">Gabungkan ({mergeSelected.length})</span>
          </SecondaryButton>
          <SecondaryButton onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Aspek Manual</span>
          </SecondaryButton>
        </div>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E3E7ED] bg-white px-4 py-3 text-[13px] text-[#4B5563]">
        <span className="tabular-nums">
          Terpilih untuk analisis: <strong className="text-[#1B2430]">{includedCount}</strong> dari{" "}
          {drafts.length} aspek
        </span>
        <span className="text-[#636D7C]">
          Tip: klik tombol &quot;Pilih Gabung&quot; pada ≥2 kartu untuk melebur topik yang mirip.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {drafts.map((aspect) => {
          const isMergePicked = mergeSelected.includes(aspect.id);
          return (
            <motion.div key={aspect.id} layout transition={APPLE_SPRING}>
              <Card
                className={`h-full transition-colors ${
                  aspect.included
                    ? isMergePicked
                      ? "border-[#2F5BEA] ring-2 ring-[#EEF3FE]"
                      : "border-[#E5E7EB]"
                    : "border-[#E5E7EB] bg-[#F7F8FA]/70 opacity-65"
                }`}
              >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    aria-label={`Sertakan aspek ${aspect.name}`}
                    aria-pressed={aspect.included}
                    onClick={() => setDrafts((prev) => toggleAspectIncluded(prev, aspect.id))}
                    className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-[5px] border transition-colors ${
                        aspect.included
                          ? "border-[#2F5BEA] bg-[#2F5BEA] text-white"
                          : "border-[#CBD2DC] bg-white"
                      }`}
                    >
                      {aspect.included ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    </span>
                  </button>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[16px] font-bold text-[#1B2430]">{aspect.name}</h2>
                      {aspect.isManual ? (
                        <span className="rounded-full bg-[#E4ECFD] px-2 py-0.5 text-[11px] font-bold text-[#2347B8]">
                          Manual
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-[12px] text-[#5B6573] tabular-nums">
                      {aspect.unitCount > 0
                        ? `${aspect.unitCount} klausa terdeteksi`
                        : "Akan dipetakan via semantic similarity"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={isMergePicked}
                    onClick={() => toggleMergeSelect(aspect.id)}
                    className={`min-h-[44px] rounded-[8px] border px-3 text-[12px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                      isMergePicked
                        ? "border-[#2F5BEA] bg-[#EEF3FE] text-[#2F5BEA]"
                        : "border-[#E3E7ED] text-[#5B6573] hover:border-[#CBD2DC]"
                    }`}
                  >
                    {isMergePicked ? "Dipilih" : "Pilih Gabung"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditTarget(aspect);
                      setEditName(aspect.name);
                      setEditKeywords(aspect.keywords.join(", "));
                    }}
                    aria-label={`Ubah nama dan kata kunci aspek ${aspect.name}`}
                    title="Ubah nama & kata kunci"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[#5B6573] transition-colors hover:bg-[#EEF0F3] hover:text-[#1B2430] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {aspect.keywords.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {aspect.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-full border border-[#C9D7FA] bg-[#EEF3FE] px-2.5 py-0.5 text-[12px] text-[#2347B8]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              ) : null}

              {aspect.sampleTexts.length > 0 ? (
                <div className="mt-3 space-y-1.5 border-t border-[#E3E7ED] pt-3">
                  <div className="text-[12px] font-bold text-[#5B6573]">Contoh ulasan:</div>
                  {aspect.sampleTexts.slice(0, 2).map((sample, idx) => (
                    <p key={idx} className="line-clamp-2 text-[13px] italic text-[#4B5563]">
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E7ED] pt-5">
        <Link
          to="/workspace"
          className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] border border-[#D1D5DB] bg-white px-4 text-[14px] font-semibold text-[#111827] transition-colors hover:bg-[#F9FAFB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Workspace</span>
        </Link>
        <PrimaryButton
          disabled={submitting || includedCount === 0}
          onClick={handleConfirmAndAnalyze}
        >
          <span className="tabular-nums">
            {submitting
              ? "Menjalankan Analisis Sentimen…"
              : `Konfirmasi & Jalankan IndoBERT (${includedCount} Aspek)`}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </PrimaryButton>
      </div>

      <Modal
        open={editTarget !== null}
        title="Ubah Aspek & Kata Kunci"
        onClose={() => setEditTarget(null)}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="edit-aspect-name" className="mb-1 block text-[13px] font-bold text-[#1B2430]">
              Nama Aspek
            </label>
            <TextInput
              id="edit-aspect-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="edit-aspect-keywords" className="mb-1 block text-[13px] font-bold text-[#1B2430]">
              Kata Kunci (pisahkan dengan koma)
            </label>
            <TextInput
              id="edit-aspect-keywords"
              type="text"
              value={editKeywords}
              onChange={(e) => setEditKeywords(e.target.value)}
              placeholder="toilet, bersih, bau, sampah…"
              className="w-full"
            />
            <p className="mt-1 text-[12px] text-[#636D7C]">
              Kata kunci membantu model embedding memetakan ulasan ke aspek ini secara semantik.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setEditTarget(null)}>Batal</SecondaryButton>
            <PrimaryButton disabled={!editName.trim()} onClick={handleApplyEdit}>
              Simpan Perubahan
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal open={addOpen} title="Tambah Aspek Manual" onClose={() => setAddOpen(false)}>
        <div className="space-y-4">
          <div>
            <label htmlFor="manual-aspect-name" className="mb-1 block text-[13px] font-bold text-[#1B2430]">
              Nama Aspek
            </label>
            <TextInput
              id="manual-aspect-name"
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="Contoh: Parkir & Akses…"
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="manual-aspect-keywords" className="mb-1 block text-[13px] font-bold text-[#1B2430]">
              Kata Kunci Deskriptif (pisahkan dengan koma)
            </label>
            <TextInput
              id="manual-aspect-keywords"
              type="text"
              value={manualKeywords}
              onChange={(e) => setManualKeywords(e.target.value)}
              placeholder="parkir, tarif, mobil, motor, macet…"
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setAddOpen(false)}>Batal</SecondaryButton>
            <PrimaryButton disabled={!manualName.trim()} onClick={handleApplyAddManual}>
              Tambahkan
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal open={mergeOpen} title="Gabungkan Aspek Terpilih" onClose={() => setMergeOpen(false)}>
        <div className="space-y-4">
          <p className="text-[14px] text-[#4B5563]">
            Menggabungkan <strong className="tabular-nums">{mergeSelected.length}</strong> aspek menjadi satu aspek baru
            dengan menggabungkan kata kunci dan contoh ulasannya.
          </p>
          <div>
            <label htmlFor="merge-aspect-name" className="mb-1 block text-[13px] font-bold text-[#1B2430]">
              Nama Aspek Gabungan
            </label>
            <TextInput
              id="merge-aspect-name"
              type="text"
              value={mergeName}
              onChange={(e) => setMergeName(e.target.value)}
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setMergeOpen(false)}>Batal</SecondaryButton>
            <PrimaryButton disabled={!mergeName.trim()} onClick={handleApplyMerge}>
              Gabungkan
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
