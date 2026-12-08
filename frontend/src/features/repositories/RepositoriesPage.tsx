import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Braces,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  Github,
  Layers,
  Play,
  PlusCircle,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';

import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';
import { ApiError } from '@/services/api-client';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';
import type { Repository } from '@/types/api';
import { normalizeGitHubRepoSlug } from '@/utils/github';

export function RepositoriesPage() {
  const queryClient = useQueryClient();
  const { activeRepoId, setActiveRepoId } = useAppStore();
  const [fullName, setFullName] = useState('');
  const [branch, setBranch] = useState('');
  const [localPath, setLocalPath] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const { data: repos = [], isLoading } = useQuery({
    queryKey: ['repositories'],
    queryFn: repointelApi.repositories.list,
  });

  const activeRepo = repos.find((r) => r.id === activeRepoId) ?? null;

  const { data: indexHistory = [] } = useQuery({
    queryKey: ['index-status', activeRepoId],
    queryFn: () => repointelApi.repositories.indexStatus(activeRepoId!),
    enabled: Boolean(activeRepo),
  });

  const { data: recentCommits = [] } = useQuery({
    queryKey: ['repo-commits', activeRepoId, '', false],
    queryFn: () => repointelApi.repositories.commits(activeRepoId!),
    enabled: Boolean(activeRepo),
  });

  const connectMutation = useMutation({
    mutationFn: () =>
      repointelApi.repositories.connect({
        full_name: fullName.trim(),
        branch: branch.trim() || undefined,
        local_path: localPath.trim() || undefined,
      }),
    onSuccess: (created) => {
      setFullName('');
      setBranch('');
      setLocalPath('');
      setFormError(null);
      setStatusNotice(`Connected ${created.full_name} and synced GitHub commits.`);
      queryClient.setQueryData<Repository[]>(['repositories'], (prev = []) => [
        created,
        ...prev.filter((r) => r.id !== created.id),
      ]);
      setActiveRepoId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['repo-commits'] });
      void queryClient.invalidateQueries({ queryKey: ['index-status'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'overview'] });
    },
    onError: (err: Error) => {
      if (err instanceof ApiError && err.status === 409) {
        const slug = normalizeGitHubRepoSlug(fullName);
        const existing = repos.find((r) => r.full_name.toLowerCase() === slug);
        if (existing) {
          setFullName('');
          setBranch('');
          setFormError(null);
          setActiveRepoId(existing.id);
          setStatusNotice(`${existing.full_name} is already connected — switched to it and synced GitHub.`);
          void repointelApi.repositories.syncGitHub(existing.id).then(() => {
            void queryClient.invalidateQueries({ queryKey: ['repositories'] });
            void queryClient.invalidateQueries({ queryKey: ['repo-commits', existing.id] });
          });
          return;
        }
      }
      setStatusNotice(null);
      setFormError(err instanceof ApiError ? err.detail : err.message);
    },
  });

  const syncGitHubMutation = useMutation({
    mutationFn: (id: number) => repointelApi.repositories.syncGitHub(id),
    onSuccess: (updated) => {
      setStatusNotice(`Synced ${updated.full_name} branches, commits, and pull requests from GitHub.`);
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['repository', updated.id] });
      void queryClient.invalidateQueries({ queryKey: ['repo-commits', updated.id] });
      void queryClient.invalidateQueries({ queryKey: ['pull-requests', updated.id] });
    },
  });

  const indexMutation = useMutation({
    mutationFn: ({ id, incremental }: { id: number; incremental: boolean }) =>
      repointelApi.repositories.triggerIndex(id, incremental),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['index-status', activeRepoId] });
      void queryClient.invalidateQueries({ queryKey: ['repo-commits'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'overview'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => repointelApi.repositories.remove(id),
    onSuccess: (_data, deletedId) => {
      setConfirmDeleteId(null);
      if (activeRepoId === deletedId) setActiveRepoId(null);
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'overview'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 text-xl font-semibold text-primary">
          <span className="glow-icon-solid inline-flex rounded-lg p-2">
            <FolderGit2 className="h-4 w-4" />
          </span>
          Repositories & indexing
        </h1>
        <p className="text-xs text-secondary">
          Connect GitHub repositories or local workspaces, trigger Tree-sitter parsing, and track incremental sync jobs.
        </p>
      </div>

      {/* Connect Form */}
      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
          <PlusCircle className="h-4 w-4 text-accent" />
          Connect a repository
        </h2>
        {statusNotice && (
          <div className="flex items-center gap-2 rounded-md border border-signal/40 bg-signal/10 px-3 py-2 text-xs text-signal">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}
        {formError && (
          <div className="flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!fullName.trim()) {
              setFormError('Enter repository name in owner/repo format.');
              return;
            }
            connectMutation.mutate();
          }}
          className="grid gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs text-secondary">
              GitHub owner/repo or URL
            </label>
            <Input
              placeholder="fastapi/fastapi or https://github.com/fastapi/fastapi"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs text-secondary">Branch (optional)</label>
            <Input
              placeholder="main"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            />
          </div>
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs text-secondary">Local directory path (optional)</label>
            <Input
              placeholder="C:\path\to\local\repo"
              value={localPath}
              onChange={(e) => setLocalPath(e.target.value)}
            />
          </div>
          <div className="flex items-end md:col-span-2">
            <Button type="submit" className="w-full" disabled={connectMutation.isPending}>
              {connectMutation.isPending ? 'Connecting...' : 'Connect repo'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Repository List */}
      {isLoading ? (
        <Skeleton className="h-48" />
      ) : repos.length === 0 ? (
        <EmptyState
          icon={<FolderGit2 className="h-6 w-6" />}
          title="No connected repositories"
          description="Enter a public GitHub repo like tiangolo/fastapi or connect a local directory above."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {repos.map((repo) => {
            const isSelected = repo.id === activeRepoId;
            return (
              <Card
                key={repo.id}
                className={`space-y-4 transition-colors ${isSelected ? 'border-accent' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveRepoId(repo.id)}
                        className="truncate font-mono text-sm font-semibold text-primary hover:text-accent"
                      >
                        {repo.full_name}
                      </button>
                      {repo.html_url && (
                        <a
                          href={repo.html_url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded p-0.5 text-secondary hover:bg-elevated hover:text-accent"
                          title="Open repository on GitHub"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-secondary">
                      {repo.description ?? 'Connected repository'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-secondary">
                      <span className="glass-subcard inline-flex items-center gap-1 rounded-full px-2 py-0.5">
                        <GitBranch className="h-3 w-3 text-accent" />
                        {repo.active_branch}
                      </span>
                      {repo.primary_language && (
                        <span className="glass-subcard rounded-full px-2 py-0.5">
                          {repo.primary_language}
                        </span>
                      )}
                      {repo.stars_count > 0 && (
                        <span className="glass-subcard inline-flex items-center gap-1 rounded-full px-2 py-0.5">
                          <Star className="h-3 w-3 text-warn" />
                          {repo.stars_count}
                        </span>
                      )}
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

                <div className="glass-subcard grid grid-cols-3 gap-2 rounded-xl p-2.5 text-center font-mono text-xs">
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-muted">
                      <FileCode2 className="h-3 w-3 text-accent" /> Files
                    </div>
                    <div className="font-semibold text-primary">{repo.total_files}</div>
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-muted">
                      <Layers className="h-3 w-3 text-signal" /> Chunks
                    </div>
                    <div className="font-semibold text-primary">{repo.total_chunks}</div>
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-muted">
                      <Braces className="h-3 w-3 text-warn" /> Symbols
                    </div>
                    <div className="font-semibold text-primary">{repo.total_symbols}</div>
                  </div>
                </div>

                {repo.last_error && (
                  <div className="rounded border border-danger/40 bg-danger/10 p-2 text-xs text-danger">
                    {repo.last_error}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      disabled={indexMutation.isPending}
                      onClick={() => indexMutation.mutate({ id: repo.id, incremental: false })}
                    >
                      <Play className="h-3.5 w-3.5" />
                      {indexMutation.isPending ? 'Indexing...' : 'Full index'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={indexMutation.isPending}
                      onClick={() => indexMutation.mutate({ id: repo.id, incremental: true })}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-index changed
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={syncGitHubMutation.isPending}
                      onClick={() => syncGitHubMutation.mutate(repo.id)}
                    >
                      <Github className="h-3.5 w-3.5" />
                      {syncGitHubMutation.isPending ? 'Syncing...' : 'Sync GitHub'}
                    </Button>
                    <Button
                      size="sm"
                      variant={isSelected ? 'secondary' : 'ghost'}
                      onClick={() => setActiveRepoId(repo.id)}
                    >
                      <GitCommitHorizontal className="h-3.5 w-3.5" />
                      {isSelected ? 'Selected' : 'Show commits'}
                    </Button>
                  </div>

                  {confirmDeleteId === repo.id ? (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => deleteMutation.mutate(repo.id)}
                      >
                        Confirm remove
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmDeleteId(repo.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger" />
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Indexing Job Log */}
      {activeRepoId && indexHistory.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-primary">Ingestion job history</h2>
          <div className="space-y-2">
            {indexHistory.map((job) => (
              <div
                key={job.id}
                className="glass-subcard flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
              >
                <div className="font-mono">
                  #{job.id} · {job.branch} · {job.incremental ? 'incremental' : 'full'} ·{' '}
                  {job.files_processed}/{job.files_total} files · {job.chunks_created} chunks
                </div>
                <Badge tone={job.status === 'completed' ? 'signal' : job.status === 'failed' ? 'danger' : 'warn'}>
                  {job.status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent GitHub Commits Preview */}
      {activeRepoId && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
              <GitCommitHorizontal className="h-4 w-4 text-accent" />
              Recent GitHub commits{activeRepo ? ` · ${activeRepo.full_name}` : ''} ({recentCommits.length})
            </h2>
            <Link to="/app/commits" className="text-xs text-accent hover:underline">
              View all commits & diffs
            </Link>
          </div>
          {recentCommits.length === 0 ? (
            <p className="text-xs text-muted">
              No commits synced yet for the selected repository. Run Full index or open Commits & History to sync.
            </p>
          ) : (
            <div className="space-y-2">
              {recentCommits.slice(0, 8).map((c) => (
                <div
                  key={c.id}
                  className="glass-subcard flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-primary">
                      {c.message.split(/\r?\n/)[0]}
                    </div>
                    <div className="font-mono text-[11px] text-secondary">
                      {c.author_name} · {new Date(c.committed_at).toLocaleString()} · {c.files_changed} file(s)
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-signal">+{c.additions}</span>
                    <span className="text-danger">-{c.deletions}</span>
                    <Badge tone="neutral">{c.sha.slice(0, 7)}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
