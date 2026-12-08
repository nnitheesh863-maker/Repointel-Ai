import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck } from 'lucide-react';

import { Badge, Card, EmptyState } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function SecurityPage() {
  const { activeRepoId } = useAppStore();

  const { data: findings = [] } = useQuery({
    queryKey: ['security-findings', activeRepoId],
    queryFn: () => repointelApi.analytics.security(activeRepoId!),
    enabled: Boolean(activeRepoId),
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title="Select a repository"
        description="Choose an indexed repository to review static security findings and CWE remediations."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-primary">
          <ShieldAlert className="h-5 w-5 text-danger" />
          Security analysis
        </h1>
        <p className="text-xs text-secondary">
          Static AST and pattern security audit across indexed repository source files.
        </p>
      </div>

      {findings.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6 text-signal" />}
          title="No security findings flagged"
          description="Static security rules found no matching issues in the indexed files for this branch."
        />
      ) : (
        <div className="space-y-3">
          {findings.map((f) => (
            <Card key={f.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      f.severity === 'critical' || f.severity === 'high'
                        ? 'danger'
                        : f.severity === 'medium'
                          ? 'warn'
                          : 'neutral'
                    }
                  >
                    {f.severity}
                  </Badge>
                  <span className="text-sm font-semibold text-primary">{f.title}</span>
                  {f.cwe_id && <Badge tone="neutral">{f.cwe_id}</Badge>}
                </div>
                <span className="font-mono text-xs text-accent">
                  {f.file_path}:L{f.line_number}
                </span>
              </div>

              <pre className="glass-subcard overflow-x-auto rounded-xl p-3 font-mono text-xs text-primary">
                {f.evidence_snippet}
              </pre>
              <p className="text-xs text-secondary">
                <span className="font-semibold text-primary">Remediation:</span> {f.remediation}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
