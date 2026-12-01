import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AspectExplorerPage } from "./pages/AspectExplorerPage";
import { AspectReviewPage } from "./pages/AspectReviewPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ExecutivePage } from "./pages/ExecutivePage";
import { HistoryPage } from "./pages/HistoryPage";
import { HomePage } from "./pages/HomePage";
import { NewAnalysisPage } from "./pages/NewAnalysisPage";
import { ProcessingPage } from "./pages/ProcessingPage";

export function App() {
  return (
    <BrowserRouter>
      <Layout>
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
      </Layout>
    </BrowserRouter>
  );
}
