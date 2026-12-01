import { Link } from "react-router-dom";
import { Card } from "../components/ui";
import { PageTransition } from "../lib/motion";

export function TermsPage() {
  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[#E5E7EB] pb-5">
        <h1 className="text-[26px] font-extrabold tracking-[-0.025em] text-[#111827] sm:text-[32px]">
          Terms of Use
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
          Ketentuan penggunaan platform SVARA AI untuk analitik sentimen berbasis aspek, riset
          akademik, dan evaluasi layanan.
        </p>
      </div>

      <Card className="space-y-4 text-[14px] leading-relaxed text-[#4B5563]">
        <div>
          <h2 className="text-[16px] font-bold text-[#111827]">1. Dataset Responsibility</h2>
          <p className="mt-1">
            Pengguna bertanggung jawab penuh atas hak akses, izin penggunaan, dan penghapusan data
            pribadi sensitif (PII) pada dataset CSV atau XLSX yang diunggah ke SVARA AI.
          </p>
        </div>

        <div>
          <h2 className="text-[16px] font-bold text-[#111827]">2. Automated NLP Limitations</h2>
          <p className="mt-1">
            Pemetaan aspek dan skor sentimen dihasilkan secara otomatis oleh model Transformer
            (Multilingual MiniLM, IndoBERT, dan IndoBERTweet). Hasil analisis bersifat estimasi
            statistik dan disarankan tetap ditinjau oleh analis manusia sebelum digunakan untuk
            keputusan bisnis atau kebijakan kritis.
          </p>
        </div>

        <div>
          <h2 className="text-[16px] font-bold text-[#111827]">3. Privacy &amp; Storage</h2>
          <p className="mt-1">
            Informasi mengenai pengelolaan data sesi dan penyimpanan browser dijelaskan pada halaman{" "}
            <Link to="/privacy" className="font-semibold text-[#2F5BEA] hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </Card>
    </PageTransition>
  );
}
