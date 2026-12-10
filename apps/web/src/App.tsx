import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { AuthProvider } from "./components/AuthContext";
import { CookieConsentProvider } from "./components/CookieConsent";
import { ThemeProvider } from "./components/ThemeContext";
import { Layout } from "./components/Layout";
import { LoadingSpinner } from "./components/ui";

const LandingPage = lazy(() =>
  import("./pages/LandingPage").then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((m) => ({ default: m.LoginPage }))
);
const HomePage = lazy(() =>
  import("./pages/HomePage").then((m) => ({ default: m.HomePage }))
);
const NewAnalysisPage = lazy(() =>
  import("./pages/NewAnalysisPage").then((m) => ({ default: m.NewAnalysisPage }))
);
const ProcessingPage = lazy(() =>
  import("./pages/ProcessingPage").then((m) => ({ default: m.ProcessingPage }))
);
const AspectReviewPage = lazy(() =>
  import("./pages/AspectReviewPage").then((m) => ({ default: m.AspectReviewPage }))
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const AspectExplorerPage = lazy(() =>
  import("./pages/AspectExplorerPage").then((m) => ({ default: m.AspectExplorerPage }))
);
const DocsPage = lazy(() =>
  import("./pages/DocsPage").then((m) => ({ default: m.DocsPage }))
);
const PrivacyPage = lazy(() =>
  import("./pages/PrivacyPage").then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import("./pages/TermsPage").then((m) => ({ default: m.TermsPage }))
);

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <ThemeProvider>
            <CookieConsentProvider>
              <Layout>
                <Suspense fallback={<LoadingSpinner label="Memuat halaman…" />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/workspace" element={<HomePage />} />
                    <Route path="/analyses/new" element={<NewAnalysisPage />} />
                    <Route path="/analyses/:id/processing" element={<ProcessingPage />} />
                    <Route path="/analyses/:id/review-aspects" element={<AspectReviewPage />} />
                    <Route path="/analyses/:id" element={<DashboardPage />} />
                    <Route path="/analyses/:id/aspects" element={<AspectExplorerPage />} />
                    <Route path="/history" element={<Navigate to="/workspace" replace />} />
                    <Route
                      path="/executive"
                      element={<Navigate to="/workspace?tab=executive" replace />}
                    />
                    <Route path="/docs" element={<DocsPage />} />
                    <Route path="/privacy" element={<PrivacyPage />} />
                    <Route path="/terms" element={<TermsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </Layout>
            </CookieConsentProvider>
          </ThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
