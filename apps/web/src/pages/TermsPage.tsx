import { Link } from "react-router-dom";
import { Card } from "../components/ui";
import { PageTransition } from "../lib/motion";

export function TermsPage() {
  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[#E5E7EB] pb-5">
        <h1 className="text-[26px] font-extrabold tracking-[-0.025em] text-[#111827] sm:text-[32px]">
          Ketentuan Penggunaan
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
          Pedoman penggunaan perangkat lunak SVARA AI untuk riset akademik, evaluasi layanan, dan
          pengujian lokal.
        </p>
      </div>

      <Card className="space-y-4 text-[14px] leading-relaxed text-[#4B5563]">
        <div>
          <h2 className="text-[16px] font-bold text-[#111827]">1. Ruang Lingkup Penggunaan</h2>
          <p className="mt-1">
            SVARA AI disediakan sebagai perangkat lunak analitik sentimen berbasis aspek yang
            dijalankan secara lokal. Pengguna bertanggung jawab atas legalitas dan izin penggunaan
            dataset CSV/XLSX yang diunggah ke instans lokal masing-masing.
          </p>
        </div>

        <div>
          <h2 className="text-[16px] font-bold text-[#111827]">
            2. Batasan Model Pembelajaran Mesin
          </h2>
          <p className="mt-1">
            Klasifikasi sentimen dan pemetaan aspek dihasilkan secara otomatis oleh model
            Transformer (Multilingual MiniLM, IndoBERT, dan IndoBERTweet). Meskipun telah melalui
            evaluasi lintas domain, hasil prediksi tetap bersifat estimasi statistik dan disarankan
            untuk ditinjau kembali oleh analis manusia sebelum digunakan dalam pengambilan keputusan
            kritis.
          </p>
        </div>

        <div>
          <h2 className="text-[16px] font-bold text-[#111827]">3. Privasi &amp; Data Lokal</h2>
          <p className="mt-1">
            Tidak ada data pengguna yang dikirim ke pengembang. Detail penyimpanan SQLite lokal dan
            preferensi browser dijelaskan di halaman{" "}
            <Link to="/privacy" className="font-semibold text-[#2F5BEA] hover:underline">
              Kebijakan Privasi &amp; Data
            </Link>
            .
          </p>
        </div>
      </Card>
    </PageTransition>
  );
}
