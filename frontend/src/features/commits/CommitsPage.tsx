import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitCommitHorizontal,
  RefreshCw,
  Search,
} from 'lucide-react';

import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function CommitsPage() {
  const { activeRepoId } = useAppStore();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [bugFixOnly, setBugFixOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data: commits = [], isLoading } = useQuery({
    queryKey: ['repo-commits', activeRepoId, search, bugFixOnly],
    queryFn: () => repointelApi.repositories.commits(activeRepoId!, search || undefined, bugFixOnly),
    enabled: Boolean(activeRepoId),
  });

  const syncMutation = useMutation({
    mutationFn: () => repointelApi.repositories.syncCommits(activeRepoId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repo-commits', activeRepoId] });
    },
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<GitCommitHorizontal className="h-6 w-6" />}
        title="Select a repository"
        description="Choose a connected repository in the top bar to inspect its complete GitHub commit history and file changes."
      />
    );
  }

  const totalAdditions = commits.reduce((sum, c) => sum + c.additions, 0);
  const totalDeletions = commits.reduce((sum, c) => sum + c.deletions, 0);
  const bugFixCount = commits.filter((c) => c.is_bug_fix).length;
  const contributors = new Set(commits.map((c) => c.author_name)).size;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">GitHub commits & change history</h1>
          <p className="text-xs text-secondary">
            Full commit timeline, author attribution, line churn, bug-fix classification, and per-commit changed files.
          </p>
        </div>
        <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} size="sm">
          <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
          {syncMutation.isPending ? 'Syncing commits...' : 'Sync commits from GitHub'}
        </Button>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-xs text-secondary">Synced commits</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-primary">{commits.length}</div>
        </Card>
        <Card>
          <div className="text-xs text-secondary">Contributors</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-primary">{contributors}</div>
        </Card>
        <Card>
          <div className="text-xs text-secondary">Bug-fix commits</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-warn">{bugFixCount}</div>
        </Card>
        <Card>
          <div className="text-xs text-secondary">Line churn</div>
          <div className="mt-1.5 font-mono text-xl font-semibold">
            <span className="text-signal">+{totalAdditions}</span>{' '}
            <span className="text-danger">-{totalDeletions}</span>
          </div>
        </Card>
      </div>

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

                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="text-signal">+{commit.additions}</span>
                    <span className="text-danger">-{commit.deletions}</span>
                    <Badge tone="neutral">{commit.sha.slice(0, 7)}</Badge>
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
                  <div className="border-t border-subtle bg-canvas p-4 space-y-3">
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
