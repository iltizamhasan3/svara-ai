import { describe, expect, test } from "bun:test";
import {
  formatNumber,
  formatSentimentLabel,
  formatStatusLabel,
  getSessionActionRoute,
} from "./format";

describe("format helpers", () => {
  test("formats numbers in Indonesian locale", () => {
    expect(formatNumber(1240)).toBe("1.240");
    expect(formatNumber(0)).toBe("0");
  });

  test("maps status and sentiment labels accurately", () => {
    expect(formatStatusLabel("review_aspects")).toBe("Review Aspek");
    expect(formatStatusLabel("completed")).toBe("Selesai");
    expect(formatSentimentLabel("positive")).toBe("Positif");
    expect(formatSentimentLabel("neutral")).toBe("Netral");
    expect(formatSentimentLabel("negative")).toBe("Negatif");
  });

  test("resolves session route according to pipeline stage", () => {
    expect(getSessionActionRoute("abc", "completed")).toBe("/analyses/abc");
    expect(getSessionActionRoute("abc", "review_aspects")).toBe("/analyses/abc/review-aspects");
    expect(getSessionActionRoute("abc", "discovering")).toBe("/analyses/abc/processing");
  });
});
