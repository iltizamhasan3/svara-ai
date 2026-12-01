import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Cookie, SlidersHorizontal } from "lucide-react";
import { APPLE_SOFT_SPRING } from "../lib/motion";
import { Modal, PrimaryButton, SecondaryButton } from "./ui";

export interface CookieConsentState {
  essential: true;
  rememberUiFilters: boolean;
  decidedAt: string;
}

const STORAGE_KEY = "svara_cookie_consent";
export const WORKSPACE_PREFS_KEY = "svara_workspace_prefs";

interface CookieConsentContextValue {
  consent: CookieConsentState | null;
  openPreferences: () => void;
  updateConsent: (rememberUiFilters: boolean) => void;
  resetPreferences: () => void;
}

const CookieConsentContext = createContext<CookieConsentContextValue | null>(null);

function readStoredConsent(): CookieConsentState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (typeof parsed.rememberUiFilters === "boolean" && typeof parsed.decidedAt === "string") {
      return {
        essential: true,
        rememberUiFilters: parsed.rememberUiFilters,
        decidedAt: parsed.decidedAt,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<CookieConsentState | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [draftRememberFilters, setDraftRememberFilters] = useState(true);

  useEffect(() => {
    const stored = readStoredConsent();
    setConsent(stored);
    if (stored) {
      setDraftRememberFilters(stored.rememberUiFilters);
    }
    setHydrated(true);
  }, []);

  const updateConsent = useCallback((rememberUiFilters: boolean) => {
    const next: CookieConsentState = {
      essential: true,
      rememberUiFilters,
      decidedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      if (!rememberUiFilters) {
        window.localStorage.removeItem(WORKSPACE_PREFS_KEY);
      }
    } catch {
      // Ignore storage quota errors in restricted browser contexts.
    }
    setConsent(next);
    setDraftRememberFilters(rememberUiFilters);
    setModalOpen(false);
  }, []);

  const resetPreferences = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(WORKSPACE_PREFS_KEY);
    } catch {
      // Ignore storage errors.
    }
    setConsent(null);
    setDraftRememberFilters(true);
  }, []);

  const openPreferences = useCallback(() => {
    setDraftRememberFilters(consent ? consent.rememberUiFilters : true);
    setModalOpen(true);
  }, [consent]);

  const showBanner = hydrated && consent === null && !modalOpen;

  return (
    <CookieConsentContext.Provider
      value={{ consent, openPreferences, updateConsent, resetPreferences }}
    >
      {children}

      <AnimatePresence>
        {showBanner ? (
          <motion.aside
            aria-label="Cookie and storage preferences"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={APPLE_SOFT_SPRING}
            className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-[760px] rounded-[16px] border border-[#E5E7EB] bg-white p-5 shadow-[0_12px_40px_rgba(17,24,39,0.12)]"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[14px] font-bold text-[#111827]">
                  <Cookie className="h-4 w-4 text-[#2F5BEA]" aria-hidden="true" />
                  <span>Cookie &amp; Storage Notice</span>
                </div>
                <p className="text-[13px] leading-relaxed text-[#4B5563]">
                  SVARA AI menggunakan penyimpanan browser esensial untuk menjalankan aplikasi dan
                  mengingat preferensi filter Anda. Lihat detail lengkap di{" "}
                  <Link
                    to="/privacy"
                    className="font-semibold text-[#2F5BEA] underline underline-offset-2 hover:text-[#2347B8]"
                  >
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <SecondaryButton
                  type="button"
                  onClick={openPreferences}
                  className="h-[44px] px-3.5 text-[13px]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Customize</span>
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  onClick={() => updateConsent(false)}
                  className="h-[44px] px-3.5 text-[13px]"
                >
                  Essential Only
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  onClick={() => updateConsent(true)}
                  className="h-[44px] px-4 text-[13px]"
                >
                  Accept All
                </PrimaryButton>
              </div>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      <Modal
        open={modalOpen}
        title="Cookie & Storage Settings"
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-[520px]"
      >
        <div className="space-y-4 text-[14px] text-[#4B5563]">
          <p>
            Atur preferensi penyimpanan browser yang digunakan SVARA AI. Kami tidak menggunakan
            cookie iklan pihak ketiga.
          </p>

          <div className="rounded-[12px] border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-[#111827]">Essential Storage</div>
                <p className="mt-0.5 text-[12px] text-[#5B6573]">
                  Menyimpan status persetujuan cookie (
                  <code className="rounded bg-[#EEF0F3] px-1 py-0.5 font-mono text-[11px]">
                    svara_cookie_consent
                  </code>
                  ) agar banner tidak muncul berulang.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[#E3F4EA] px-2.5 py-1 text-[12px] font-semibold text-[#14633B]">
                Always On
              </span>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <label htmlFor="toggle-ui-filters" className="block font-bold text-[#111827]">
                  UI Preferences (Optional)
                </label>
                <p className="mt-0.5 text-[12px] text-[#5B6573]">
                  Mengingat preferensi filter dan tampilan workspace Anda di browser.
                </p>
              </div>
              <input
                id="toggle-ui-filters"
                type="checkbox"
                checked={draftRememberFilters}
                onChange={(e) => setDraftRememberFilters(e.target.checked)}
                className="h-5 w-5 rounded border-[#D1D5DB] text-[#2F5BEA] focus:ring-[#2F5BEA]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4">
            <Link
              to="/privacy"
              onClick={() => setModalOpen(false)}
              className="text-[13px] font-semibold text-[#2F5BEA] hover:underline"
            >
              Read Privacy Policy
            </Link>
            <div className="flex items-center gap-2">
              <SecondaryButton type="button" onClick={() => updateConsent(false)}>
                Essential Only
              </SecondaryButton>
              <PrimaryButton type="button" onClick={() => updateConsent(draftRememberFilters)}>
                Save Preferences
              </PrimaryButton>
            </div>
          </div>
        </div>
      </Modal>
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent() {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) {
    throw new Error("useCookieConsent must be used inside CookieConsentProvider");
  }
  return ctx;
}
