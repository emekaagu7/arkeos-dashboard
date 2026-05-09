import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GlobalLayout } from "./components/GlobalLayout";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const Landing = lazy(() =>
  import("./pages/Landing").then((m) => ({ default: m.Landing }))
);
const SymbolDeepView = lazy(() =>
  import("./pages/SymbolDeepView").then((m) => ({ default: m.SymbolDeepView }))
);
const FundamentalAnalysis = lazy(() =>
  import("./pages/FundamentalAnalysis").then((m) => ({ default: m.FundamentalAnalysis }))
);
const RiskDashboard = lazy(() =>
  import("./pages/RiskDashboard").then((m) => ({ default: m.RiskDashboard }))
);
const StrategyPerformance = lazy(() =>
  import("./pages/StrategyPerformance").then((m) => ({ default: m.StrategyPerformance }))
);
const News = lazy(() => import("./pages/News").then((m) => ({ default: m.News })));
const Signals = lazy(() => import("./pages/Signals").then((m) => ({ default: m.Signals })));
const Education = lazy(() => import("./pages/Education").then((m) => ({ default: m.Education })));
const Intelligence = lazy(() =>
  import("./pages/Intelligence").then((m) => ({ default: m.Intelligence }))
);

function PageLoader() {
  return (
    <div
      style={{
        minHeight: "100svh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0c0c0c",
        color: "#d4af5e",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 12,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
      }}
    >
      Loading...
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/signals" element={<Signals />} />
            <Route path="/education" element={<Education />} />
            <Route path="/news" element={<News />} />
            <Route path="/intelligence" element={<Intelligence />} />

            <Route path="/terminal" element={<GlobalLayout />}>
              <Route index element={<Navigate to="/terminal/deep-view" replace />} />
              <Route path="deep-view" element={<SymbolDeepView />} />
              <Route path="fundamentals" element={<FundamentalAnalysis />} />
              <Route path="risk" element={<RiskDashboard />} />
              <Route path="strategy" element={<StrategyPerformance />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
