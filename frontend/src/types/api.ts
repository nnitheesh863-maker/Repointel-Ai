export interface User {
  id: number;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  github_username?: string | null;
  avatar_url?: string | null;
  llm_provider_override?: string | null;
  llm_model_override?: string | null;
  embedding_provider_override?: string | null;
  created_at: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface GitHubInstallation {
  id: number;
  provider_type: string;
  github_account_login: string;
  scopes: string;
  is_active: boolean;
  created_at: string;
}

export interface RepositoryBranch {
  id: number;
  name: string;
  head_sha: string;
  is_default: boolean;
}

export interface Repository {
  id: number;
  owner_id: number;
  full_name: string;
  name: string;
  github_owner: string;
  description?: string | null;
  html_url: string;
  default_branch: string;
  active_branch: string;
  is_private: boolean;
  primary_language?: string | null;
  stars_count: number;
  index_status: 'pending' | 'running' | 'completed' | 'failed';
  last_indexed_at?: string | null;
  last_indexed_commit?: string | null;
  last_error?: string | null;
  total_files: number;
  total_chunks: number;
  total_symbols: number;
  created_at: string;
  updated_at: string;
  branches?: RepositoryBranch[];
}

export interface IndexingJob {
  id: number;
  repository_id: number;
  branch: string;
  commit_sha?: string | null;
  status: string;
  progress_percent: number;
  files_processed: number;
  files_total: number;
  chunks_created: number;
  incremental: boolean;
  error_message?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
}

export interface CommitFileChange {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
}

export interface CommitItem {
  id: number;
  repository_id: number;
  sha: string;
  author_name: string;
  author_email?: string | null;
  message: string;
  committed_at: string;
  additions: number;
  deletions: number;
  files_changed: number;
  is_bug_fix: boolean;
  html_url?: string | null;
  changed_paths: string[];
  changed_files_detail: CommitFileChange[];
}

export interface RetrievedSource {
  id: number;
  chunk_id?: number | null;
  file_path: string;
  symbol_name?: string | null;
  start_line: number;
  end_line: number;
  retrieval_score: number;
  rerank_score: number;
  retrieval_method: string;
  snippet: string;
  cited_in_answer: boolean;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  role: 'user' | 'assistant';
  content: string;
  intent?: string | null;
  agent_workflow?: string | null;
  confidence_label?: string | null;
  latency_ms?: number | null;
  feedback_rating?: number | null;
  feedback_note?: string | null;
  created_at: string;
  retrieved_sources: RetrievedSource[];
}

export interface Conversation {
  id: number;
  repository_id: number;
  title: string;
  branch: string;
  created_at: string;
  updated_at: string;
  messages?: ChatMessage[];
}

export interface RepoFileSummary {
  id: number;
  path: string;
  language: string;
  module_name: string;
  line_count: number;
  size_bytes: number;
  complexity_score: number;
}

export interface RepoFileDetail extends RepoFileSummary {
  content: string;
  branch: string;
  commit_sha?: string | null;
}

export interface CodeSymbol {
  id: number;
  file_path: string;
  name: string;
  qualified_name: string;
  kind: string;
  signature?: string | null;
  docstring?: string | null;
  start_line: number;
  end_line: number;
  complexity: number;
}

export interface DependencyEdge {
  id: number;
  source_file_path: string;
  target_path_or_module: string;
  target_file_path?: string | null;
  edge_type: string;
  symbol_name?: string | null;
  line_number?: number | null;
}

export interface ArchitectureOverview {
  repository_id: number;
  layers: Record<string, number>;
  entry_points: string[];
  nodes: Array<{
    id: string;
    label: string;
    layer: string;
    language: string;
    in_degree: number;
    out_degree: number;
    complexity: number;
  }>;
  edges: DependencyEdge[];
  summary: string;
}

export interface InvestigationReport {
  id: number;
  repository_id: number;
  title: string;
  symptom_or_error: string;
  confirmed_findings_json: Array<{
    file_path: string;
    lines: string;
    symbol?: string | null;
    detail: string;
  }>;
  hypotheses_json: Array<{ hypothesis: string; confidence: string }>;
  affected_files_json: string[];
  recommendations_json: string[];
  evidence_json: Array<{
    file_path: string;
    start_line: number;
    end_line: number;
    symbol_name?: string | null;
    snippet: string;
  }>;
  summary_markdown: string;
  created_at: string;
}

export interface PullRequestItem {
  id: number;
  repository_id: number;
  pr_number: number;
  title: string;
  author: string;
  state: string;
  head_branch: string;
  base_branch: string;
  html_url: string;
  additions: number;
  deletions: number;
  changed_files_count: number;
  changed_files_json?: Array<{
    filename?: string;
    status?: string;
    additions?: number;
    deletions?: number;
    patch?: string;
  }> | null;
  summary_markdown?: string | null;
  risk_score?: number | null;
  risk_category?: string | null;
  missing_tests_json?: string[] | null;
  affected_modules_json?: string[] | null;
  analyzed_at?: string | null;
}

export interface SecurityFinding {
  id: number;
  repository_id: number;
  file_path: string;
  line_number: number;
  rule_id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  cwe_id?: string | null;
  evidence_snippet: string;
  remediation: string;
  finding_status: string;
}

export interface RiskPrediction {
  id: number;
  repository_id: number;
  target_type: string;
  target_path: string;
  risk_score: number;
  risk_category: string;
  model_name: string;
  model_status: string;
  confidence: number;
  feature_values_json: Record<string, number>;
  top_factors_json: Array<{
    feature: string;
    value: number;
    impact: number;
    direction: string;
  }>;
  evaluation_metrics_json?: Record<string, unknown> | null;
  explanation: string;
  created_at: string;
}

export interface RiskAnalyticsSummary {
  repository_id?: number | null;
  model_status: string;
  model_name: string;
  evaluation_metrics?: Record<string, unknown> | null;
  predictions: RiskPrediction[];
}

export interface OverviewAnalytics {
  connected_repositories: number;
  total_indexed_files: number;
  total_indexed_chunks: number;
  total_symbols: number;
  open_security_findings: number;
  high_risk_files_count: number;
  recent_repositories: Array<{
    id: number;
    full_name: string;
    active_branch: string;
    index_status: string;
    total_files: number;
    total_chunks: number;
  }>;
  recent_investigations: Array<{
    id: number;
    repository_id: number;
    title: string;
    created_at: string;
  }>;
  recent_indexing_jobs: Array<{
    id: number;
    repository_id: number;
    branch: string;
    status: string;
    progress_percent: number;
    chunks_created: number;
    created_at: string;
  }>;
  pull_request_risk_summary: Array<{
    id: number;
    pr_number: number;
    title: string;
    state: string;
    risk_score?: number | null;
    risk_category?: string | null;
  }>;
  system_health: {
    api_status: string;
    llm_provider: string;
    embedding_provider: string;
    database_dialect: string;
  };
}

export interface EvaluationRun {
  id: number;
  repository_id: number;
  dataset_name: string;
  total_cases: number;
  recall_at_k: number;
  mrr: number;
  citation_accuracy: number;
  answer_faithfulness: number;
  answer_correctness: number;
  avg_latency_ms: number;
  details_json: Array<{
    question: string;
    expected_file: string;
    rank?: number | null;
    hit: boolean;
    citation_accuracy: number;
    latency_ms: number;
  }>;
  created_at: string;
}

export interface PlatformSettings {
  llm_provider: string;
  llm_model: string;
  embedding_provider: string;
  embedding_model: string;
  github_oauth_configured: boolean;
  github_connected_account?: string | null;
  rate_limit_per_minute: number;
}
