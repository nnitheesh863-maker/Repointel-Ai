import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Play } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function RiskAnalyticsPage() {
  const { activeRepoId } = useAppStore();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['risk-analytics', activeRepoId],
    queryFn: () => repointelApi.analytics.risk(activeRepoId ?? undefined),
    enabled: Boolean(activeRepoId),
  });

  const trainMutation = useMutation({
    mutationFn: () => repointelApi.analytics.trainRisk(activeRepoId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['risk-analytics', activeRepoId] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'overview'] });
    },
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-6 w-6" />}
        title="Select a repository"
        description="Choose an indexed repository to train and inspect explainable ML code-change risk predictions."
      />
    );
  }

  const predictions = data?.predictions ?? [];
  const topChartData = predictions.slice(0, 10).map((p) => ({
    file: p.target_path.split('/').pop() ?? p.target_path,
    score: Number((p.risk_score * 100).toFixed(1)),
  }));

  const metrics = data?.evaluation_metrics ?? {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">Explainable ML risk analytics</h1>
          <p className="text-xs text-secondary">
            Temporal-split Random Forest & Logistic Regression defect-risk scoring with feature attributions.
          </p>
        </div>
        <Button onClick={() => trainMutation.mutate()} disabled={trainMutation.isPending}>
          <Play className="h-4 w-4" />
          {trainMutation.isPending ? 'Training & scoring...' : 'Run ML risk evaluation'}
        </Button>
      </div>

      {!data || predictions.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="Model not yet run for this repository"
          description="Index the repository first, then click 'Run ML risk evaluation' to score files from commit history and AST complexity."
          action={
            <Button onClick={() => trainMutation.mutate()} disabled={trainMutation.isPending}>
              Run ML risk evaluation
            </Button>
          }
        />
      ) : (
        <>
          {/* Model Status & Temporal Evaluation Metrics */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-primary">{data.model_name}</div>
                <div className="text-xs text-secondary">
                  Status: <span className="font-mono text-primary">{data.model_status}</span>
                </div>
              </div>
              <Badge tone={data.model_status === 'trained' ? 'signal' : 'warn'}>
                {data.model_status}
              </Badge>
            </div>

            {typeof metrics.note === 'string' && (
              <div className="rounded border border-warn/30 bg-warn/10 p-3 text-xs text-warn">
                {metrics.note}
              </div>
            )}

            {data.model_status === 'trained' && (
              <div className="grid gap-3 sm:grid-cols-5">
                {[
                  ['Precision', metrics.precision],
                  ['Recall', metrics.recall],
                  ['F1-score', metrics.f1_score],
                  ['PR-AUC', metrics.pr_auc],
                  ['Brier Score', metrics.brier_score],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded border border-subtle bg-canvas p-3">
                    <div className="text-[11px] text-secondary">{String(label)}</div>
                    <div className="mt-1 font-mono text-base font-semibold text-primary">
                      {String(val ?? '-')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Risk Chart */}
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-primary">Highest risk files (%)</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topChartData} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="file" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="score" fill="var(--accent-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Explainable Predictions Table */}
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-primary">File risk scores & feature explanations</h2>
            <div className="space-y-2.5">
              {predictions.slice(0, 20).map((pred) => (
                <div
                  key={pred.id}
                  className="rounded-md border border-subtle bg-canvas p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {pred.target_path}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-secondary">
                        confidence {(pred.confidence * 100).toFixed(0)}%
                      </span>
                      <Badge
                        tone={
                          pred.risk_category === 'critical' || pred.risk_category === 'high'
                            ? 'danger'
                            : pred.risk_category === 'medium'
                              ? 'warn'
                              : 'signal'
                        }
                      >
                        {(pred.risk_score * 100).toFixed(1)}% {pred.risk_category}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-secondary">{pred.explanation}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {pred.top_factors_json.map((fac) => (
                      <Badge key={fac.feature} tone="neutral">
                        {fac.feature}: {fac.value} ({fac.impact >= 0 ? '+' : ''}
                        {fac.impact})
                      </Badge>
                    ))}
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
