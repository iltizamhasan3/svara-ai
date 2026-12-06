import { useState } from "react";
import { ShieldCheck, SlidersHorizontal, Trash2 } from "lucide-react";
import { useCookieConsent } from "../components/CookieConsent";
import { Card, PrimaryButton, SecondaryButton } from "../components/ui";
import { Sparkle, WaveDivider } from "../components/decor";
import { PageTransition } from "../lib/motion";

export function PrivacyPage() {
  const { consent, openPreferences, resetPreferences } = useCookieConsent();
  const [clearedMsg, setClearedMsg] = useState("");

  function handleResetBrowserData() {
    resetPreferences();
    setClearedMsg("Browser storage preferences have been reset.");
  }

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div className="relative">
        <Sparkle className="pointer-events-none absolute right-2 top-1 hidden h-6 w-6 text-sand sm:block" />
        <div className="inline-flex items-center gap-2 rounded-full bg-sentiment-posBg px-3 py-1 text-[13px] font-semibold text-sentiment-posText">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Data Transparency</span>
        </div>
        <h1 className="mt-3 text-[26px] font-extrabold tracking-[-0.025em] text-ink-primary sm:text-[32px]">
          Privacy Policy &amp; Cookie Notice
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">
          Penjelasan transparan mengenai cara SVARA AI memproses file ulasan yang diunggah,
          menyimpan riwayat sesi, dan menggunakan penyimpanan browser.
        </p>
        <WaveDivider className="mt-5" />
      </div>

      {clearedMsg ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[14px] border border-sentiment-pos/30 bg-sentiment-posBg px-4 py-3 text-[14px] font-medium text-sentiment-posText"
        >
          {clearedMsg}
        </div>
      ) : null}

      <Card className="space-y-3">
        <h2 className="text-[18px] font-bold text-ink-primary">1. Uploaded Datasets &amp; Sessions</h2>
        <p className="text-[14px] leading-relaxed text-ink-secondary">
          Berkas CSV atau XLSX yang Anda unggah diproses oleh layanan API dan ML Engine SVARA AI
          untuk segmentasi klausa, ekstraksi aspek, dan penilaian sentimen. Seluruh riwayat sesi
          dapat dihapus permanen kapan saja oleh pengguna melalui tombol Delete di Workspace.
        </p>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-[18px] font-bold text-ink-primary">
          2. Cookies &amp; Browser Storage (
          <code className="rounded bg-mist-soft px-1.5 py-0.5 font-mono text-[15px]">
            localStorage
          </code>
          )
        </h2>
        <p className="text-[14px] leading-relaxed text-ink-secondary">
          SVARA AI tidak menggunakan cookie iklan pihak ketiga maupun pelacak lintas situs.
          Penyimpanan browser hanya digunakan untuk keperluan fungsional berikut:
        </p>
        <div className="overflow-x-auto rounded-[14px] border border-sand-line">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-sand-line bg-cream-soft text-[12px] font-bold text-ink-muted">
                <th className="px-4 py-2.5">Storage Key</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-line">
              <tr>
                <td className="px-4 py-2.5 font-mono text-[12px] text-ink-primary">
                  svara_cookie_consent
                </td>
                <td className="px-4 py-2.5 font-semibold text-sentiment-posText">Essential</td>
                <td className="px-4 py-2.5 text-ink-secondary">
                  Menyimpan pilihan persetujuan cookie agar banner tidak tampil berulang.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-[12px] text-ink-primary">
                  rememberUiFilters
                </td>
                <td className="px-4 py-2.5 text-ink-muted">Optional</td>
                <td className="px-4 py-2.5 text-ink-secondary">
                  Mengingat preferensi filter dan tampilan Workspace di browser Anda.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-dashed border-sand bg-cream-soft p-4">
          <div className="text-[13px] text-ink-secondary">
            Current preference:{" "}
            <strong className="text-ink-primary">
              {consent
                ? consent.rememberUiFilters
                  ? "Essential + UI Preferences"
                  : "Essential Only"
                : "Not set"}
            </strong>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PrimaryButton type="button" onClick={openPreferences}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Cookie Settings</span>
            </PrimaryButton>
            <SecondaryButton type="button" onClick={handleResetBrowserData}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Reset Browser Storage</span>
            </SecondaryButton>
          </div>
        </div>
      </Card>
    </PageTransition>
  );
}
