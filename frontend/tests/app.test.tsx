import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { LoginPage } from '@/features/auth/LoginPage';
import { LandingPage } from '@/features/landing/LandingPage';
import { OverviewPage } from '@/features/dashboard/OverviewPage';
import { AppProvider } from '@/stores/app-store';

function renderWithProviders(ui: React.ReactElement, initialRoute = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AppProvider>
        <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
      </AppProvider>
    </QueryClientProvider>,
  );
}

describe('REPOINTEL AI Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('renders landing page with product headline and CTA', () => {
    renderWithProviders(<LandingPage />);
    expect(
      screen.getByText(/Understand complex repositories with verified code evidence/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect GitHub repository/i })).toBeInTheDocument();
  });

  it('validates login form inputs before calling backend', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      '/login',
    );

    await user.click(screen.getByRole('button', { name: /Sign in/i }));
    expect(await screen.findByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(await screen.findByText(/Password is required/i)).toBeInTheDocument();
  });

  it('renders overview metrics from real API response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          connected_repositories: 2,
          total_indexed_files: 48,
          total_indexed_chunks: 185,
          total_symbols: 94,
          open_security_findings: 1,
          high_risk_files_count: 3,
          recent_repositories: [
            {
              id: 1,
              full_name: 'acme/repointel',
              active_branch: 'main',
              index_status: 'completed',
              total_files: 48,
              total_chunks: 185,
            },
          ],
          recent_investigations: [],
          recent_indexing_jobs: [],
          pull_request_risk_summary: [],
          system_health: {
            api_status: 'healthy',
            llm_provider: 'local_synthesizer',
            embedding_provider: 'local_tfidf',
            database_dialect: 'sqlite',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    renderWithProviders(<OverviewPage />);
    await waitFor(() => expect(screen.getByText('48')).toBeInTheDocument());
    expect(screen.getByText('185')).toBeInTheDocument();
    expect(screen.getByText('acme/repointel')).toBeInTheDocument();
  });
});
