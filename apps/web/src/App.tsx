import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LoadingSpinner } from "./components/ui";

const HomePage = lazy(() => import("./pages/HomePage").then((m) => ({ default: m.HomePage })));
const HistoryPage = lazy(() =>
  import("./pages/HistoryPage").then((m) => ({ default: m.HistoryPage }))
);
const ExecutivePage = lazy(() =>
  import("./pages/ExecutivePage").then((m) => ({ default: m.ExecutivePage }))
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
const AspectExplorerPage = lazy(() =>
  import("./pages/AspectExplorerPage").then((m) => ({ default: m.AspectExplorerPage }))
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Suspense fallback={<LoadingSpinner label="Memuat halaman…" />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/executive" element={<ExecutivePage />} />
            <Route path="/analyses/new" element={<NewAnalysisPage />} />
            <Route path="/analyses/:id/processing" element={<ProcessingPage />} />
            <Route path="/analyses/:id/review-aspects" element={<AspectReviewPage />} />
            <Route path="/analyses/:id/aspects" element={<AspectExplorerPage />} />
            <Route path="/analyses/:id" element={<DashboardPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
    </BrowserRouter>
  );
}
