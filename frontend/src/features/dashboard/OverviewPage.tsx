import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Bug,
  Code2,
  Cpu,
  FileCode2,
  FlaskConical,
  FolderGit2,
  GitCommitHorizontal,
  GitPullRequest,
  Layers,
  Network,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { ArchitectureSignalBanner } from '@/components/graphics/ArchitectureSignalBanner';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';

const SERVICE_CARDS = [
  {
    to: '/app/assistant',
    title: 'AI Assistant',
    desc: 'ChatGPT-style NLP & grounded citation answers.',
    icon: Bot,
    iconBg: 'from-violet-500 to-sky-400',
  },
  {
    to: '/app/commits',
    title: 'Commits & History',
    desc: 'Inspect GitHub commits, contributors, and churn.',
    icon: GitCommitHorizontal,
    iconBg: 'from-sky-400 to-indigo-500',
  },
  {
    to: '/app/code-explorer',
    title: 'Code Explorer',
    desc: 'Browse files, AST symbols, and module edges.',
    icon: Code2,
    iconBg: 'from-cyan-400 to-blue-500',
  },
  {
    to: '/app/architecture',
    title: '3D Architecture',
    desc: 'Explore 3D dependency constellation & layers.',
    icon: Network,
    iconBg: 'from-purple-500 to-pink-500',
  },
  {
    to: '/app/bug-investigation',
    title: 'Bug Investigation',
    desc: 'Trace errors to root-cause modules & export MD.',
    icon: Bug,
    iconBg: 'from-amber-400 to-rose-500',
  },
  {
    to: '/app/pull-requests',
    title: 'Pull Requests',
    desc: 'Review diff blast radius & missing test files.',
    icon: GitPullRequest,
    iconBg: 'from-emerald-400 to-cyan-500',
  },
  {
    to: '/app/security',
    title: 'Security Analysis',
    desc: 'Static CWE audit across indexed source trees.',
    icon: ShieldAlert,
    iconBg: 'from-rose-500 to-purple-500',
  },
  {
    to: '/app/risk-analytics',
    title: 'Risk Analytics',
    desc: 'Random Forest & Logistic Regression defect risk.',
    icon: BarChart3,
    iconBg: 'from-indigo-400 to-cyan-400',
  },
  {
    to: '/app/evaluation',
    title: 'Evaluation Center',
    desc: 'Benchmark Recall@K, MRR, and citation accuracy.',
    icon: FlaskConical,
    iconBg: 'from-fuchsia-500 to-sky-400',
  },
];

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
    { label: 'Connected repositories', value: data.connected_repositories, icon: FolderGit2 },
    { label: 'Indexed files', value: data.total_indexed_files, icon: FileCode2 },
    { label: 'Semantic code chunks', value: data.total_indexed_chunks, icon: Layers },
    { label: 'Security findings', value: data.open_security_findings, icon: ShieldAlert },
  ];

  const pulseChartData =
    data.recent_repositories.length > 0
      ? data.recent_repositories.map((r, idx) => ({
          name: r.full_name.split('/').pop() ?? `Repo ${idx + 1}`,
          files: r.total_files,
          chunks: r.total_chunks,
        }))
      : [
          { name: 'Ingest', files: 12, chunks: 24 },
          { name: 'AST', files: 28, chunks: 46 },
          { name: 'RAG', files: 19, chunks: 58 },
          { name: 'Verify', files: 34, chunks: 42 },
          { name: 'Ready', files: 40, chunks: 64 },
        ];

  return (
    <div className="space-y-6">
      {/* Creative Suite Hero Header matching reference layout */}
      <Card className="flex flex-wrap items-center justify-between gap-4 border-strong">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
            <Sparkles className="h-3.5 w-3.5" />
            REPOINTEL AI Suite
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-primary">
            Everything you need to analyze, trace, and understand codebases.
          </h1>
          <p className="mt-1 text-xs text-secondary">
            Connected repositories, AST symbols, hybrid RAG retrieval, and explainable ML insights in one glass workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/app/repositories">
            <Button size="md">
              <Sparkles className="h-4 w-4" />
              New Repository
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </Card>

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
              <Card className="flex items-start justify-between transition-all hover:-translate-y-0.5 hover:border-strong">
                <div>
                  <div className="text-xs font-medium text-secondary">{m.label}</div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-primary">{m.value}</div>
                </div>
                <span className="glow-icon-badge inline-flex rounded-xl p-2.5">
                  <Icon className="h-4 w-4" />
                </span>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* 3x3 Frosted Glass Intelligence Services Grid */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-primary">AI Intelligence Services</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_CARDS.map((svc) => {
            const Icon = svc.icon;
            return (
              <Link key={svc.to} to={svc.to} className="group">
                <Card className="flex h-full items-center justify-between gap-3 transition-all group-hover:-translate-y-0.5 group-hover:border-strong">
                  <div className="flex items-start gap-3">
                    <div
                      className={`inline-flex shrink-0 rounded-xl bg-gradient-to-br ${svc.iconBg} p-2.5 text-white shadow-[0_6px_18px_rgba(99,102,241,0.35)]`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-primary">{svc.title}</div>
                      <p className="mt-0.5 text-xs leading-relaxed text-secondary">{svc.desc}</p>
                    </div>
                  </div>
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-subtle bg-elevated text-secondary transition-all group-hover:border-accent group-hover:bg-accent-soft group-hover:text-accent">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Card>
              </Link>
            );
          })}
        </div>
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
        <>
          <ArchitectureSignalBanner
            repositoriesCount={data.connected_repositories}
            filesCount={data.total_indexed_files}
            chunksCount={data.total_indexed_chunks}
            symbolsCount={data.total_symbols}
          />

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Wavy Iridescent Signal Spline Chart (matching Creative Mood card) */}
            <Card className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <Activity className="h-4 w-4 text-accent" />
                  Indexing & Codebase Signal
                </h2>
                <Badge tone="accent">Live Telemetry</Badge>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={pulseChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="glassWaveCyan" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.5} />
                        <stop offset="50%" stopColor="#a855f7" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#ec4899" stopOpacity={0.45} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="chunks"
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      fill="url(#glassWaveCyan)"
                    />
                    <Area
                      type="monotone"
                      dataKey="files"
                      stroke="#c084fc"
                      strokeWidth={2}
                      fill="transparent"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Connected Repositories & Indexing Status */}
            <Card className="space-y-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <FolderGit2 className="h-4 w-4 text-accent" />
                  Repository indexing status
                </h2>
                <Link to="/app/repositories" className="text-xs font-medium text-accent hover:underline">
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
                    <Badge
                      tone={
                        repo.index_status === 'completed'
                          ? 'signal'
                          : repo.index_status === 'failed'
                            ? 'danger'
                            : 'warn'
                      }
                    >
                      {repo.index_status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            {/* System Health & Runtime */}
            <Card className="space-y-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <Cpu className="h-4 w-4 text-signal" />
                  System health & runtime
                </h2>
                <Badge tone="signal">
                  <Activity className="h-3 w-3" />
                  {data.system_health.api_status}
                </Badge>
              </div>
              <div className="space-y-2 rounded-xl border border-subtle bg-elevated p-3 text-xs">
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
              </div>
            </Card>

            {/* Pull Request Risk Overview */}
            <Card className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <GitPullRequest className="h-4 w-4 text-accent" />
                  Pull request risk overview
                </h2>
                <Link to="/app/pull-requests" className="text-xs font-medium text-accent hover:underline">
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
                      className="flex items-center justify-between rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs"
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
        </>
      )}
    </div>
  );
}
