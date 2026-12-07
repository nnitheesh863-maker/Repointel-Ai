import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitPullRequest, Play } from 'lucide-react';

import { MarkdownRenderer } from '@/components/common/MarkdownRenderer';
import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function PullRequestsPage() {
  const { activeRepoId } = useAppStore();
  const queryClient = useQueryClient();

  const { data: prs = [] } = useQuery({
    queryKey: ['pull-requests', activeRepoId],
    queryFn: () => repointelApi.pullRequests.list(activeRepoId!),
    enabled: Boolean(activeRepoId),
  });

  const analyzeMutation = useMutation({
    mutationFn: (prId: number) => repointelApi.pullRequests.analyze(prId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pull-requests', activeRepoId] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'overview'] });
    },
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<GitPullRequest className="h-6 w-6" />}
        title="Select a repository"
        description="Choose a connected GitHub repository to review pull request diffs, blast radius, and missing test signals."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-primary">Pull request intelligence</h1>
        <p className="text-xs text-secondary">
          Summarize diffs, identify impacted architectural layers, flag missing test updates, and score PR risk.
        </p>
      </div>

      {prs.length === 0 ? (
        <EmptyState
          icon={<GitPullRequest className="h-6 w-6" />}
          title="No pull requests synced"
          description="Trigger a full index on a GitHub-connected repository to fetch open and recent pull requests."
        />
      ) : (
        <div className="space-y-4">
          {prs.map((pr) => (
            <Card key={pr.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-accent">#{pr.pr_number}</span>
                    <h2 className="text-sm font-semibold text-primary">{pr.title}</h2>
                    <Badge tone={pr.state === 'open' ? 'signal' : 'neutral'}>{pr.state}</Badge>
                  </div>
                  <div className="mt-1 font-mono text-xs text-secondary">
                    {pr.author} · {pr.head_branch} → {pr.base_branch} · +{pr.additions}/-{pr.deletions} ({pr.changed_files_count} files)
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {pr.risk_score != null && (
                    <Badge
                      tone={
                        pr.risk_category === 'critical' || pr.risk_category === 'high'
                          ? 'danger'
                          : pr.risk_category === 'medium'
                            ? 'warn'
                            : 'signal'
                      }
                    >
                      Risk {pr.risk_score.toFixed(2)} ({pr.risk_category})
                    </Badge>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={analyzeMutation.isPending}
                    onClick={() => analyzeMutation.mutate(pr.id)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Analyze PR
                  </Button>
                </div>
              </div>

              {pr.missing_tests_json && pr.missing_tests_json.length > 0 && (
                <div className="rounded border border-warn/30 bg-warn/10 p-2.5 text-xs text-warn">
                  Missing test coverage updates for: {pr.missing_tests_json.join(', ')}
                </div>
              )}

              {pr.summary_markdown && <MarkdownRenderer content={pr.summary_markdown} />}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
