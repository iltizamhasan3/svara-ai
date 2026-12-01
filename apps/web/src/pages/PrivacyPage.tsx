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
    setClearedMsg("Preferensi penyimpanan browser lokal telah direset.");
  }

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[#E5E7EB] pb-5">
        <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#14633B]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Arsitektur Local-First</span>
        </div>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-[-0.025em] text-[#111827] sm:text-[32px]">
          Kebijakan Privasi, Data Lokal &amp; Cookie
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
          SVARA AI dirancang untuk dijalankan sepenuhnya di komputer atau server lokal Anda tanpa
          mengirim data ulasan maupun analitik penggunaan ke pihak ketiga.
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
        <h2 className="text-[18px] font-bold text-[#111827]">1. Pemrosesan &amp; Penyimpanan Data</h2>
        <p className="text-[14px] leading-relaxed text-[#4B5563]">
          Setiap file CSV atau XLSX yang Anda unggah diproses oleh kontainer Go (`svara-app`) dan
          kontainer Python ONNX Runtime (`svara-ml`) melalui jaringan internal Docker. Tidak ada
          panggilan API eksternal saat deteksi aspek maupun klasifikasi sentimen berlangsung.
        </p>
        <p className="text-[14px] leading-relaxed text-[#4B5563]">
          Hasil analisis disimpan secara persisten di berkas SQLite lokal{" "}
          <code className="rounded bg-[#F4F5F8] px-1.5 py-0.5 text-[13px] text-[#111827]">
            data/storage/svara.db
          </code>
          . Anda memiliki kendali penuh untuk menghapus sesi kapan saja lewat tombol Hapus di
          Workspace atau Riwayat.
        </p>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-[18px] font-bold text-[#111827]">
          2. Cookie &amp; Penyimpanan Browser (`localStorage`)
        </h2>
        <p className="text-[14px] leading-relaxed text-[#4B5563]">
          SVARA AI tidak menggunakan cookie iklan, tidak memakai pelacak lintas situs, dan tidak
          memuat skrip analitik pihak ketiga. Penyimpanan browser hanya digunakan untuk dua hal
          berikut:
        </p>
        <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-bold text-[#5B6573]">
                <th className="px-4 py-2.5">Kunci Penyimpanan</th>
                <th className="px-4 py-2.5">Kategori</th>
                <th className="px-4 py-2.5">Tujuan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              <tr>
                <td className="px-4 py-2.5 font-mono text-[12px] text-[#111827]">
                  svara_cookie_consent
                </td>
                <td className="px-4 py-2.5 font-semibold text-[#14633B]">Esensial</td>
                <td className="px-4 py-2.5 text-[#4B5563]">
                  Mencatat pilihan persetujuan cookie lokal agar banner tidak muncul berulang kali.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-[12px] text-[#111827]">
                  rememberUiFilters
                </td>
                <td className="px-4 py-2.5 text-[#5B6573]">Opsional</td>
                <td className="px-4 py-2.5 text-[#4B5563]">
                  Menyimpan preferensi tampilan antarmuka secara lokal di browser Anda.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E5E7EB] bg-[#F9FAFB] p-4">
          <div className="text-[13px] text-[#4B5563]">
            Status saat ini:{" "}
            <strong className="text-[#111827]">
              {consent
                ? consent.rememberUiFilters
                  ? "Esensial + Preferensi UI aktif"
                  : "Hanya Penyimpanan Esensial"
                : "Belum dipilih"}
            </strong>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PrimaryButton type="button" onClick={openPreferences}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Ubah Preferensi Cookie</span>
            </PrimaryButton>
            <SecondaryButton type="button" onClick={handleResetBrowserData}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Reset Preferensi Browser</span>
            </SecondaryButton>
          </div>
        </div>
      </Card>
    </PageTransition>
  );
}
