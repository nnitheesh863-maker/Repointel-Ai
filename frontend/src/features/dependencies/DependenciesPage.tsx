import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Workflow } from 'lucide-react';

import { Badge, Card, EmptyState, Input } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function DependenciesPage() {
  const { activeRepoId } = useAppStore();
  const [filterPath, setFilterPath] = useState('');

  const { data: edges = [] } = useQuery({
    queryKey: ['dependencies', activeRepoId, filterPath],
    queryFn: () => repointelApi.code.dependencies(activeRepoId!, filterPath || undefined),
    enabled: Boolean(activeRepoId),
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<Workflow className="h-6 w-6" />}
        title="Select a repository"
        description="Choose an indexed repository to trace import relationships and blast radius."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">Dependency analysis</h1>
          <p className="text-xs text-secondary">
            Inspect resolved internal module dependencies and external package imports.
          </p>
        </div>
        <div className="w-72">
          <Input
            value={filterPath}
            onChange={(e) => setFilterPath(e.target.value)}
            placeholder="Filter by exact file path..."
            className="font-mono text-xs"
          />
        </div>
      </div>

      {edges.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-6 w-6" />}
          title="No dependency edges found"
          description="Index the repository or clear the file path filter to view parsed imports."
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-subtle text-secondary">
              <tr>
                <th className="py-2 pr-4">Source file</th>
                <th className="py-2 pr-4">Import target</th>
                <th className="py-2 pr-4">Resolved internal file</th>
                <th className="py-2">Line</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle font-mono">
              {edges.map((edge) => (
                <tr key={edge.id} className="hover:bg-elevated/40">
                  <td className="py-2 pr-4 text-primary">{edge.source_file_path}</td>
                  <td className="py-2 pr-4 text-secondary">{edge.target_path_or_module}</td>
                  <td className="py-2 pr-4">
                    {edge.target_file_path ? (
                      <Badge tone="signal">{edge.target_file_path}</Badge>
                    ) : (
                      <span className="text-muted">external / stdlib</span>
                    )}
                  </td>
                  <td className="py-2 text-muted">{edge.line_number ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
