import { motion } from 'framer-motion';
import { Binary, GitBranch, Radar, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useState } from 'react';

interface StageTile {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  metric: string;
  icon: LucideIcon;
  toneClass: string;
}

const STAGES: StageTile[] = [
  {
    id: 'ingest',
    title: 'GitHub & Branch Ingestion',
    subtitle: 'SHA-256 Incremental Sync',
    detail:
      'Filters generated artifacts, syncs GitHub commits & PR diffs, and batches records into MongoDB Atlas.',
    metric: 'Commit + PR Sync',
    icon: GitBranch,
    toneClass: 'text-accent bg-accent-soft border-accent/25',
  },
  {
    id: 'parse',
    title: 'Tree-sitter AST Parsing',
    subtitle: 'Semantic Boundaries',
    detail:
      'Extracts functions, classes, methods, interfaces, import edges, and cyclomatic complexity across source trees.',
    metric: 'Py · TS · TSX · JS',
    icon: Binary,
    toneClass: 'text-signal bg-signal/10 border-signal/25',
  },
  {
    id: 'retrieve',
    title: 'Hybrid RRF Retrieval',
    subtitle: 'Vector + BM25 + Graph',
    detail:
      'Fuses 384-d embeddings, BM25 lexical matching, AST symbol lookups, and dependency neighbor expansion.',
    metric: '4-Signal Reranking',
    icon: Radar,
    toneClass: 'text-warn bg-warn/10 border-warn/25',
  },
  {
    id: 'verify',
    title: 'LangGraph Verification',
    subtitle: 'Zero-Hallucination Guard',
    detail:
      'Neutralizes prompt injections and validates every cited path:line range against retrieved source chunks.',
    metric: 'Verified vs Hypothesis',
    icon: ShieldCheck,
    toneClass: 'text-accent bg-accent-soft border-accent/25',
  },
];

export function CodeSliceMatrix() {
  const [activeId, setActiveId] = useState<string>(STAGES[0].id);

  return (
    <div className="space-y-4">
      {/* Subtle architectural schematic connector bar */}
      <div className="hidden items-center justify-between rounded-xl border border-subtle bg-surface px-6 py-3 shadow-[var(--shadow-card)] md:flex">
        <svg viewBox="0 0 880 38" className="h-9 w-full" fill="none" aria-hidden="true">
          <line x1="90" y1="19" x2="790" y2="19" stroke="var(--border-strong)" strokeWidth="2" strokeDasharray="5 5" />
          {[
            { cx: 90, id: 'ingest', label: 'INGEST' },
            { cx: 323, id: 'parse', label: 'AST PARSE' },
            { cx: 556, id: 'retrieve', label: 'HYBRID RRF' },
            { cx: 790, id: 'verify', label: 'CITATION GATE' },
          ].map((node, i) => {
            const active = node.id === activeId;
            return (
              <g key={node.id}>
                <circle
                  cx={node.cx}
                  cy="19"
                  r={active ? 11 : 8}
                  fill={active ? '#6366F1' : 'var(--bg-surface)'}
                  stroke={active ? '#7DD3FC' : 'var(--border-strong)'}
                  strokeWidth="2.5"
                />
                <text
                  x={node.cx}
                  y="22"
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                  fill={active ? '#FFFFFF' : 'var(--text-secondary)'}
                >
                  {i + 1}
                </text>
                <text
                  x={node.cx + 18}
                  y="22"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight={active ? '700' : '500'}
                  fill={active ? '#38BDF8' : 'var(--text-muted)'}
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {STAGES.map((stage, idx) => {
          const isActive = stage.id === activeId;
          const Icon = stage.icon;
          return (
            <motion.button
              key={stage.id}
              type="button"
              onMouseEnter={() => setActiveId(stage.id)}
              onFocus={() => setActiveId(stage.id)}
              onClick={() => setActiveId(stage.id)}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.38, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -3 }}
              className={`group relative overflow-hidden rounded-xl border p-5 text-left transition-all ${
                isActive
                  ? 'border-accent bg-surface shadow-[0_14px_34px_rgba(56,189,248,0.22)]'
                  : 'border-subtle bg-surface hover:border-strong shadow-[var(--shadow-card)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`inline-flex rounded-lg border p-2 ${isActive ? 'glow-icon-solid' : 'glow-icon-badge'}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className="rounded-md border border-subtle bg-elevated px-2 py-0.5 font-mono text-[10px] font-medium text-secondary">
                  {stage.metric}
                </span>
              </div>
              <div className="mt-3 font-mono text-[11px] text-muted">
                Step 0{idx + 1} · {stage.subtitle}
              </div>
              <h3 className="mt-1 text-sm font-semibold text-primary">{stage.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-secondary">{stage.detail}</p>
              <div
                className={`mt-4 h-1 w-full rounded-full transition-all duration-300 ${
                  isActive ? 'bg-accent' : 'bg-elevated group-hover:bg-strong'
                }`}
              />
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
