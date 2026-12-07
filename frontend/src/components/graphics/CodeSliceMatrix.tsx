import { motion } from 'framer-motion';
import { useState } from 'react';

interface StageTile {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  metric: string;
}

const STAGES: StageTile[] = [
  {
    id: 'ingest',
    title: 'GitHub & Branch Ingestion',
    subtitle: 'SHA-256 Incremental Sync',
    detail: 'Filters generated artifacts, verifies webhook HMAC signatures, and indexes commits & PR diffs.',
    metric: '19 MongoDB Collections',
  },
  {
    id: 'parse',
    title: 'Tree-sitter AST Parsing',
    subtitle: 'Semantic Boundaries',
    detail: 'Extracts functions, classes, methods, interfaces, imports, and cyclomatic complexity across files.',
    metric: 'Py · TS · TSX · JS',
  },
  {
    id: 'retrieve',
    title: 'Hybrid RRF Retrieval',
    subtitle: 'Vector + BM25 + Graph',
    detail: 'Fuses 384-d semantic vectors, BM25 lexical scores, symbol lookups, and dependency neighbors.',
    metric: '4-Signal Reranking',
  },
  {
    id: 'verify',
    title: 'LangGraph Verification',
    subtitle: 'Zero-Hallucination Guard',
    detail: 'Neutralizes prompt injections and validates every cited path:line against retrieved source chunks.',
    metric: 'Verified vs Hypothesis',
  },
];

export function CodeSliceMatrix() {
  const [activeId, setActiveId] = useState<string>(STAGES[0].id);

  return (
    <div className="grid gap-4 md:grid-cols-4">
      {STAGES.map((stage, idx) => {
        const isActive = stage.id === activeId;
        return (
          <motion.button
            key={stage.id}
            type="button"
            onMouseEnter={() => setActiveId(stage.id)}
            onFocus={() => setActiveId(stage.id)}
            onClick={() => setActiveId(stage.id)}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.42, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ y: -4 }}
            className={`group relative overflow-hidden rounded-xl border p-5 text-left transition-colors ${
              isActive
                ? 'border-accent bg-surface shadow-[0_12px_36px_rgba(59,130,246,0.14)]'
                : 'border-subtle bg-surface/80 hover:border-strong'
            }`}
          >
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className={isActive ? 'text-accent' : 'text-muted'}>
                0{idx + 1} · {stage.subtitle}
              </span>
              <span className="rounded border border-subtle bg-elevated px-1.5 py-0.5 text-[10px] text-secondary">
                {stage.metric}
              </span>
            </div>
            <h3 className="mt-3 text-sm font-semibold text-primary">{stage.title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-secondary">{stage.detail}</p>
            <div
              className={`mt-4 h-0.5 w-full rounded-full transition-all duration-300 ${
                isActive ? 'bg-accent' : 'bg-subtle group-hover:bg-strong'
              }`}
            />
          </motion.button>
        );
      })}
    </div>
  );
}
