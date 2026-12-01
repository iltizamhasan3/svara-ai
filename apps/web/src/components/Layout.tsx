import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { getHealth } from "../lib/api";
import type { HealthResponse } from "../lib/types";

const NAV_ITEMS = [
  { to: "/", label: "Beranda", match: (p: string) => p === "/" },
  {
    to: "/analyses/new",
    label: "Analisis Baru",
    match: (p: string) => p.startsWith("/analyses/new"),
  },
  {
    to: "/history",
    label: "Riwayat",
    match: (p: string) => p.startsWith("/history"),
  },
  {
    to: "/executive",
    label: "Dashboard Executive",
    match: (p: string) => p.startsWith("/executive"),
  },
];

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [health, setHealth] = useState<HealthResponse | null>(null);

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

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#1B2430]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-[8px] focus:bg-[#2F5BEA] focus:px-4 focus:py-2 focus:text-[14px] focus:font-bold focus:text-white"
      >
        Langsung ke konten utama
      </a>

      <header className="sticky top-0 z-30 h-[61px] border-b border-[#E3E7ED] bg-white">
        <div className="mx-auto flex h-full max-w-[1160px] items-center justify-between px-6">
          <div className="flex h-full items-center gap-8">
            <Link
              to="/"
              translate="no"
              className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-[#1B2430] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2F5BEA]"
            >
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-[#2F5BEA]"
              />
              <span>SVARA&nbsp;AI</span>
            </Link>

            <nav className="flex h-full items-center gap-6" aria-label="Navigasi utama">
              {NAV_ITEMS.map((item) => {
                const isActive = item.match(location.pathname);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex h-full items-center text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5BEA] ${
                      isActive
                        ? "font-bold text-[#2F5BEA]"
                        : "text-[#4B5563] hover:text-[#1B2430]"
                    }`}
                  >
                    {item.label}
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F5BEA]"
                      />
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div
            role="status"
            aria-live="polite"
            className="hidden items-center gap-2 rounded-full border border-[#E3E7ED] bg-[#F7F8FA] px-3 py-1 text-[12px] text-[#4B5563] sm:flex"
            title={
              mlReady
                ? `ML Engine aktif (${health?.ml_detail?.sentiment_mode ?? "ONNX"})`
                : "ML Engine lokal belum terhubung"
            }
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                mlReady ? "bg-[#1F7A4D]" : "bg-[#B3361F]"
              }`}
            />
            <span>{mlReady ? "ML Engine Siap · IndoBERT ONNX" : "ML Engine Offline"}</span>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1160px] px-6 py-7">
        {children}
      </main>
    </div>
  );
}
