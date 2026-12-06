import { Link } from "react-router-dom";
import { Card } from "../components/ui";
import { Sparkle, WaveDivider } from "../components/decor";
import { PageTransition } from "../lib/motion";

export function TermsPage() {
  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div className="relative">
        <Sparkle className="pointer-events-none absolute right-2 top-1 hidden h-6 w-6 text-sand sm:block" />
        <h1 className="text-[26px] font-extrabold tracking-[-0.025em] text-ink-primary sm:text-[32px]">
          Terms of Use
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">
          Ketentuan penggunaan platform SVARA AI untuk analitik sentimen berbasis aspek, riset
          akademik, dan evaluasi layanan.
        </p>
        <WaveDivider className="mt-5" />
      </div>

      <Card className="space-y-5 divide-y divide-sand-line text-[14px] leading-relaxed text-ink-secondary [&>div:not(:first-child)]:pt-5">
        <div>
          <h2 className="text-[16px] font-bold text-ink-primary">1. Dataset Responsibility</h2>
          <p className="mt-1">
            Pengguna bertanggung jawab penuh atas hak akses, izin penggunaan, dan penghapusan data
            pribadi sensitif (PII) pada dataset CSV atau XLSX yang diunggah ke SVARA AI.
          </p>
        </div>

        <div>
          <h2 className="text-[16px] font-bold text-ink-primary">2. Automated NLP Limitations</h2>
          <p className="mt-1">
            Pemetaan aspek dan skor sentimen dihasilkan secara otomatis oleh model Transformer
            (Multilingual MiniLM, IndoBERT-Large, dan IndoBERT-Base). Hasil analisis bersifat estimasi
            statistik dan disarankan tetap ditinjau oleh analis manusia sebelum digunakan untuk
            keputusan bisnis atau kebijakan kritis.
          </p>
        </div>

        <div>
          <h2 className="text-[16px] font-bold text-ink-primary">3. Privacy &amp; Storage</h2>
          <p className="mt-1">
            Informasi mengenai pengelolaan data sesi dan penyimpanan browser dijelaskan pada halaman{" "}
            <Link to="/privacy" className="font-semibold text-sky-ink underline decoration-sand underline-offset-2 transition-colors hover:text-navy hover:decoration-navy">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </Card>
    </PageTransition>
  );
}
