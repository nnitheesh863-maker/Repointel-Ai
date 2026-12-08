import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  Bot,
  Bug,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FolderGit2,
  GitCommitHorizontal,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';
import { ApiError } from '@/services/api-client';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';
import type { Repository } from '@/types/api';
import { normalizeGitHubRepoSlug } from '@/utils/github';

export function CommitsPage() {
  const { activeRepoId, setActiveRepoId } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [bugFixOnly, setBugFixOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [repoInput, setRepoInput] = useState('');
  const [connectError, setConnectError] = useState<string | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ['repositories'],
    queryFn: repointelApi.repositories.list,
  });

  const activeRepo = repos.find((r) => r.id === activeRepoId) ?? null;

  const { data: commits = [], isLoading } = useQuery({
    queryKey: ['repo-commits', activeRepoId, search, bugFixOnly],
    queryFn: () => repointelApi.repositories.commits(activeRepoId!, search || undefined, bugFixOnly),
    enabled: Boolean(activeRepo),
  });

  const syncMutation = useMutation({
    mutationFn: () => repointelApi.repositories.syncCommits(activeRepoId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repo-commits', activeRepoId] });
    },
  });

  const quickConnectMutation = useMutation({
    mutationFn: () =>
      repointelApi.repositories.connect({
        full_name: repoInput.trim(),
      }),
    onSuccess: (created) => {
      setRepoInput('');
      setConnectError(null);
      queryClient.setQueryData<Repository[]>(['repositories'], (prev = []) => [
        created,
        ...prev.filter((r) => r.id !== created.id),
      ]);
      setActiveRepoId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['repo-commits'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'overview'] });
    },
    onError: (err: Error) => {
      if (err instanceof ApiError && err.status === 409) {
        const slug = normalizeGitHubRepoSlug(repoInput);
        const existing = repos.find((r) => r.full_name.toLowerCase() === slug);
        if (existing) {
          setRepoInput('');
          setConnectError(null);
          setActiveRepoId(existing.id);
          void repointelApi.repositories.syncCommits(existing.id).then(() => {
            void queryClient.invalidateQueries({ queryKey: ['repo-commits', existing.id] });
          });
          return;
        }
      }
      setConnectError(err instanceof ApiError ? err.detail : err.message);
    },
  });

  const contributorStats = useMemo(() => {
    const byAuthor = new Map<
      string,
      { author: string; commits: number; additions: number; deletions: number }
    >();
    for (const c of commits) {
      const key = c.author_name || 'Unknown';
      const cur = byAuthor.get(key) ?? { author: key, commits: 0, additions: 0, deletions: 0 };
      cur.commits += 1;
      cur.additions += c.additions;
      cur.deletions += c.deletions;
      byAuthor.set(key, cur);
    }
    return [...byAuthor.values()].sort((a, b) => b.commits - a.commits).slice(0, 8);
  }, [commits]);

  const activityTimeline = useMemo(() => {
    const byDay = new Map<string, { day: string; commits: number; bugFixes: number }>();
    for (const c of commits) {
      const day = new Date(c.committed_at).toISOString().slice(0, 10);
      const cur = byDay.get(day) ?? { day, commits: 0, bugFixes: 0 };
      cur.commits += 1;
      if (c.is_bug_fix) cur.bugFixes += 1;
      byDay.set(day, cur);
    }
    return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-14);
  }, [commits]);

  const hottestFiles = useMemo(() => {
    const byFile = new Map<
      string,
      { filename: string; touches: number; additions: number; deletions: number }
    >();
    for (const c of commits) {
      if (c.changed_files_detail.length > 0) {
        for (const f of c.changed_files_detail) {
          const cur = byFile.get(f.filename) ?? {
            filename: f.filename,
            touches: 0,
            additions: 0,
            deletions: 0,
          };
          cur.touches += 1;
          cur.additions += f.additions;
          cur.deletions += f.deletions;
          byFile.set(f.filename, cur);
        }
      } else {
        for (const path of c.changed_paths) {
          const cur = byFile.get(path) ?? { filename: path, touches: 0, additions: 0, deletions: 0 };
          cur.touches += 1;
          byFile.set(path, cur);
        }
      }
    }
    return [...byFile.values()].sort((a, b) => b.touches - a.touches).slice(0, 8);
  }, [commits]);

  const totalAdditions = commits.reduce((sum, c) => sum + c.additions, 0);
  const totalDeletions = commits.reduce((sum, c) => sum + c.deletions, 0);
  const bugFixCount = commits.filter((c) => c.is_bug_fix).length;
  const contributors = new Set(commits.map((c) => c.author_name)).size;

  const repoSwitchBar = (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <FolderGit2 className="h-3.5 w-3.5 text-accent" />
            Repositories:
          </span>
          {repos.map((repo) => {
            const active = repo.id === activeRepoId;
            return (
              <button
                key={repo.id}
                type="button"
                onClick={() => {
                  setExpandedId(null);
                  setActiveRepoId(repo.id);
                }}
                className={`rounded-full border px-3 py-1 font-mono text-xs transition-all backdrop-blur-md ${
                  active
                    ? 'border-accent/60 bg-accent-soft text-accent font-semibold shadow-[0_4px_14px_rgba(56,189,248,0.2)]'
                    : 'glass-subcard text-secondary hover:text-primary'
                }`}
              >
                {repo.full_name}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!repoInput.trim()) {
              setConnectError('Enter a GitHub repository URL or owner/repo.');
              return;
            }
            quickConnectMutation.mutate();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <Input
            value={repoInput}
            onChange={(e) => setRepoInput(e.target.value)}
            placeholder="Paste another repo link (e.g. https://github.com/owner/repo)"
            className="w-72 text-xs"
          />
          <Button type="submit" size="sm" disabled={quickConnectMutation.isPending}>
            <Plus className="h-3.5 w-3.5" />
            {quickConnectMutation.isPending ? 'Connecting...' : 'Connect & view commits'}
          </Button>
        </form>
      </div>
      {connectError && (
        <div className="flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{connectError}</span>
        </div>
      )}
    </Card>
  );

  if (!activeRepoId) {
    return (
      <div className="space-y-6">
        {repoSwitchBar}
        <EmptyState
          icon={<GitCommitHorizontal className="h-6 w-6" />}
          title="Select or connect a repository"
          description="Pick any connected repository pill above or paste another GitHub repository link to inspect its commits immediately."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-xl font-semibold text-primary">
            <span className="glow-icon-solid inline-flex rounded-lg p-2">
              <GitCommitHorizontal className="h-4 w-4" />
            </span>
            GitHub commits & change history{activeRepo ? ` · ${activeRepo.full_name}` : ''}
          </h1>
          <p className="text-xs text-secondary">
            Switch repositories or connect another GitHub link anytime to inspect its commit timeline, contributors, churn, and changed files.
          </p>
        </div>
        <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} size="sm">
          <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
          {syncMutation.isPending ? 'Syncing commits...' : 'Sync commits from GitHub'}
        </Button>
      </div>

      {repoSwitchBar}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex items-start justify-between">
          <div>
            <div className="text-xs font-medium text-secondary">Synced commits</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-primary">{commits.length}</div>
          </div>
          <Badge tone="accent">
            <GitCommitHorizontal className="h-3.5 w-3.5" />
          </Badge>
        </Card>
        <Card className="flex items-start justify-between">
          <div>
            <div className="text-xs font-medium text-secondary">Contributors</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-primary">{contributors}</div>
          </div>
          <Badge tone="neutral">
            <Users className="h-3.5 w-3.5" />
          </Badge>
        </Card>
        <Card className="flex items-start justify-between">
          <div>
            <div className="text-xs font-medium text-secondary">Bug-fix commits</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-warn">{bugFixCount}</div>
          </div>
          <Badge tone="warn">
            <Bug className="h-3.5 w-3.5" />
          </Badge>
        </Card>
        <Card className="flex items-start justify-between">
          <div>
            <div className="text-xs font-medium text-secondary">Line churn</div>
            <div className="mt-1.5 font-mono text-xl font-semibold">
              <span className="text-signal">+{totalAdditions}</span>{' '}
              <span className="text-danger">-{totalDeletions}</span>
            </div>
          </div>
          <Badge tone="signal">
            <Activity className="h-3.5 w-3.5" />
          </Badge>
        </Card>
      </div>

      {/* Contributor Breakdown & Activity Insights */}
      {commits.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="space-y-3 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Users className="h-4 w-4 text-accent" />
              Commits by contributor
            </h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={contributorStats} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="author"
                    width={110}
                    tick={{ fill: 'var(--text-primary)', fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      borderRadius: '8px',
                    }}
                  />
                  <Bar dataKey="commits" fill="var(--accent-primary)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="space-y-3 lg:col-span-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
              <GitCommitHorizontal className="h-4 w-4 text-signal" />
              Commit timeline
            </h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityTimeline} margin={{ left: -12, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="day" tick={{ fill: 'var(--text-secondary)', fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      borderRadius: '8px',
                    }}
                  />
                  <Bar dataKey="commits" name="Commits" fill="var(--accent-signal)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="bugFixes" name="Bug fixes" fill="var(--accent-warn)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="space-y-3 lg:col-span-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
              <FileCode2 className="h-4 w-4 text-warn" />
              Most changed files
            </h2>
            {hottestFiles.length === 0 ? (
              <p className="text-xs text-muted">Sync commits to view file-level change counts.</p>
            ) : (
              <div className="space-y-1.5">
                {hottestFiles.map((file) => (
                  <div
                    key={file.filename}
                    className="glass-subcard flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 font-mono text-[11px]"
                  >
                    <span className="truncate text-primary" title={file.filename}>
                      {file.filename}
                    </span>
                    <Badge tone="neutral">{file.touches}x</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search commit message, author, or SHA..."
            className="pl-9 text-xs"
          />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-secondary">
          <input
            type="checkbox"
            checked={bugFixOnly}
            onChange={(e) => setBugFixOnly(e.target.checked)}
            className="rounded border-subtle bg-canvas text-accent"
          />
          Bug-fix commits only
        </label>
      </Card>

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : commits.length === 0 ? (
        <EmptyState
          icon={<GitCommitHorizontal className="h-6 w-6" />}
          title="No commits synced yet"
          description="Click 'Sync commits from GitHub' above to fetch commit history, diffs, and modified files."
          action={
            <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
              Sync commits from GitHub
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {commits.map((commit) => {
            const isExpanded = expandedId === commit.id;
            const firstLine = commit.message.split(/\r?\n/)[0];
            const restLines = commit.message.split(/\r?\n/).slice(1).join('\n').trim();
            const fileEntries =
              commit.changed_files_detail.length > 0
                ? commit.changed_files_detail
                : commit.changed_paths.map((p) => ({
                    filename: p,
                    status: 'modified',
                    additions: 0,
                    deletions: 0,
                  }));

            const askPrompt = `Explain commit ${commit.sha.slice(0, 7)} ("${firstLine}") by ${commit.author_name} and analyze its impact on the modified files.`;

            return (
              <Card key={commit.id} className="p-0 overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : commit.id)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    {isExpanded ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-primary">{firstLine}</span>
                        {commit.is_bug_fix && <Badge tone="warn">bug-fix</Badge>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-secondary">
                        <span>{commit.author_name}</span>
                        <span>·</span>
                        <span>{new Date(commit.committed_at).toLocaleString()}</span>
                        <span>·</span>
                        <span>{commit.files_changed} file(s)</span>
                      </div>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <span className="text-signal">+{commit.additions}</span>
                    <span className="text-danger">-{commit.deletions}</span>
                    <Badge tone="neutral">{commit.sha.slice(0, 7)}</Badge>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/app/assistant?prompt=${encodeURIComponent(askPrompt)}`)}
                    >
                      <Bot className="h-3.5 w-3.5" />
                      Ask AI
                    </Button>
                    {commit.html_url && (
                      <a
                        href={commit.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded p-1 text-secondary hover:bg-elevated hover:text-primary"
                        title="Open commit on GitHub"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-subtle bg-elevated/35 p-4 space-y-3 backdrop-blur-md">
                    {restLines && (
                      <pre className="whitespace-pre-wrap rounded border border-subtle bg-surface p-2.5 font-mono text-xs text-secondary">
                        {restLines}
                      </pre>
                    )}

                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-primary">
                        Changed files ({fileEntries.length})
                      </div>
                      {fileEntries.length === 0 ? (
                        <p className="text-xs text-muted">
                          Summary commit only — click "Sync commits from GitHub" or run Full Index for detailed file diffs.
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {fileEntries.map((file, idx) => (
                            <div
                              key={`${file.filename}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded border border-subtle bg-surface px-3 py-1.5 font-mono text-xs"
                            >
                              <span className="truncate text-primary">{file.filename}</span>
                              <div className="flex items-center gap-2">
                                <Badge
                                  tone={
                                    file.status === 'added'
                                      ? 'signal'
                                      : file.status === 'removed'
                                        ? 'danger'
                                        : 'neutral'
                                  }
                                >
                                  {file.status}
                                </Badge>
                                {(file.additions > 0 || file.deletions > 0) && (
                                  <span className="text-[11px]">
                                    <span className="text-signal">+{file.additions}</span>{' '}
                                    <span className="text-danger">-{file.deletions}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
