export type SessionStatus =
  | "uploaded"
  | "discovering"
  | "review_aspects"
  | "analyzing"
  | "completed"
  | "failed";

export type SentimentLabel = "positive" | "neutral" | "negative";

export interface Session {
  id: string;
  name: string;
  filename: string;
  text_column: string;
  date_column: string;
  headers: string[];
  preview: Record<string, string>[];
  total_rows: number;
  valid_rows: number;
  skipped_rows: number;
  status: SessionStatus;
  progress: number;
  current_stage: string;
  error_message: string;
  model_info?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Aspect {
  id: string;
  session_id: string;
  name: string;
  keywords: string[];
  sample_texts: string[];
  unit_count: number;
  status: "candidate" | "confirmed" | "excluded";
  is_manual: boolean;
}

export interface SessionDetail {
  session: Session;
  aspects: Aspect[];
}

export interface SessionsListResponse {
  sessions: Session[];
  total_sessions: number;
  total_feedback: number;
  active_count: number;
}

export interface DemoPreset {
  filename: string;
  label: string;
  domain: string;
  description: string;
  row_count: number;
}

export interface HealthResponse {
  status: string;
  ml_ready: boolean;
  ml_detail?: {
    status: string;
    models_loaded: boolean;
    embedding_model: string;
    sentiment_mode: string;
    sentiment_models: string[];
  };
  ml_error?: string;
}

export interface ProgressEvent {
  session_id: string;
  status: SessionStatus;
  progress: number;
  stage: string;
  message?: string;
  error_message?: string;
  timestamp: string;
}

export interface ConfirmAspectPayload {
  id?: string;
  name: string;
  keywords: string[];
  sample_texts?: string[];
  is_manual: boolean;
}

export interface UnitPrediction {
  id: string;
  session_id: string;
  unit_id: string;
  source_row_number: number;
  unit_index: number;
  text: string;
  feedback_date: string;
  aspect_id: string;
  aspect_name: string;
  aspect_similarity: number;
  sentiment: SentimentLabel;
  confidence: number;
  prob_positive: number;
  prob_neutral: number;
  prob_negative: number;
}

export interface AspectBreakdown {
  aspect_id: string;
  name: string;
  keywords: string[];
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  positive_pct: number;
  neutral_pct: number;
  negative_pct: number;
}

export interface NegativeIssue {
  aspect_id: string;
  aspect_name: string;
  unit_id: string;
  text: string;
  confidence: number;
}

export interface TrendPoint {
  period: string;
  positive: number;
  neutral: number;
  negative: number;
  total: number;
}

export interface DashboardResponse {
  session: Session;
  total_units: number;
  positive_count: number;
  neutral_count: number;
  negative_count: number;
  positive_pct: number;
  neutral_pct: number;
  negative_pct: number;
  aspect_breakdown: AspectBreakdown[];
  top_negative_issues: NegativeIssue[];
  trends: TrendPoint[];
  units: UnitPrediction[];
}

export interface ExecutiveSessionRow {
  session_id: string;
  name: string;
  created_at: string;
  total_units: number;
  positive_pct: number;
  neutral_pct: number;
  negative_pct: number;
}

export interface ExecutiveSummary {
  total_sessions: number;
  completed_sessions: number;
  total_feedback: number;
  avg_negative_pct: number;
  top_complained_aspect: string;
  sessions: ExecutiveSessionRow[];
}

export interface TestDatasetInfo {
  filename: string;
  label: string;
  domain: string;
  description: string;
  row_count: number;
  delimiter: string;
  size_bytes: number;
}

export interface AuthUser {
  id: string;
  provider: "google" | "github" | string;
  email: string;
  name: string;
  avatar_url: string;
  created_at: string;
  updated_at: string;
}

export interface AuthMeResponse {
  authenticated: boolean;
  auth_required: boolean;
  user: AuthUser | null;
  providers: {
    google: boolean;
    github: boolean;
  };
}
