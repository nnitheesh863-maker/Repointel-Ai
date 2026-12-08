import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Play } from 'lucide-react';

import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function EvaluationPage() {
  const { activeRepoId } = useAppStore();
  const queryClient = useQueryClient();

  const { data: runs = [] } = useQuery({
    queryKey: ['evaluations', activeRepoId],
    queryFn: () => repointelApi.analytics.evaluations(activeRepoId!),
    enabled: Boolean(activeRepoId),
  });

  const runMutation = useMutation({
    mutationFn: () => repointelApi.analytics.runEvaluation(activeRepoId!, 5),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['evaluations', activeRepoId] });
    },
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<FlaskConical className="h-6 w-6" />}
        title="Select a repository"
        description="Choose an indexed repository to benchmark Recall@K, MRR, citation accuracy, and latency."
      />
    );
  }

  const latest = runs[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-primary">
            <FlaskConical className="h-5 w-5 text-accent" />
            RAG evaluation center
          </h1>
          <p className="text-xs text-secondary">
            Measure retrieval Recall@5, Mean Reciprocal Rank, citation accuracy, faithfulness, and response latency.
          </p>
        </div>
        <Button onClick={() => runMutation.mutate()} disabled={runMutation.isPending}>
          <Play className="h-4 w-4" />
          {runMutation.isPending ? 'Running benchmark...' : 'Run RAG evaluation'}
        </Button>
      </div>

      {!latest ? (
        <EmptyState
          icon={<FlaskConical className="h-6 w-6" />}
          title="No evaluation runs recorded"
          description="Click 'Run RAG evaluation' to test symbol retrieval and citation grounding on the active repository."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Recall@5', `${(latest.recall_at_k * 100).toFixed(0)}%`],
              ['MRR', latest.mrr.toFixed(3)],
              ['Citation Accuracy', `${(latest.citation_accuracy * 100).toFixed(0)}%`],
              ['Faithfulness', `${(latest.answer_faithfulness * 100).toFixed(0)}%`],
              ['Correctness', `${(latest.answer_correctness * 100).toFixed(0)}%`],
              ['Avg Latency', `${latest.avg_latency_ms} ms`],
            ].map(([label, value]) => (
              <Card key={String(label)}>
                <div className="text-xs text-secondary">{label}</div>
                <div className="mt-1.5 font-mono text-lg font-semibold text-primary">{value}</div>
              </Card>
            ))}
          </div>

          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-primary">
              Case breakdown ({latest.dataset_name})
            </h2>
            <div className="space-y-2">
              {latest.details_json.map((d, i) => (
                <div
                  key={i}
                  className="glass-subcard flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-primary">{d.question}</div>
                    <div className="font-mono text-[11px] text-secondary">
                      Expected: {d.expected_file || 'overview'} · Rank: {d.rank ?? 'miss'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-muted">{d.latency_ms} ms</span>
                    <Badge tone={d.hit ? 'signal' : 'danger'}>{d.hit ? 'HIT' : 'MISS'}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
