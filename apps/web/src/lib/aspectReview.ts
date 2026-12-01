import type { Aspect, ConfirmAspectPayload } from "./types";

export interface AspectDraft {
  id: string;
  name: string;
  keywords: string[];
  sampleTexts: string[];
  unitCount: number;
  included: boolean;
  isManual: boolean;
}

export function parseKeywordInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function initDraftAspects(aspects: Aspect[]): AspectDraft[] {
  return aspects.map((a) => ({
    id: a.id,
    name: a.name,
    keywords: [...a.keywords],
    sampleTexts: [...a.sample_texts],
    unitCount: a.unit_count,
    included: a.status !== "excluded",
    isManual: a.is_manual,
  }));
}

export function toggleAspectIncluded(drafts: AspectDraft[], id: string): AspectDraft[] {
  return drafts.map((d) => (d.id === id ? { ...d, included: !d.included } : d));
}

export function updateAspectDraft(
  drafts: AspectDraft[],
  id: string,
  patch: { name: string; keywords: string[] }
): AspectDraft[] {
  const trimmed = patch.name.trim();
  if (!trimmed) return drafts;
  return drafts.map((d) =>
    d.id === id
      ? {
          ...d,
          name: trimmed,
          keywords: parseKeywordInput(patch.keywords.join(",")),
        }
      : d
  );
}

export function mergeDraftAspects(
  drafts: AspectDraft[],
  targetIds: string[],
  mergedName: string
): AspectDraft[] {
  const idSet = new Set(targetIds);
  const toMerge = drafts.filter((d) => idSet.has(d.id));
  if (toMerge.length < 2) {
    return drafts;
  }

  const finalName = mergedName.trim() || toMerge.map((d) => d.name).join(" & ");
  const mergedKeywords = parseKeywordInput(toMerge.flatMap((d) => d.keywords).join(","));
  const mergedSamples: string[] = [];
  for (const d of toMerge) {
    for (const s of d.sampleTexts) {
      if (!mergedSamples.includes(s)) {
        mergedSamples.push(s);
        if (mergedSamples.length >= 3) break;
      }
    }
    if (mergedSamples.length >= 3) break;
  }
  const mergedCount = toMerge.reduce((acc, d) => acc + d.unitCount, 0);

  const mergedDraft: AspectDraft = {
    id: toMerge[0].id,
    name: finalName,
    keywords: mergedKeywords,
    sampleTexts: mergedSamples,
    unitCount: mergedCount,
    included: true,
    isManual: false,
  };

  let inserted = false;
  const result: AspectDraft[] = [];
  for (const d of drafts) {
    if (idSet.has(d.id)) {
      if (!inserted) {
        result.push(mergedDraft);
        inserted = true;
      }
      continue;
    }
    result.push(d);
  }
  return result;
}

export function addManualAspect(
  drafts: AspectDraft[],
  name: string,
  rawKeywords: string
): AspectDraft[] {
  const cleanName = name.trim();
  if (!cleanName) return drafts;
  const newDraft: AspectDraft = {
    id: `manual_${Date.now()}_${drafts.length + 1}`,
    name: cleanName,
    keywords: parseKeywordInput(rawKeywords),
    sampleTexts: [],
    unitCount: 0,
    included: true,
    isManual: true,
  };
  return [...drafts, newDraft];
}

export function buildConfirmPayload(drafts: AspectDraft[]): ConfirmAspectPayload[] {
  return drafts
    .filter((d) => d.included && d.name.trim().length > 0)
    .map((d) => ({
      id: d.isManual ? undefined : d.id,
      name: d.name.trim(),
      keywords: d.keywords,
      sample_texts: d.sampleTexts,
      is_manual: d.isManual,
    }));
}
