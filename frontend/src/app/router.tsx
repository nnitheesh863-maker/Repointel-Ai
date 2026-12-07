import { Navigate, Outlet, createBrowserRouter } from 'react-router-dom';

import { AppShell } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui/primitives';
import { ArchitecturePage } from '@/features/architecture/ArchitecturePage';
import { AssistantPage } from '@/features/assistant/AssistantPage';
import { GitHubCallbackPage } from '@/features/auth/GitHubCallbackPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { BugInvestigationPage } from '@/features/bug-investigation/BugInvestigationPage';
import { CodeExplorerPage } from '@/features/code-explorer/CodeExplorerPage';
import { CommitsPage } from '@/features/commits/CommitsPage';
import { OverviewPage } from '@/features/dashboard/OverviewPage';
import { DependenciesPage } from '@/features/dependencies/DependenciesPage';
import { EvaluationPage } from '@/features/evaluation/EvaluationPage';
import { LandingPage } from '@/features/landing/LandingPage';
import { PullRequestsPage } from '@/features/pull-requests/PullRequestsPage';
import { RepositoriesPage } from '@/features/repositories/RepositoriesPage';
import { RiskAnalyticsPage } from '@/features/risk-analytics/RiskAnalyticsPage';
import { SecurityPage } from '@/features/security/SecurityPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { useAppStore } from '@/stores/app-store';

function ProtectedRoute() {
  const { user, authLoading } = useAppStore();
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-8">
        <Skeleton className="h-12 w-64" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export const router = createBrowserRouter(
  [
    { path: '/', element: <LandingPage /> },
    { path: '/login', element: <LoginPage /> },
    { path: '/register', element: <RegisterPage /> },
    { path: '/oauth/github/callback', element: <GitHubCallbackPage /> },
    {
      path: '/app',
      element: <ProtectedRoute />,
      children: [
        {
          element: <AppShell />,
          children: [
            { index: true, element: <Navigate to="/app/overview" replace /> },
            { path: 'overview', element: <OverviewPage /> },
            { path: 'repositories', element: <RepositoriesPage /> },
            { path: 'commits', element: <CommitsPage /> },
            { path: 'assistant', element: <AssistantPage /> },
            { path: 'code-explorer', element: <CodeExplorerPage /> },
            { path: 'architecture', element: <ArchitecturePage /> },
            { path: 'bug-investigation', element: <BugInvestigationPage /> },
            { path: 'dependencies', element: <DependenciesPage /> },
            { path: 'pull-requests', element: <PullRequestsPage /> },
            { path: 'security', element: <SecurityPage /> },
            { path: 'risk-analytics', element: <RiskAnalyticsPage /> },
            { path: 'evaluation', element: <EvaluationPage /> },
            { path: 'settings', element: <SettingsPage /> },
          ],
        },
      ],
    },
    { path: '*', element: <Navigate to="/" replace /> },
  ],
  {
    future: {
      v7_relativeSplatPath: true,
      v7_fetcherPersist: true,
      v7_normalizeFormMethod: true,
      v7_partialHydration: true,
      v7_skipActionErrorRevalidation: true,
    },
  },
);
