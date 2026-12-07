import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bot,
  Bug,
  FileCode2,
  FolderGit2,
  GitPullRequest,
  Layers,
  ShieldAlert,
} from 'lucide-react';

import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';

export function OverviewPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: repointelApi.analytics.overview,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="border-danger/40 text-sm text-danger">
        Failed to load overview metrics: {(error as Error)?.message ?? 'Unknown error'}
      </Card>
    );
  }

  const metrics = [
    {
      label: 'Connected repositories',
      value: data.connected_repositories,
      icon: FolderGit2,
      tone: 'accent' as const,
    },
    {
      label: 'Indexed files',
      value: data.total_indexed_files,
      icon: FileCode2,
      tone: 'signal' as const,
    },
    {
      label: 'Semantic code chunks',
      value: data.total_indexed_chunks,
      icon: Layers,
      tone: 'neutral' as const,
    },
    {
      label: 'Security findings',
      value: data.open_security_findings,
      icon: ShieldAlert,
      tone: data.open_security_findings > 0 ? ('danger' as const) : ('signal' as const),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">Workspace overview</h1>
          <p className="text-xs text-secondary">
            Live metrics computed from connected repositories, indexed AST chunks, and security scans.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/app/repositories">
            <Button size="sm" variant="secondary">
              Manage repositories
            </Button>
          </Link>
          <Link to="/app/assistant">
            <Button size="sm">
              <Bot className="h-4 w-4" />
              Open AI Assistant
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m, idx) => {
          const Icon = m.icon;
          return (
            <motion.div
              key={m.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
            >
              <Card className="flex items-start justify-between transition-colors hover:border-strong">
                <div>
                  <div className="text-xs font-medium text-secondary">{m.label}</div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-primary">{m.value}</div>
                </div>
                <Badge tone={m.tone}>
                  <Icon className="h-3.5 w-3.5" />
                </Badge>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {data.connected_repositories === 0 ? (
        <EmptyState
          icon={<FolderGit2 className="h-6 w-6" />}
          title="No repositories connected yet"
          description="Connect a GitHub repository or local codebase to parse AST symbols, build hybrid vector+BM25 search, and unlock AI investigations."
          action={
            <Link to="/app/repositories">
              <Button>Connect your first repository</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Connected Repositories & Indexing Status */}
          <Card className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-primary">Repository indexing status</h2>
              <Link to="/app/repositories" className="text-xs text-accent hover:underline">
                View all
              </Link>
            </div>
            <div className="divide-y divide-subtle">
              {data.recent_repositories.map((repo) => (
                <div key={repo.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-mono font-medium text-primary">{repo.full_name}</div>
                    <div className="text-secondary">
                      Branch: {repo.active_branch} · {repo.total_files} files · {repo.total_chunks} chunks
                    </div>
                  </div>
                  <Badge tone={repo.index_status === 'completed' ? 'signal' : repo.index_status === 'failed' ? 'danger' : 'warn'}>
                    {repo.index_status}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          {/* System Health & Activity */}
          <Card className="space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-primary">System health & runtime</h2>
              <Badge tone="signal">
                <Activity className="h-3 w-3" />
                {data.system_health.api_status}
              </Badge>
            </div>
            <div className="space-y-2 rounded-md border border-subtle bg-canvas p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-secondary">LLM Provider</span>
                <span className="font-mono text-primary">{data.system_health.llm_provider}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Embeddings</span>
                <span className="font-mono text-primary">{data.system_health.embedding_provider}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Database Engine</span>
                <span className="font-mono text-primary">{data.system_health.database_dialect}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Extracted Symbols</span>
                <span className="font-mono text-primary">{data.total_symbols}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">High/Critical Risk Files</span>
                <span className="font-mono text-primary">{data.high_risk_files_count}</span>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold text-primary">Recent AI investigations</h3>
              {data.recent_investigations.length === 0 ? (
                <p className="text-xs text-muted">No bug investigations recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.recent_investigations.map((inv) => (
                    <Link
                      key={inv.id}
                      to="/app/bug-investigation"
                      className="flex items-center justify-between rounded border border-subtle bg-canvas px-3 py-2 text-xs hover:border-strong"
                    >
                      <span className="flex items-center gap-2 truncate text-primary">
                        <Bug className="h-3.5 w-3.5 text-warn" />
                        {inv.title}
                      </span>
                      <span className="font-mono text-[11px] text-muted">#{inv.id}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Recent Indexing Jobs */}
          <Card className="space-y-3 lg:col-span-6">
            <h2 className="text-sm font-semibold text-primary">Recent indexing jobs</h2>
            {data.recent_indexing_jobs.length === 0 ? (
              <p className="text-xs text-muted">Trigger indexing on a repository to view ingestion jobs.</p>
            ) : (
              <div className="space-y-2">
                {data.recent_indexing_jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between rounded border border-subtle bg-canvas px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono text-primary">Job #{job.id}</span>
                      <span className="ml-2 text-secondary">
                        branch {job.branch} · {job.chunks_created} chunks
                      </span>
                    </div>
                    <Badge tone={job.status === 'completed' ? 'signal' : job.status === 'failed' ? 'danger' : 'warn'}>
                      {job.status} ({job.progress_percent}%)
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Pull Request Risk Overview */}
          <Card className="space-y-3 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-primary">Pull request risk overview</h2>
              <Link to="/app/pull-requests" className="text-xs text-accent hover:underline">
                Analyze PRs
              </Link>
            </div>
            {data.pull_request_risk_summary.length === 0 ? (
              <p className="text-xs text-muted">
                No pull requests synced yet. Sync a GitHub repository to analyze open or recent PRs.
              </p>
            ) : (
              <div className="space-y-2">
                {data.pull_request_risk_summary.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between rounded border border-subtle bg-canvas px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 truncate text-primary">
                      <GitPullRequest className="h-3.5 w-3.5 text-accent" />
                      #{pr.pr_number} {pr.title}
                    </span>
                    <Badge
                      tone={
                        pr.risk_category === 'critical' || pr.risk_category === 'high'
                          ? 'danger'
                          : pr.risk_category === 'medium'
                            ? 'warn'
                            : 'neutral'
                      }
                    >
                      {pr.risk_score != null ? `${pr.risk_score.toFixed(2)} ${pr.risk_category}` : pr.state}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
