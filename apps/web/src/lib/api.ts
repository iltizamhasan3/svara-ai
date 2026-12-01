import type {
  Aspect,
  AuthMeResponse,
  ConfirmAspectPayload,
  DashboardResponse,
  DemoPreset,
  ExecutiveSummary,
  HealthResponse,
  ProgressEvent,
  Session,
  SessionDetail,
  SessionsListResponse,
  TestDatasetInfo,
} from "./types";

const API_ORIGIN = (
  (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_API_BASE_URL ?? ""
).replace(/\/+$/, "");
const API_BASE = `${API_ORIGIN}/api/v1`;

async function requestJSON<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...init,
  });
  if (!res.ok) {
    let message = `Permintaan gagal (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) {
        message = errBody.error;
      }
    } catch {
      // keep default error message
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return requestJSON<HealthResponse>("/health");
}

export function getAuthMe(): Promise<AuthMeResponse> {
  return requestJSON<AuthMeResponse>("/auth/me");
}

export function logoutAuth(): Promise<void> {
  return requestJSON<void>("/auth/logout", { method: "POST" });
}

export function getOAuthStartUrl(provider: "google" | "github", nextPath = "/workspace"): string {
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/workspace";
  return `${API_BASE}/auth/${provider}?next=${encodeURIComponent(safeNext)}`;
}

export async function getDemoPresets(): Promise<DemoPreset[]> {
  const data = await requestJSON<{ presets: DemoPreset[] }>("/demo-presets");
  return data.presets;
}

export async function getTestDatasets(): Promise<TestDatasetInfo[]> {
  const data = await requestJSON<{ datasets: TestDatasetInfo[] }>("/test-datasets");
  return data.datasets ?? [];
}

export function getTestDatasetDownloadUrl(filename: string): string {
  return `${API_BASE}/test-datasets/${encodeURIComponent(filename)}`;
}

export function listSessions(): Promise<SessionsListResponse> {
  return requestJSON<SessionsListResponse>("/sessions");
}

export function getSessionDetail(id: string): Promise<SessionDetail> {
  return requestJSON<SessionDetail>(`/sessions/${encodeURIComponent(id)}`);
}

export function uploadDataset(params: {
  file: File;
  name?: string;
  textColumn?: string;
  dateColumn?: string;
}): Promise<Session> {
  const form = new FormData();
  form.append("file", params.file);
  if (params.name) form.append("name", params.name);
  if (params.textColumn) form.append("text_column", params.textColumn);
  if (params.dateColumn) form.append("date_column", params.dateColumn);
  return requestJSON<Session>("/sessions", {
    method: "POST",
    body: form,
  });
}

export function createSessionFromPreset(preset: string, name?: string): Promise<Session> {
  return requestJSON<Session>("/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preset, name: name ?? "" }),
  });
}

export function updateSessionMeta(
  id: string,
  payload: { name?: string; text_column?: string; date_column?: string }
): Promise<Session> {
  return requestJSON<Session>(`/sessions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteSession(id: string): Promise<void> {
  return requestJSON<void>(`/sessions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function startDiscoverAspects(id: string): Promise<{ status: string; session_id: string }> {
  return requestJSON(`/sessions/${encodeURIComponent(id)}/discover-aspects`, {
    method: "POST",
  });
}

export async function saveConfirmedAspects(
  id: string,
  aspects: ConfirmAspectPayload[]
): Promise<Aspect[]> {
  const data = await requestJSON<{ aspects: Aspect[] }>(
    `/sessions/${encodeURIComponent(id)}/aspects`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aspects }),
    }
  );
  return data.aspects;
}

export function startAnalyzeSentiment(id: string): Promise<{ status: string; session_id: string }> {
  return requestJSON(`/sessions/${encodeURIComponent(id)}/analyze`, {
    method: "POST",
  });
}

export function getDashboard(
  id: string,
  params?: {
    aspect_id?: string;
    sentiment?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
  }
): Promise<DashboardResponse> {
  const qs = new URLSearchParams();
  if (params?.aspect_id) qs.set("aspect_id", params.aspect_id);
  if (params?.sentiment) qs.set("sentiment", params.sentiment);
  if (params?.search) qs.set("search", params.search);
  if (params?.date_from) qs.set("date_from", params.date_from);
  if (params?.date_to) qs.set("date_to", params.date_to);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return requestJSON<DashboardResponse>(`/sessions/${encodeURIComponent(id)}/dashboard${query}`);
}

export function getExecutiveSummary(): Promise<ExecutiveSummary> {
  return requestJSON<ExecutiveSummary>("/executive");
}

export function getExportUrl(id: string, format: "csv" | "xlsx"): string {
  return `${API_BASE}/sessions/${encodeURIComponent(id)}/export?format=${format}`;
}

export function subscribeSessionEvents(
  id: string,
  onEvent: (evt: ProgressEvent) => void,
  onError?: () => void
): () => void {
  const es = new EventSource(`${API_BASE}/sessions/${encodeURIComponent(id)}/events`, {
    withCredentials: true,
  });
  es.onmessage = (msg) => {
    try {
      const parsed = JSON.parse(msg.data) as ProgressEvent;
      onEvent(parsed);
    } catch {
      // ignore malformed SSE chunk
    }
  };
  es.onerror = () => {
    onError?.();
  };
  return () => {
    es.close();
  };
}
