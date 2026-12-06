import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../components/AuthContext";
import { BrandMark } from "../components/BrandMark";
import { Card, ErrorBanner, LoadingSpinner } from "../components/ui";
import { Sparkle, WaveDivider } from "../components/decor";
import { getOAuthStartUrl } from "../lib/api";
import { PageTransition } from "../lib/motion";

const ERROR_MESSAGES: Record<string, string> = {
  provider_not_configured: "Login untuk provider ini belum aktif.",
  invalid_state: "Sesi login kedaluwarsa. Silakan coba lagi.",
  exchange_failed: "Gagal memverifikasi login. Silakan coba lagi.",
  access_denied: "Login dibatalkan.",
  oauth_unavailable: "Layanan login sedang tidak tersedia.",
};

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

export function GitHubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.08 11.08 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"
      />
    </svg>
  );
}

export function LoginPage() {
  const { authenticated, loading, providers } = useAuth();
  const [searchParams] = useSearchParams();

  const rawNext = searchParams.get("next") || "/workspace";
  const nextPath = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/workspace";
  const errorCode = searchParams.get("error") || "";
  const errorMessage = errorCode
    ? ERROR_MESSAGES[errorCode] || `Login gagal (${errorCode}). Silakan coba lagi.`
    : "";

  if (loading) return <LoadingSpinner label="Checking authentication…" />;
  if (authenticated) return <Navigate to={nextPath} replace />;

  return (
    <PageTransition className="relative mx-auto max-w-[440px] py-10 sm:py-16">
      <Sparkle className="pointer-events-none absolute -left-1 top-4 h-5 w-5 text-sand sm:-left-10 sm:top-10" delay={0.2} />
      <Sparkle className="pointer-events-none absolute -right-1 bottom-4 h-3.5 w-3.5 text-sky sm:-right-8 sm:bottom-10" delay={1.1} />
      <Card className="relative space-y-6 rounded-[26px] p-6 shadow-lift sm:p-8">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy ring-4 ring-mist">
            <BrandMark size={28} />
          </div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-ink-primary">
            Sign in to SVARA AI
          </h1>
          <p className="text-[14px] text-ink-muted">
            Masuk untuk mengakses Workspace dan membuat analisis.
          </p>
        </div>

        {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

        <div className="space-y-3">
          {providers.google ? (
            <a
              href={getOAuthStartUrl("google", nextPath)}
              className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full border border-sand-edge bg-white px-4 text-[14px] font-semibold text-ink-primary transition-[background-color,border-color,box-shadow,transform] duration-200 hover:border-navy hover:bg-cream-soft hover:shadow-soft motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink"
            >
              <GoogleMark />
              <span>Continue with Google</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full border border-sand-line bg-cream-soft px-4 text-[14px] font-semibold text-ink-muted"
            >
              <GoogleMark />
              <span>Continue with Google (Belum Aktif)</span>
            </button>
          )}

          {providers.github ? (
            <a
              href={getOAuthStartUrl("github", nextPath)}
              className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-navy px-4 text-[14px] font-semibold text-white shadow-soft transition-[background-color,box-shadow,transform] duration-200 hover:bg-navy-deep hover:shadow-lift motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink"
            >
              <GitHubMark />
              <span>Continue with GitHub</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full border border-sand-line bg-cream-soft px-4 text-[14px] font-semibold text-ink-muted"
            >
              <GitHubMark />
              <span>Continue with GitHub (Belum Aktif)</span>
            </button>
          )}
        </div>

        <div className="pt-1 text-center">
          <WaveDivider className="mb-3" />
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-ink-muted hover:text-ink-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </Card>
    </PageTransition>
  );
}
