import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { CommitsPage } from '@/features/commits/CommitsPage';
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
    localStorage.clear();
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
    expect(screen.getByText(/GitHub Vault 3D/i)).toBeInTheDocument();
  });

  it('renders dedicated GitHub Branch 3D scene on RegisterPage', () => {
    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>,
      '/register',
    );
    expect(screen.getByText(/Git Branch 3D/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Create your workspace/i })).toBeInTheDocument();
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
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.getByText(/Live Repository Intelligence Graph/i)).toBeInTheDocument();
    expect(screen.getByText('185')).toBeInTheDocument();
    expect(screen.getByText('acme/repointel')).toBeInTheDocument();
  });

  it('switches connected repositories on CommitsPage and renders commit history', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/api/v1/repositories/2/commits')) {
        return new Response(
          JSON.stringify([
            {
              id: 21,
              repository_id: 2,
              sha: 'def567890abcdef1234567890abcdef123456789',
              author_name: 'alice',
              author_email: 'alice@example.com',
              message: 'Fix auth middleware token refresh',
              committed_at: '2026-12-07T10:00:00Z',
              additions: 24,
              deletions: 6,
              files_changed: 1,
              changed_paths: ['app/auth.py'],
              changed_files_detail: [
                { filename: 'app/auth.py', status: 'modified', additions: 24, deletions: 6 },
              ],
              is_bug_fix: true,
              html_url: 'https://github.com/beta/two/commit/def5678',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/v1/repositories')) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              full_name: 'alpha/one',
              name: 'one',
              github_owner: 'alpha',
              description: 'First repo',
              html_url: 'https://github.com/alpha/one',
              default_branch: 'main',
              active_branch: 'main',
              is_private: false,
              primary_language: 'Python',
              stars_count: 1,
              index_status: 'completed',
              last_indexed_at: null,
              last_indexed_commit: null,
              last_error: null,
              total_files: 10,
              total_chunks: 20,
              total_symbols: 12,
              created_at: '2026-12-01T00:00:00Z',
            },
            {
              id: 2,
              full_name: 'beta/two',
              name: 'two',
              github_owner: 'beta',
              description: 'Second repo',
              html_url: 'https://github.com/beta/two',
              default_branch: 'main',
              active_branch: 'main',
              is_private: false,
              primary_language: 'TypeScript',
              stars_count: 2,
              index_status: 'completed',
              last_indexed_at: null,
              last_indexed_commit: null,
              last_error: null,
              total_files: 12,
              total_chunks: 30,
              total_symbols: 15,
              created_at: '2026-12-02T00:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWithProviders(<CommitsPage />);
    const betaButton = await screen.findByRole('button', { name: 'beta/two' });
    await user.click(betaButton);

    expect(await screen.findByText(/Fix auth middleware token refresh/i)).toBeInTheDocument();
    expect(screen.getByText('def5678')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ask AI/i })).toBeInTheDocument();
  });

  it('does not fetch commits for stale unowned activeRepoId from localStorage', async () => {
    localStorage.setItem('repointel_active_repo', '6');
    localStorage.setItem('repointel_active_repo_owner', '999');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWithProviders(<CommitsPage />);
    await screen.findByText(/Select or connect a repository/i);
    const calledUrls = fetchSpy.mock.calls.map(([req]) =>
      typeof req === 'string' ? req : req instanceof URL ? req.toString() : req.url,
    );
    expect(calledUrls.some((u) => u.includes('/repositories/6/commits'))).toBe(false);
  });
});
