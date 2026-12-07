import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Download, Layers, Network } from 'lucide-react';

import { RepoTopologySphere3D } from '@/components/graphics/RepoTopologySphere3D';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';
import { downloadMarkdownFile } from '@/utils/download';

export function ArchitecturePage() {
  const { activeRepoId } = useAppStore();

  const { data, isLoading } = useQuery({
    queryKey: ['architecture', activeRepoId],
    queryFn: () => repointelApi.code.architecture(activeRepoId!),
    enabled: Boolean(activeRepoId),
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<Network className="h-6 w-6" />}
        title="Select a repository"
        description="Choose an indexed repository to inspect architectural layers, entry points, and module communication."
      />
    );
  }

  if (isLoading) return <Skeleton className="h-72" />;

  if (!data || data.nodes.length === 0) {
    return (
      <EmptyState
        icon={<Layers className="h-6 w-6" />}
        title="Architecture map not built yet"
        description="Run indexing on this repository to extract module layers and cross-file dependency edges."
      />
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">Architecture intelligence</h1>
          <p className="text-xs text-secondary">{data.summary}</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            const md = [
              '# Architecture Report',
              '',
              data.summary,
              '',
              '## Detected Layers',
              ...Object.entries(data.layers).map(([layer, count]) => `- **${layer}**: ${count} module(s)`),
              '',
              '## Entry Points',
              ...(data.entry_points.length
                ? data.entry_points.map((ep) => `- \`${ep}\``)
                : ['- None detected']),
              '',
              '## Top Connected Modules',
              ...data.nodes
                .slice()
                .sort((a, b) => b.in_degree + b.out_degree - (a.in_degree + a.out_degree))
                .slice(0, 25)
                .map(
                  (n) =>
                    `- \`${n.id}\` (${n.layer}, ${n.language}) — in: ${n.in_degree}, out: ${n.out_degree}, complexity: ${n.complexity}`,
                ),
            ].join('\n');
            downloadMarkdownFile(`architecture-report-repo-${activeRepoId}.md`, md);
          }}
        >
          <Download className="h-3.5 w-3.5" />
          Export MD
        </Button>
      </div>

      {/* Interactive 3D Repository Dependency Graph */}
      <RepoTopologySphere3D
        nodes={data.nodes}
        edges={data.edges}
        heightClass="h-[360px]"
        caption={`${data.nodes.length} indexed modules · ${data.edges.length} internal dependency edges`}
      />

      {/* Layer Breakdown & Entry Points */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-semibold text-primary">Detected architectural layers</h2>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {Object.entries(data.layers).map(([layer, count]) => (
              <div key={layer} className="rounded-md border border-subtle bg-canvas px-3 py-2.5">
                <div className="font-mono text-xs text-secondary">{layer}</div>
                <div className="mt-1 font-mono text-lg font-semibold text-primary">{count}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3 lg:col-span-5">
          <h2 className="text-sm font-semibold text-primary">Identified entry points</h2>
          {data.entry_points.length === 0 ? (
            <p className="text-xs text-muted">No standard entry point filenames detected.</p>
          ) : (
            <div className="space-y-1.5">
              {data.entry_points.map((ep) => (
                <div
                  key={ep}
                  className="rounded border border-subtle bg-canvas px-3 py-2 font-mono text-xs text-accent"
                >
                  {ep}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Module Centrality Table */}
      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-primary">
          Module connectivity & complexity ({data.nodes.length} nodes)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-subtle text-secondary">
              <tr>
                <th className="py-2 pr-4">File</th>
                <th className="py-2 pr-4">Layer</th>
                <th className="py-2 pr-4">Language</th>
                <th className="py-2 pr-4">Inbound</th>
                <th className="py-2 pr-4">Outbound</th>
                <th className="py-2">Complexity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {[...data.nodes]
                .sort((a, b) => b.in_degree + b.out_degree - (a.in_degree + a.out_degree))
                .slice(0, 25)
                .map((node) => (
                  <tr key={node.id} className="hover:bg-elevated/40">
                    <td className="py-2 pr-4 font-mono text-primary">{node.id}</td>
                    <td className="py-2 pr-4">
                      <Badge tone="neutral">{node.layer}</Badge>
                    </td>
                    <td className="py-2 pr-4 font-mono text-secondary">{node.language}</td>
                    <td className="py-2 pr-4 font-mono text-signal">{node.in_degree}</td>
                    <td className="py-2 pr-4 font-mono text-accent">{node.out_degree}</td>
                    <td className="py-2 font-mono text-primary">{node.complexity}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
