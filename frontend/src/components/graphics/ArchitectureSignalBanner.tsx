import { Cpu, GitCommitHorizontal, ShieldCheck, Sparkles } from 'lucide-react';

interface ArchitectureSignalBannerProps {
  repositoriesCount: number;
  filesCount: number;
  chunksCount: number;
  symbolsCount: number;
}

export function ArchitectureSignalBanner({
  repositoriesCount,
  filesCount,
  chunksCount,
  symbolsCount,
}: ArchitectureSignalBannerProps) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-subtle bg-surface p-5 shadow-[var(--shadow-card)]">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
        <div className="space-y-3 lg:col-span-7">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
            <Sparkles className="h-3.5 w-3.5" />
            Live Repository Intelligence Graph
          </div>
          <h2 className="text-base font-semibold text-primary">
            Codebase signal pipeline across {repositoriesCount} connected{' '}
            {repositoriesCount === 1 ? 'repository' : 'repositories'}
          </h2>
          <p className="text-xs leading-relaxed text-secondary">
            Every connected repository passes through Tree-sitter AST parsing, 384-d hybrid indexing,
            static security rules, and citation verification before answering engineering questions.
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-subtle bg-canvas px-2.5 py-1 font-mono text-primary">
              <Cpu className="h-3.5 w-3.5 text-accent" />
              {filesCount} files
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-subtle bg-canvas px-2.5 py-1 font-mono text-primary">
              <GitCommitHorizontal className="h-3.5 w-3.5 text-signal" />
              {chunksCount} chunks
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-subtle bg-canvas px-2.5 py-1 font-mono text-primary">
              <ShieldCheck className="h-3.5 w-3.5 text-warn" />
              {symbolsCount} symbols
            </span>
          </div>
        </div>

        {/* Clean daylight technical blueprint SVG illustration */}
        <div className="lg:col-span-5">
          <svg
            viewBox="0 0 380 132"
            className="h-32 w-full rounded-lg border border-subtle bg-canvas"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <pattern id="blueprint-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--border-subtle)" strokeWidth="0.8" />
              </pattern>
            </defs>
            <rect width="380" height="132" fill="url(#blueprint-grid)" />

            {/* Connection arcs */}
            <path d="M62 66 C 102 30, 128 30, 162 56" stroke="#38BDF8" strokeWidth="1.8" strokeOpacity="0.8" />
            <path d="M62 66 C 102 102, 128 102, 162 76" stroke="#A855F7" strokeWidth="1.8" strokeOpacity="0.75" />
            <path d="M188 66 L 266 40" stroke="#38BDF8" strokeWidth="1.8" strokeOpacity="0.75" />
            <path d="M188 66 L 266 94" stroke="#EC4899" strokeWidth="1.8" strokeOpacity="0.7" />
            <path d="M292 40 L 332 66" stroke="#38BDF8" strokeWidth="1.6" strokeDasharray="3 3" />
            <path d="M292 94 L 332 66" stroke="#34D399" strokeWidth="1.6" strokeDasharray="3 3" />

            {/* Source Repo Node */}
            <rect x="26" y="48" width="48" height="36" rx="8" fill="var(--bg-surface)" stroke="#38BDF8" strokeWidth="1.6" />
            <circle cx="50" cy="62" r="5" fill="#38BDF8" fillOpacity="0.22" stroke="#38BDF8" strokeWidth="1.5" />
            <text x="50" y="77" textAnchor="middle" fontSize="8" fontFamily="JetBrains Mono, monospace" fill="var(--text-secondary)">
              REPO
            </text>

            {/* AST + Vector Core */}
            <rect x="148" y="42" width="54" height="48" rx="10" fill="var(--bg-surface)" stroke="#A855F7" strokeWidth="1.8" />
            <circle cx="175" cy="61" r="7" fill="#A855F7" fillOpacity="0.22" stroke="#A855F7" strokeWidth="1.6" />
            <circle cx="175" cy="61" r="2.5" fill="#C084FC" />
            <text x="175" y="81" textAnchor="middle" fontSize="8" fontFamily="JetBrains Mono, monospace" fill="var(--text-primary)">
              AST+RAG
            </text>

            {/* Security & ML Branches */}
            <rect x="252" y="22" width="52" height="34" rx="7" fill="var(--bg-surface)" stroke="#38BDF8" strokeWidth="1.5" />
            <text x="278" y="42" textAnchor="middle" fontSize="8" fontFamily="JetBrains Mono, monospace" fill="#38BDF8">
              GRAPH
            </text>

            <rect x="252" y="76" width="52" height="34" rx="7" fill="var(--bg-surface)" stroke="#EC4899" strokeWidth="1.5" />
            <text x="278" y="96" textAnchor="middle" fontSize="8" fontFamily="JetBrains Mono, monospace" fill="#F472B6">
              RISK ML
            </text>

            {/* Verified Output Pill */}
            <circle cx="342" cy="66" r="16" fill="#34D399" fillOpacity="0.18" stroke="#34D399" strokeWidth="1.6" />
            <path d="M335 66 L340 71 L350 60" stroke="#34D399" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
