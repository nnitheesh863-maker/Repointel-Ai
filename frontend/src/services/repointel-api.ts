import { apiRequest } from '@/services/api-client';
import type {
  ArchitectureOverview,
  AuthTokens,
  ChatMessage,
  CodeSymbol,
  CommitItem,
  Conversation,
  DependencyEdge,
  EvaluationRun,
  GitHubInstallation,
  IndexingJob,
  InvestigationReport,
  OverviewAnalytics,
  PlatformSettings,
  PullRequestItem,
  RepoFileDetail,
  RepoFileSummary,
  Repository,
  RiskAnalyticsSummary,
  SecurityFinding,
  User,
} from '@/types/api';

export const repointelApi = {
  auth: {
    register: (data: { email: string; full_name: string; password: string }) =>
      apiRequest<AuthTokens>('/auth/register', { method: 'POST', body: data, skipAuth: true }),
    login: (data: { email: string; password: string }) =>
      apiRequest<AuthTokens>('/auth/login', { method: 'POST', body: data, skipAuth: true }),
    logout: () => apiRequest<void>('/auth/logout', { method: 'POST' }),
    me: () => apiRequest<User>('/auth/me'),
    githubStatus: () => apiRequest<GitHubInstallation | null>('/auth/github/status'),
    githubOAuthStart: () =>
      apiRequest<{ authorize_url: string; state: string; oauth_configured: boolean }>(
        '/auth/github/start',
      ),
    githubOAuthCallback: (data: { code: string; state: string }) =>
      apiRequest<GitHubInstallation>('/auth/github/callback', { method: 'POST', body: data }),
    githubConnectToken: (data: { access_token: string; github_username?: string }) =>
      apiRequest<GitHubInstallation>('/auth/github/connect-token', {
        method: 'POST',
        body: data,
      }),
  },

  repositories: {
    list: () => apiRequest<Repository[]>('/repositories'),
    get: (id: number) => apiRequest<Repository>(`/repositories/${id}`),
    connect: (data: { full_name: string; branch?: string; local_path?: string }) =>
      apiRequest<Repository>('/repositories/connect', { method: 'POST', body: data }),
    switchBranch: (id: number, branch: string) =>
      apiRequest<Repository>(`/repositories/${id}/branch`, {
        method: 'POST',
        body: { branch },
      }),
    remove: (id: number) => apiRequest<void>(`/repositories/${id}`, { method: 'DELETE' }),
    triggerIndex: (id: number, incremental = false) =>
      apiRequest<IndexingJob>(`/repositories/${id}/index`, {
        method: 'POST',
        body: { incremental },
      }),
    indexStatus: (id: number) => apiRequest<IndexingJob[]>(`/repositories/${id}/index-status`),
    commits: (id: number, q?: string, bugFixOnly = false) => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (bugFixOnly) params.set('bug_fix_only', 'true');
      const qs = params.toString();
      return apiRequest<CommitItem[]>(`/repositories/${id}/commits${qs ? `?${qs}` : ''}`);
    },
    syncCommits: (id: number) =>
      apiRequest<CommitItem[]>(`/repositories/${id}/commits/sync`, { method: 'POST' }),
    syncGitHub: (id: number) =>
      apiRequest<Repository>(`/repositories/${id}/github/sync`, { method: 'POST' }),
  },

  assistant: {
    status: (probe = false) =>
      apiRequest<{
        provider: string;
        model: string;
        key_configured: boolean;
        mode: string;
        healthy: boolean;
        detail: string;
      }>(`/assistant/status${probe ? '?probe=true' : ''}`),
    conversations: (repositoryId?: number) =>
      apiRequest<Conversation[]>(
        repositoryId ? `/assistant/conversations?repository_id=${repositoryId}` : '/assistant/conversations',
      ),
    getConversation: (conversationId: number) =>
      apiRequest<Conversation>(`/assistant/conversations/${conversationId}`),
    deleteConversation: (conversationId: number) =>
      apiRequest<void>(`/assistant/conversations/${conversationId}`, { method: 'DELETE' }),
    feedback: (data: { message_id: number; rating: number; note?: string }) =>
      apiRequest<ChatMessage>('/assistant/feedback', { method: 'POST', body: data }),
  },

  code: {
    files: (repoId: number, q?: string, language?: string) => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (language) params.set('language', language);
      const qs = params.toString();
      return apiRequest<RepoFileSummary[]>(`/repositories/${repoId}/files${qs ? `?${qs}` : ''}`);
    },
    fileContent: (repoId: number, path: string) =>
      apiRequest<RepoFileDetail>(
        `/repositories/${repoId}/files/content?path=${encodeURIComponent(path)}`,
      ),
    symbols: (repoId: number, q?: string) =>
      apiRequest<CodeSymbol[]>(
        `/repositories/${repoId}/symbols${q ? `?q=${encodeURIComponent(q)}` : ''}`,
      ),
    dependencies: (repoId: number, filePath?: string) =>
      apiRequest<DependencyEdge[]>(
        `/repositories/${repoId}/dependencies${
          filePath ? `?file_path=${encodeURIComponent(filePath)}` : ''
        }`,
      ),
    architecture: (repoId: number) =>
      apiRequest<ArchitectureOverview>(`/repositories/${repoId}/architecture`),
  },

  investigations: {
    list: (repoId?: number) =>
      apiRequest<InvestigationReport[]>(
        repoId ? `/investigations?repository_id=${repoId}` : '/investigations',
      ),
    create: (data: { repository_id: number; title: string; symptom_or_error: string }) =>
      apiRequest<InvestigationReport>('/investigations', { method: 'POST', body: data }),
  },

  pullRequests: {
    list: (repoId: number) => apiRequest<PullRequestItem[]>(`/repositories/${repoId}/pull-requests`),
    analyze: (prId: number) =>
      apiRequest<PullRequestItem>(`/pull-requests/${prId}/analyze`, { method: 'POST' }),
  },

  analytics: {
    overview: () => apiRequest<OverviewAnalytics>('/analytics/overview'),
    risk: (repoId?: number) =>
      apiRequest<RiskAnalyticsSummary>(
        repoId ? `/analytics/risk?repository_id=${repoId}` : '/analytics/risk',
      ),
    trainRisk: (repoId: number) =>
      apiRequest<RiskAnalyticsSummary>(`/repositories/${repoId}/risk/train`, { method: 'POST' }),
    security: (repoId: number) =>
      apiRequest<SecurityFinding[]>(`/repositories/${repoId}/security`),
    evaluations: (repoId?: number) =>
      apiRequest<EvaluationRun[]>(
        repoId ? `/evaluations?repository_id=${repoId}` : '/evaluations',
      ),
    runEvaluation: (repoId: number, topK = 5) =>
      apiRequest<EvaluationRun>('/evaluations/run', {
        method: 'POST',
        body: { repository_id: repoId, top_k: topK },
      }),
    settings: () => apiRequest<PlatformSettings>('/settings'),
    updateSettings: (data: {
      full_name?: string;
      llm_provider_override?: string;
      llm_model_override?: string;
      embedding_provider_override?: string;
    }) => apiRequest<User>('/settings', { method: 'PATCH', body: data }),
  },
};
