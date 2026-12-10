import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { LogIn, LogOut, Menu, Moon, Plus, Sun, X } from "lucide-react";
import { APPLE_EASE, APPLE_SPRING } from "../lib/motion";
import { useAuth } from "./AuthContext";
import { BrandMark } from "./BrandMark";
import { useCookieConsent } from "./CookieConsent";
import { useTheme } from "./ThemeContext";
import { Sparkle, WaveDivider } from "./decor";
import { DangerButton, Modal, SecondaryButton } from "./ui";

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
  const { theme, toggleTheme } = useTheme();
  const { user, authenticated, authRequired, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleConfirmSignOut() {
    setSigningOut(true);
    try {
      await logout();
      setSignOutConfirmOpen(false);
      setMobileMenuOpen(false);
    } finally {
      setSigningOut(false);
    }
  }

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const isLanding = location.pathname === "/";

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-full focus:bg-navy focus:px-4 focus:py-2 focus:text-[14px] focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="fixed inset-x-0 top-0 z-30 border-b border-sand/25 bg-navy/[0.97] shadow-[0_8px_24px_-16px_rgba(21,32,68,0.6)] backdrop-blur-md">
        <div className="mx-auto flex h-[64px] max-w-[1160px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Link
              to="/"
              translate="no"
              className="group flex min-h-[44px] items-center gap-2.5 text-[17px] font-extrabold tracking-tight text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mist"
            >
              <span className="rounded-[8px] ring-1 ring-white/25 transition-transform duration-300 motion-safe:group-hover:-rotate-6">
                <BrandMark size={26} />
              </span>
              <span>SVARA&nbsp;AI</span>
              <Sparkle className="-ml-1 h-2.5 w-2.5 self-start text-sand" />
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
              {NAV_ITEMS.map((item) => {
                const isActive = item.match(location.pathname);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative rounded-full px-3.5 py-2 text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist ${
                      isActive
                        ? "font-semibold text-navy"
                        : "font-medium text-mist hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="nav-active-pill"
                        transition={APPLE_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-mist"
                      />
                    ) : null}
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            {authenticated && user ? (
              <div className="hidden items-center gap-2 md:flex">
                <div className="flex items-center gap-2 rounded-full border border-white/20 bg-white/5 py-1.5 pl-1.5 pr-3">
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.name || "User avatar"}
                      width={22}
                      height={22}
                      className="h-[22px] w-[22px] rounded-full object-cover ring-1 ring-sand"
                    />
                  ) : (
                    <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-mist text-[11px] font-bold text-navy">
                      {(user.name || user.email || "U").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[120px] truncate text-[13px] font-semibold text-white">
                    {user.name || user.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSignOutConfirmOpen(true)}
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex h-[40px] items-center gap-1.5 rounded-full border border-white/30 px-3.5 text-[13px] font-semibold text-white transition-colors hover:border-white/60 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : authRequired ? (
              <Link
                to={`/login?next=${encodeURIComponent(location.pathname)}`}
                className="hidden h-[40px] items-center gap-1.5 rounded-full border border-white/30 px-4 text-[13px] font-semibold text-white transition-colors hover:border-white/60 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist md:inline-flex"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign In</span>
              </Link>
            ) : null}

            <Link
              to="/analyses/new"
              className="hidden h-[40px] items-center gap-1.5 rounded-full bg-sand px-4 text-[13px] font-semibold text-navy shadow-[0_6px_16px_-8px_rgba(215,192,170,0.8)] transition-[background-color,transform] duration-200 hover:bg-cream motion-safe:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist md:inline-flex"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Analysis</span>
            </Link>

            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/30 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-white/10 active:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist md:hidden"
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
              className="border-t border-white/10 bg-navy px-4 pb-4 pt-3 md:hidden"
            >
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="mb-2 flex min-h-[44px] w-full items-center gap-2 rounded-full border border-white/20 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-white/10"
                >
                  {theme === "dark" ? (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Switch to {theme === "dark" ? "light" : "dark"} mode</span>
                </button>
                {NAV_ITEMS.map((item) => {
                  const isActive = item.match(location.pathname);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex min-h-[44px] items-center rounded-full px-4 text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-mist ${
                        isActive
                          ? "bg-mist font-semibold text-navy"
                          : "font-medium text-mist hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
                <Link
                  to="/analyses/new"
                  className="mt-3 flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-sand px-4 text-[14px] font-semibold text-navy transition-colors hover:bg-cream"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>New Analysis</span>
                </Link>
                {authenticated && user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setSignOutConfirmOpen(true);
                    }}
                    className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/30 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Sign Out ({user.name || user.email})</span>
                  </button>
                ) : authRequired ? (
                  <Link
                    to={`/login?next=${encodeURIComponent(location.pathname)}`}
                    className="mt-2 flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/30 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>Sign In with Google / GitHub</span>
                  </Link>
                ) : null}
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </header>

      <div aria-hidden="true" className="h-[65px] shrink-0" />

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

      <div aria-hidden="true" className="mx-auto mt-10 flex w-full max-w-[1160px] items-center gap-3 px-4 sm:px-6">
        <WaveDivider className="flex-1 text-sand" />
        <Sparkle className="h-3.5 w-3.5 text-sky" />
        <WaveDivider className="flex-1 text-sand" />
      </div>
      <footer className="relative mt-6 overflow-hidden bg-navy">
        <Sparkle twinkle={false} className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 text-white/[0.04]" />
        <div className="relative mx-auto flex max-w-[1160px] flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5 text-[15px] font-bold text-white">
              <span className="rounded-[7px] ring-1 ring-white/25">
                <BrandMark size={22} />
              </span>
              <span translate="no">SVARA AI</span>
              <span className="text-[12px] font-normal text-sand">
                Indonesian Aspect-Based Sentiment Analysis
              </span>
            </div>
            <p className="max-w-[460px] text-[13px] leading-relaxed text-mist">
              Domain-agnostic aspect discovery, Human-in-the-Loop review, and calibrated IndoBERT
              sentiment analytics.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-mist"
          >
            <Link to="/workspace" className="py-1 underline-offset-4 transition-colors hover:text-white hover:underline">
              Workspace
            </Link>
            <Link to="/analyses/new" className="py-1 underline-offset-4 transition-colors hover:text-white hover:underline">
              New Analysis
            </Link>
            <Link to="/docs" className="py-1 underline-offset-4 transition-colors hover:text-white hover:underline">
              Docs
            </Link>
            <Link to="/privacy" className="py-1 underline-offset-4 transition-colors hover:text-white hover:underline">
              Privacy
            </Link>
            <Link to="/terms" className="py-1 underline-offset-4 transition-colors hover:text-white hover:underline">
              Terms
            </Link>
            <button
              type="button"
              onClick={openPreferences}
              className="py-1 font-medium text-sand underline-offset-4 transition-colors hover:text-white hover:underline"
            >
              Cookie Settings
            </button>
          </nav>
        </div>
      </footer>
      <Modal
        open={signOutConfirmOpen}
        onClose={() => {
          if (!signingOut) setSignOutConfirmOpen(false);
        }}
        title="Keluar dari akun?"
        maxWidthClass="max-w-[440px]"
      >
        <div className="space-y-4">
          <p className="text-[14px] leading-relaxed text-ink-secondary">
            Anda sedang masuk sebagai{" "}
            <span className="font-semibold text-ink-primary">
              {user?.name || user?.email || "Pengguna"}
            </span>
            . Seluruh riwayat sesi analisis Anda tetap tersimpan aman dan dapat diakses kembali saat
            Anda masuk lagi.
          </p>
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <SecondaryButton
              type="button"
              disabled={signingOut}
              onClick={() => setSignOutConfirmOpen(false)}
            >
              Batal
            </SecondaryButton>
            <DangerButton
              type="button"
              disabled={signingOut}
              onClick={() => void handleConfirmSignOut()}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{signingOut ? "Keluar..." : "Ya, Sign Out"}</span>
            </DangerButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
