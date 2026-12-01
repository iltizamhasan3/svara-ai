import { useState } from "react";
import { ShieldCheck, SlidersHorizontal, Trash2 } from "lucide-react";
import { useCookieConsent } from "../components/CookieConsent";
import { Card, PrimaryButton, SecondaryButton } from "../components/ui";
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
      <div className="border-b border-[#E5E7EB] pb-5">
        <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#14633B]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Data Transparency</span>
        </div>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-[-0.025em] text-[#111827] sm:text-[32px]">
          Privacy Policy &amp; Cookie Notice
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
          Penjelasan transparan mengenai cara SVARA AI memproses file ulasan yang diunggah,
          menyimpan riwayat sesi, dan menggunakan penyimpanan browser.
        </p>
      </div>

      {clearedMsg ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[12px] border border-[#BBF7D0] bg-[#E3F4EA] px-4 py-3 text-[14px] font-medium text-[#14633B]"
        >
          {clearedMsg}
        </div>
      ) : null}

      <Card className="space-y-3">
        <h2 className="text-[18px] font-bold text-[#111827]">1. Uploaded Datasets &amp; Sessions</h2>
        <p className="text-[14px] leading-relaxed text-[#4B5563]">
          Berkas CSV atau XLSX yang Anda unggah diproses oleh layanan API dan ML Engine SVARA AI
          untuk segmentasi klausa, ekstraksi aspek, dan penilaian sentimen. Seluruh riwayat sesi
          dapat dihapus permanen kapan saja oleh pengguna melalui tombol Delete di Workspace.
        </p>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-[18px] font-bold text-[#111827]">
          2. Cookies &amp; Browser Storage (
          <code className="rounded bg-[#F4F5F8] px-1.5 py-0.5 font-mono text-[15px]">
            localStorage
          </code>
          )
        </h2>
        <p className="text-[14px] leading-relaxed text-[#4B5563]">
          SVARA AI tidak menggunakan cookie iklan pihak ketiga maupun pelacak lintas situs.
          Penyimpanan browser hanya digunakan untuk keperluan fungsional berikut:
        </p>
        <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-bold text-[#5B6573]">
                <th className="px-4 py-2.5">Storage Key</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              <tr>
                <td className="px-4 py-2.5 font-mono text-[12px] text-[#111827]">
                  svara_cookie_consent
                </td>
                <td className="px-4 py-2.5 font-semibold text-[#14633B]">Essential</td>
                <td className="px-4 py-2.5 text-[#4B5563]">
                  Menyimpan pilihan persetujuan cookie agar banner tidak tampil berulang.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-[12px] text-[#111827]">
                  rememberUiFilters
                </td>
                <td className="px-4 py-2.5 text-[#5B6573]">Optional</td>
                <td className="px-4 py-2.5 text-[#4B5563]">
                  Mengingat preferensi filter dan tampilan Workspace di browser Anda.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E5E7EB] bg-[#F9FAFB] p-4">
          <div className="text-[13px] text-[#4B5563]">
            Current preference:{" "}
            <strong className="text-[#111827]">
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
