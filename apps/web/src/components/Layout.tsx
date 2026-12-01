import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Menu, Plus, X } from "lucide-react";
import { getHealth } from "../lib/api";
import { APPLE_EASE, APPLE_SPRING } from "../lib/motion";
import type { HealthResponse } from "../lib/types";
import { useCookieConsent } from "./CookieConsent";

const NAV_ITEMS = [
  { to: "/", label: "Home", match: (p: string) => p === "/" },
  {
    to: "/workspace",
    label: "Workspace",
    match: (p: string) =>
      p.startsWith("/workspace") ||
      p.startsWith("/history") ||
      p.startsWith("/executive") ||
      (p.startsWith("/analyses/") && !p.startsWith("/analyses/new")),
  },
  {
    to: "/docs",
    label: "Docs",
    match: (p: string) => p.startsWith("/docs"),
  },
];

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { openPreferences } = useCookieConsent();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    getHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const mlReady = Boolean(health?.ml_ready);
  const isLanding = location.pathname === "/";

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFD] text-[#111827]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-[10px] focus:bg-[#2F5BEA] focus:px-4 focus:py-2 focus:text-[14px] focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#E5E7EB]/85 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-[64px] max-w-[1160px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Link
              to="/"
              translate="no"
              className="flex min-h-[44px] items-center gap-2.5 text-[17px] font-extrabold tracking-tight text-[#111827] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2F5BEA]"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-[#111827] text-[12px] font-bold text-white"
              >
                S
              </span>
              <span>SVARA&nbsp;AI</span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
              {NAV_ITEMS.map((item) => {
                const isActive = item.match(location.pathname);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative rounded-[9px] px-3.5 py-2 text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] ${
                      isActive
                        ? "font-semibold text-[#111827]"
                        : "font-medium text-[#4B5563] hover:text-[#111827]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="nav-active-pill"
                        transition={APPLE_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[9px] bg-[#EEF3FE]"
                      />
                    ) : null}
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              role="status"
              aria-live="polite"
              className="hidden items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-[12px] font-medium text-[#4B5563] lg:flex"
              title={
                mlReady
                  ? `ML Engine active (${health?.ml_detail?.sentiment_mode ?? "ONNX"})`
                  : "ML Engine is currently offline"
              }
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  mlReady ? "bg-[#1F7A4D]" : "bg-[#B3361F]"
                }`}
              />
              <span>{mlReady ? "Engine Ready" : "Engine Offline"}</span>
            </div>

            <Link
              to="/analyses/new"
              className="hidden h-[40px] items-center gap-1.5 rounded-[10px] bg-[#2F5BEA] px-3.5 text-[13px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#2347B8] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] md:inline-flex"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Analysis</span>
            </Link>

            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-11 items-center gap-1.5 rounded-[10px] border border-[#D1D5DB] bg-white px-3 text-[14px] font-semibold text-[#111827] transition-colors hover:bg-[#F9FAFB] active:bg-[#F3F4F6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{mobileMenuOpen ? "Close" : "Menu"}</span>
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen ? (
            <motion.nav
              id="mobile-nav"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: APPLE_EASE }}
              className="border-t border-[#E5E7EB] bg-white px-4 py-3 md:hidden"
            >
              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const isActive = item.match(location.pathname);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex min-h-[44px] items-center rounded-[10px] px-3 text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F5BEA] ${
                        isActive
                          ? "bg-[#EEF3FE] font-semibold text-[#2F5BEA]"
                          : "font-medium text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
                <Link
                  to="/analyses/new"
                  className="mt-2 flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#2F5BEA] px-4 text-[14px] font-semibold text-white"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>New Analysis</span>
                </Link>
              </div>
              <div
                role="status"
                aria-live="polite"
                className="mt-3 flex items-center gap-2 border-t border-[#E5E7EB] pt-3 text-[12px] text-[#4B5563]"
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    mlReady ? "bg-[#1F7A4D]" : "bg-[#B3361F]"
                  }`}
                />
                <span>{mlReady ? "Engine Ready · IndoBERT Ensemble" : "Engine Offline"}</span>
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </header>

      <main
        id="main-content"
        className={
          isLanding
            ? "flex-1"
            : "mx-auto w-full max-w-[1160px] flex-1 px-4 py-6 sm:px-6 sm:py-8"
        }
      >
        {children}
      </main>

      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[15px] font-bold text-[#111827]">
              <span translate="no">SVARA AI</span>
              <span className="text-[12px] font-normal text-[#636D7C]">
                Indonesian Aspect-Based Sentiment Analysis
              </span>
            </div>
            <p className="text-[13px] text-[#5B6573]">
              Domain-agnostic aspect discovery, Human-in-the-Loop review, and calibrated IndoBERT
              sentiment analytics.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-[#4B5563]"
          >
            <Link to="/workspace" className="py-1 hover:text-[#111827]">
              Workspace
            </Link>
            <Link to="/analyses/new" className="py-1 hover:text-[#111827]">
              New Analysis
            </Link>
            <Link to="/docs" className="py-1 hover:text-[#111827]">
              Docs
            </Link>
            <Link to="/privacy" className="py-1 hover:text-[#111827]">
              Privacy
            </Link>
            <Link to="/terms" className="py-1 hover:text-[#111827]">
              Terms
            </Link>
            <button
              type="button"
              onClick={openPreferences}
              className="py-1 font-medium text-[#2F5BEA] hover:text-[#2347B8] hover:underline"
            >
              Cookie Settings
            </button>
          </nav>
        </div>
      </footer>
    </div>
  );
}
