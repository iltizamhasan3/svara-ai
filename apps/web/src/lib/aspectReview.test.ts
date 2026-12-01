import { describe, expect, test } from "bun:test";
import {
  addManualAspect,
  buildConfirmPayload,
  initDraftAspects,
  mergeDraftAspects,
  parseKeywordInput,
  toggleAspectIncluded,
  updateAspectDraft,
} from "./aspectReview";
import type { Aspect } from "./types";

const sampleAspects: Aspect[] = [
  {
    id: "a1",
    session_id: "s1",
    name: "Toilet & Kebersihan",
    keywords: ["toilet", "kotor", "bau"],
    sample_texts: ["Toilet sangat kotor"],
    unit_count: 14,
    status: "candidate",
    is_manual: false,
  },
  {
    id: "a2",
    session_id: "s1",
    name: "Sampah & Taman",
    keywords: ["sampah", "kotor", "bangku"],
    sample_texts: ["Sampah berserakan di bangku"],
    unit_count: 9,
    status: "candidate",
    is_manual: false,
  },
  {
    id: "a3",
    session_id: "s1",
    name: "Parkir",
    keywords: ["parkir", "mahal"],
    sample_texts: ["Tarif parkir mahal"],
    unit_count: 7,
    status: "candidate",
    is_manual: false,
  },
];

describe("aspectReview state helpers", () => {
  test("parseKeywordInput trims and deduplicates case-insensitively", () => {
    expect(parseKeywordInput(" toilet, Bau , TOILET, , sampah ")).toEqual([
      "toilet",
      "Bau",
      "sampah",
    ]);
  });

  test("toggleAspectIncluded and buildConfirmPayload exclude unchecked aspects", () => {
    let drafts = initDraftAspects(sampleAspects);
    drafts = toggleAspectIncluded(drafts, "a3");
    const payload = buildConfirmPayload(drafts);
    expect(payload).toHaveLength(2);
    expect(payload.map((p) => p.id)).toEqual(["a1", "a2"]);
  });

  test("updateAspectDraft renames aspect and updates keywords", () => {
    const drafts = initDraftAspects(sampleAspects);
    const updated = updateAspectDraft(drafts, "a3", {
      name: "Parkir & Akses",
      keywords: ["parkir", "tarif", "macet"],
    });
    const target = updated.find((d) => d.id === "a3");
    expect(target?.name).toBe("Parkir & Akses");
    expect(target?.keywords).toEqual(["parkir", "tarif", "macet"]);
  });

  test("mergeDraftAspects combines counts, deduplicates keywords, and merges samples", () => {
    const drafts = initDraftAspects(sampleAspects);
    const merged = mergeDraftAspects(drafts, ["a1", "a2"], "Kebersihan & Fasilitas");
    expect(merged).toHaveLength(2);
    expect(merged[0].name).toBe("Kebersihan & Fasilitas");
    expect(merged[0].unitCount).toBe(23);
    expect(merged[0].keywords).toEqual(["toilet", "kotor", "bau", "sampah", "bangku"]);
    expect(merged[0].sampleTexts).toEqual([
      "Toilet sangat kotor",
      "Sampah berserakan di bangku",
    ]);
  });

  test("addManualAspect appends included manual aspect and omits id in payload", () => {
    const drafts = initDraftAspects(sampleAspects);
    const next = addManualAspect(drafts, "Keamanan & Lampu", "lampu, gelap, satpam");
    expect(next).toHaveLength(4);
    const payload = buildConfirmPayload(next);
    const manual = payload[3];
    expect(manual.id).toBeUndefined();
    expect(manual.name).toBe("Keamanan & Lampu");
    expect(manual.is_manual).toBe(true);
    expect(manual.keywords).toEqual(["lampu", "gelap", "satpam"]);
  });
});
