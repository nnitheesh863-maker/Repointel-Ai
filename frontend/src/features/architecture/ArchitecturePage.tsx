import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Cpu,
  Database,
  Download,
  FileCode2,
  Layers,
  Layout,
  Network,
  Server,
  TestTube2,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { RepoTopologySphere3D } from '@/components/graphics/RepoTopologySphere3D';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';
import { downloadMarkdownFile } from '@/utils/download';

const LAYER_STYLES: Record<
  string,
  {
    icon: typeof Server;
    gradient: string;
    borderGlow: string;
    dot: string;
    badgeTone: 'accent' | 'violet' | 'signal' | 'warn' | 'neutral';
  }
> = {
  api: {
    icon: Server,
    gradient: 'from-sky-400 to-cyan-500',
    borderGlow: 'hover:border-sky-400/50',
    dot: 'bg-[#38bdf8]',
    badgeTone: 'accent',
  },
  services: {
    icon: Layers,
    gradient: 'from-emerald-400 to-teal-500',
    borderGlow: 'hover:border-emerald-400/50',
    dot: 'bg-[#34d399]',
    badgeTone: 'signal',
  },
  ai_ml: {
    icon: Cpu,
    gradient: 'from-purple-400 to-fuchsia-500',
    borderGlow: 'hover:border-purple-400/50',
    dot: 'bg-[#c084fc]',
    badgeTone: 'violet',
  },
  data: {
    icon: Database,
    gradient: 'from-indigo-400 to-blue-500',
    borderGlow: 'hover:border-indigo-400/50',
    dot: 'bg-[#818cf8]',
    badgeTone: 'violet',
  },
  frontend: {
    icon: Layout,
    gradient: 'from-pink-400 to-rose-500',
    borderGlow: 'hover:border-pink-400/50',
    dot: 'bg-[#f472b6]',
    badgeTone: 'warn',
  },
  tests: {
    icon: TestTube2,
    gradient: 'from-amber-400 to-orange-500',
    borderGlow: 'hover:border-amber-400/50',
    dot: 'bg-[#fbbf24]',
    badgeTone: 'warn',
  },
  config_docs: {
    icon: FileCode2,
    gradient: 'from-cyan-400 to-indigo-500',
    borderGlow: 'hover:border-cyan-400/50',
    dot: 'bg-[#7dd3fc]',
    badgeTone: 'neutral',
  },
};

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
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <div className="glow-icon-solid flex h-11 w-11 items-center justify-center rounded-2xl">
            <Network className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-primary">
              Architecture intelligence
            </h1>
            <p className="mt-0.5 text-xs text-secondary">{data.summary}</p>
          </div>
        </div>
        <Button
          size="sm"
          variant="primary"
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
        heightClass="h-[380px]"
        caption={`${data.nodes.length} indexed modules · ${data.edges.length} internal dependency edges`}
      />

      {/* Layer Breakdown & Entry Points */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-primary">Detected architectural layers</h2>
            <Badge tone="accent">{Object.keys(data.layers).length} layers</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(data.layers).map(([layer, count]) => {
              const style = LAYER_STYLES[layer] ?? LAYER_STYLES.config_docs;
              const Icon = style.icon;
              return (
                <div
                  key={layer}
                  className={`glass-subcard group relative overflow-hidden rounded-2xl p-3.5 ${style.borderGlow}`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${style.gradient} text-white shadow-md`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className={`h-2.5 w-2.5 rounded-full ${style.dot} shadow-[0_0_10px_currentColor]`} />
                  </div>
                  <div className="mt-3 font-mono text-[11px] uppercase tracking-wider text-secondary">
                    {layer}
                  </div>
                  <div className="mt-0.5 font-mono text-2xl font-bold text-primary">{count}</div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-primary">Identified entry points</h2>
            <Badge tone="violet">{data.entry_points.length} files</Badge>
          </div>
          {data.entry_points.length === 0 ? (
            <p className="text-xs text-muted">No standard entry point filenames detected.</p>
          ) : (
            <div className="space-y-2.5">
              {data.entry_points.map((ep) => (
                <Link
                  key={ep}
                  to={`/app/explorer?file=${encodeURIComponent(ep)}`}
                  className="glass-subcard group flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="glow-icon-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
                      <FileCode2 className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate font-mono text-xs text-primary">{ep}</span>
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-subtle bg-elevated text-secondary transition-all group-hover:border-accent/50 group-hover:bg-accent-soft group-hover:text-accent">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Module Centrality Table */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-primary">
            Module connectivity & complexity ({data.nodes.length} nodes)
          </h2>
          <Badge tone="signal">Live AST Graph</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-subtle text-secondary">
              <tr>
                <th className="py-2.5 pr-4">File</th>
                <th className="py-2.5 pr-4">Layer</th>
                <th className="py-2.5 pr-4">Language</th>
                <th className="py-2.5 pr-4">Inbound</th>
                <th className="py-2.5 pr-4">Outbound</th>
                <th className="py-2.5">Complexity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {[...data.nodes]
                .sort((a, b) => b.in_degree + b.out_degree - (a.in_degree + a.out_degree))
                .slice(0, 25)
                .map((node) => {
                  const style = LAYER_STYLES[node.layer] ?? LAYER_STYLES.config_docs;
                  return (
                    <tr key={node.id} className="transition-colors hover:bg-elevated/50">
                      <td className="py-2.5 pr-4 font-mono text-primary">{node.id}</td>
                      <td className="py-2.5 pr-4">
                        <Badge tone={style.badgeTone}>{node.layer}</Badge>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-secondary">{node.language}</td>
                      <td className="py-2.5 pr-4 font-mono text-signal">{node.in_degree}</td>
                      <td className="py-2.5 pr-4 font-mono text-accent">{node.out_degree}</td>
                      <td className="py-2.5 font-mono text-primary">{node.complexity}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
