import { Suspense, lazy } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppErrorBoundary } from "@/components/common/AppErrorBoundary";
import { ErrorView, LoadingView } from "@/components/aece";
import { AppShell } from "@/components/shell/AppShell";
import { V1ApiError } from "@/lib/api/client";
import { AuthProvider, useAuth } from "@/lib/auth/AuthContext";
import { AuthGate } from "@/pages/AuthGate";

const CommandCenter = lazy(() =>
  import("@/pages/CommandCenter").then((m) => ({ default: m.CommandCenter })),
);
const CognitionLab = lazy(() =>
  import("@/pages/CognitionLab").then((m) => ({ default: m.CognitionLab })),
);
const AiSystemRegistry = lazy(() =>
  import("@/pages/AiSystemRegistry").then((m) => ({ default: m.AiSystemRegistry })),
);
const AiSystemDetail = lazy(() =>
  import("@/pages/AiSystemDetail").then((m) => ({ default: m.AiSystemDetail })),
);
const FairnessLab = lazy(() =>
  import("@/pages/FairnessLab").then((m) => ({ default: m.FairnessLab })),
);
const RiskIntelligence = lazy(() =>
  import("@/pages/RiskIntelligence").then((m) => ({ default: m.RiskIntelligence })),
);
const ExplainabilityLab = lazy(() =>
  import("@/pages/ExplainabilityLab").then((m) => ({ default: m.ExplainabilityLab })),
);
const SimulationLab = lazy(() =>
  import("@/pages/SimulationLab").then((m) => ({ default: m.SimulationLab })),
);
const GovernanceCenter = lazy(() =>
  import("@/pages/GovernanceCenter").then((m) => ({ default: m.GovernanceCenter })),
);
const DecisionHistory = lazy(() =>
  import("@/pages/DecisionHistory").then((m) => ({ default: m.DecisionHistory })),
);
const AuditTrail = lazy(() =>
  import("@/pages/AuditTrail").then((m) => ({ default: m.AuditTrail })),
);
const ResearchWorkbench = lazy(() =>
  import("@/pages/ResearchWorkbench").then((m) => ({ default: m.ResearchWorkbench })),
);
const ReportsCenter = lazy(() =>
  import("@/pages/ReportsCenter").then((m) => ({ default: m.ReportsCenter })),
);
const WorkspaceSettings = lazy(() =>
  import("@/pages/WorkspaceSettings").then((m) => ({ default: m.WorkspaceSettings })),
);
const NotFound = lazy(() => import("@/pages/not-found"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60,
      retry: (failureCount, error) => {
        if (error instanceof V1ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

function ProtectedRouter() {
  const { isLoading, error, authenticated, refreshAuth } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <LoadingView label="Verifying workspace session..." />
      </div>
    );
  }

  if (error && !authenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <ErrorView
          title="Unable to verify workspace session"
          error={error}
          onRetry={() => void refreshAuth()}
        />
      </div>
    );
  }

  if (!authenticated) {
    return <AuthGate />;
  }

  return (
    <AppShell>
      <Suspense fallback={<LoadingView label="Loading intelligence module..." />}>
        <Switch>
          <Route path="/" component={CommandCenter} />
          <Route path="/cognition" component={CognitionLab} />
          <Route path="/scenario" component={CognitionLab} />
          <Route path="/systems" component={AiSystemRegistry} />
          <Route path="/systems/:id" component={AiSystemDetail} />
          <Route path="/fairness" component={FairnessLab} />
          <Route path="/risk" component={RiskIntelligence} />
          <Route path="/explainability" component={ExplainabilityLab} />
          <Route path="/simulation" component={SimulationLab} />
          <Route path="/governance" component={GovernanceCenter} />
          <Route path="/history" component={DecisionHistory} />
          <Route path="/audit" component={AuditTrail} />
          <Route path="/research" component={ResearchWorkbench} />
          <Route path="/reports" component={ReportsCenter} />
          <Route path="/settings" component={WorkspaceSettings} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </AppShell>
  );
}

function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
        <MotionConfig reducedMotion="user">
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <TooltipProvider>
                <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                  <ProtectedRouter />
                </WouterRouter>
                <Toaster />
              </TooltipProvider>
            </AuthProvider>
          </QueryClientProvider>
        </MotionConfig>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

export default App;
