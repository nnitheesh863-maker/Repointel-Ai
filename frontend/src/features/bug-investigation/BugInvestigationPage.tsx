import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bug, CheckCircle2, Download, HelpCircle } from 'lucide-react';

import { MarkdownRenderer } from '@/components/common/MarkdownRenderer';
import { Badge, Button, Card, EmptyState, Input } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';
import { downloadMarkdownFile } from '@/utils/download';

export function BugInvestigationPage() {
  const { activeRepoId } = useAppStore();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [symptom, setSymptom] = useState('');

  const { data: reports = [] } = useQuery({
    queryKey: ['investigations', activeRepoId],
    queryFn: () => repointelApi.investigations.list(activeRepoId!),
    enabled: Boolean(activeRepoId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      repointelApi.investigations.create({
        repository_id: activeRepoId!,
        title: title.trim() || 'Bug investigation',
        symptom_or_error: symptom.trim(),
      }),
    onSuccess: () => {
      setTitle('');
      setSymptom('');
      void queryClient.invalidateQueries({ queryKey: ['investigations', activeRepoId] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'overview'] });
    },
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<Bug className="h-6 w-6" />}
        title="Select a repository"
        description="Choose an indexed repository to trace stack traces, failing components, and root-cause evidence."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-primary">
          <Bug className="h-5 w-5 text-warn" />
          Bug investigation
        </h1>
        <p className="text-xs text-secondary">
          Paste a stack trace or describe failing behavior to trace linked modules and separate confirmed facts from hypotheses.
        </p>
      </div>

      <Card className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (symptom.trim().length < 5) return;
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs text-secondary">Investigation title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Auth token validation throws 500 on refresh"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-secondary">Error message, stack trace, or bug description</label>
            <textarea
              rows={4}
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
              placeholder="Paste error log, traceback, or failing function symptom..."
              className="w-full rounded-xl border border-subtle bg-elevated/60 p-3 font-mono text-xs text-primary backdrop-blur-md placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
          <Button type="submit" disabled={createMutation.isPending || symptom.trim().length < 5}>
            <Bug className="h-4 w-4" />
            {createMutation.isPending ? 'Investigating codebase...' : 'Run root-cause investigation'}
          </Button>
        </form>
      </Card>

      <div className="space-y-4">
        {reports.map((report) => (
          <Card key={report.id} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
              <div>
                <h2 className="text-sm font-semibold text-primary">{report.title}</h2>
                <p className="mt-0.5 font-mono text-xs text-secondary">{report.symptom_or_error}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="accent">{report.affected_files_json.length} affected files</Badge>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const md = [
                      `# ${report.title}`,
                      '',
                      `**Symptom:** \`${report.symptom_or_error}\``,
                      '',
                      '## Confirmed Code References',
                      ...report.confirmed_findings_json.map(
                        (f) => `- \`${f.file_path}:${f.lines}\` — ${f.detail}`,
                      ),
                      '',
                      '## Hypotheses & Verification Steps',
                      ...report.hypotheses_json.map((h) => `- ${h.hypothesis}`),
                      '',
                      '## Summary',
                      report.summary_markdown,
                    ].join('\n');
                    downloadMarkdownFile(`bug-report-${report.id}.md`, md);
                  }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export MD
                </Button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-md border border-signal/30 bg-signal/5 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-signal">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmed code references
                </div>
                {report.confirmed_findings_json.map((f, idx) => (
                  <div key={idx} className="font-mono text-xs text-primary">
                    {f.file_path}:{f.lines} — <span className="text-secondary">{f.detail}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 rounded-md border border-warn/30 bg-warn/5 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-warn">
                  <HelpCircle className="h-4 w-4" />
                  Hypotheses & verification steps
                </div>
                {report.hypotheses_json.map((h, idx) => (
                  <div key={idx} className="text-xs text-secondary">
                    • {h.hypothesis}
                  </div>
                ))}
              </div>
            </div>

            <MarkdownRenderer content={report.summary_markdown} />
          </Card>
        ))}
      </div>
    </div>
  );
}
