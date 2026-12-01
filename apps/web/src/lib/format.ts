import type { SentimentLabel, SessionStatus } from "./types";

const idNumberFormatter = new Intl.NumberFormat("id-ID");

export function formatNumber(value: number): string {
  return idNumberFormatter.format(value);
}

export function formatDateShort(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatStatusLabel(status: SessionStatus): string {
  switch (status) {
    case "uploaded":
      return "Ready";
    case "discovering":
      return "Discovering";
    case "review_aspects":
      return "Review Aspects";
    case "analyzing":
      return "Analyzing";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
  }
}

export function formatSentimentLabel(sentiment: SentimentLabel): string {
  switch (sentiment) {
    case "positive":
      return "Positive";
    case "neutral":
      return "Neutral";
    case "negative":
      return "Negative";
  }
}

export function getSessionActionRoute(id: string, status: SessionStatus): string {
  switch (status) {
    case "completed":
      return `/analyses/${id}`;
    case "review_aspects":
      return `/analyses/${id}/review-aspects`;
    case "discovering":
    case "analyzing":
      return `/analyses/${id}/processing`;
    default:
      return `/analyses/${id}/processing`;
  }
}
