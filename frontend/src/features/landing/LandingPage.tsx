import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Code2,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Layers,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Workflow,
} from 'lucide-react';

import { CodeSliceMatrix } from '@/components/graphics/CodeSliceMatrix';
import { RepoTopologySphere3D } from '@/components/graphics/RepoTopologySphere3D';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { useAppStore } from '@/stores/app-store';

type ShowcaseTab = 'commits' | 'assistant' | 'security';

const SHOWCASE_TABS: Array<{
  id: ShowcaseTab;
  label: string;
  title: string;
  subtitle: string;
  accentClass: string;
}> = [
  {
    id: 'commits',
    label: 'Commit & Branch Sync',
    title: 'Instant GitHub commit timeline & contributor churn',
    subtitle: 'Paste any GitHub repository or branch URL to inspect real diffs, authors, and file hotspots.',
    accentClass: 'from-sky-400/20 via-indigo-500/12 to-purple-500/20',
  },
  {
    id: 'assistant',
    label: 'Grounded AI Answers',
    title: 'Evidence-backed code explanations with line-span checks',
    subtitle: 'Auto-indexes unindexed repositories on your first question and validates every file:line reference.',
    accentClass: 'from-emerald-400/18 via-cyan-400/12 to-violet-500/18',
  },
  {
    id: 'security',
    label: 'Security & Risk ML',
    title: 'Static CWE vulnerability scan + explainable defect scoring',
    subtitle: 'Combines AST complexity, commit churn, and temporal-split Random Forest predictions.',
    accentClass: 'from-purple-500/18 via-pink-500/12 to-sky-400/18',
  },
];

const CAPABILITIES = [
  {
    icon: Bot,
    title: 'Evidence-grounded AI Assistant',
    desc: 'Streams answers over SSE with inline file:line citations and a live retrieval evidence inspector.',
    iconBg: 'from-violet-500 to-sky-400',
  },
  {
    icon: GitCommitHorizontal,
    title: 'Live GitHub Commits & Churn',
    desc: 'Switch connected repository links anytime to explore contributor charts, diffs, and Ask AI shortcuts.',
    iconBg: 'from-sky-400 to-indigo-500',
  },
  {
    icon: Code2,
    title: 'Code Explorer & Symbols',
    desc: 'Navigate indexed source trees, inspect Tree-sitter extracted functions/classes, and jump straight to AI analysis.',
    iconBg: 'from-cyan-400 to-blue-500',
  },
  {
    icon: Layers,
    title: '3D Architecture & Dependencies',
    desc: 'Maps inbound and outbound module edges in 3D across frontend, API, service, and data layers.',
    iconBg: 'from-purple-500 to-pink-500',
  },
  {
    icon: GitPullRequest,
    title: 'Pull Request Intelligence',
    desc: 'Flags missing test coverage, structural blast radius, and security regressions in PR diffs.',
    iconBg: 'from-emerald-400 to-cyan-500',
  },
  {
    icon: ShieldCheck,
    title: 'Security Audit & Explainable ML',
    desc: 'Detects injection/credential risks and scores file defect risk with transparent feature attributions.',
    iconBg: 'from-pink-500 to-indigo-500',
  },
];

export function LandingPage() {
  const { theme, toggleTheme } = useAppStore();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('commits');
  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeTab) ?? SHOWCASE_TABS[0];

  return (
    <div className="relative min-h-screen w-full overflow-x-clip text-primary">
      {/* Atmospheric Luminous Rings matching uploaded glass reference */}
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.04, 1], opacity: [0.55, 0.85, 0.55] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed -top-32 left-1/2 h-[640px] w-[640px] -translate-x-1/2 rounded-full border-[36px] border-sky-400/20 blur-2xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, 24, -14, 0], y: [0, 18, -12, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed -left-24 top-40 h-[420px] w-[420px] rounded-full bg-violet-500/20 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, -24, 14, 0], y: [0, -14, 16, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed -right-24 bottom-20 h-[440px] w-[440px] rounded-full bg-sky-400/20 blur-3xl"
      />

      <header className="sticky top-0 z-30 w-full border-b border-subtle bg-surface/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-6 sm:px-10 lg:px-14">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="REPOINTEL AI" className="h-8 w-8 drop-shadow-[0_0_14px_rgba(56,189,248,0.45)]" />
            <span className="text-base font-bold tracking-tight">REPOINTEL AI</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Toggle theme"
              onClick={toggleTheme}
              className="rounded-full border border-subtle bg-elevated p-2 text-secondary transition-colors hover:border-strong hover:text-accent"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/login" className="text-sm font-medium text-secondary hover:text-primary">
              Sign in
            </Link>
            <Link to="/register">
              <Button size="sm">Create workspace</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-[1440px] space-y-20 px-6 py-8 sm:px-10 lg:px-14">
        {/* Hero Glass Tablet Frame */}
        <section className="glass-panel relative overflow-hidden rounded-[32px] p-6 sm:p-10 lg:p-12">
          <div className="grid min-h-[calc(100vh-11rem)] items-center gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6 lg:col-span-6"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-strong bg-elevated px-3.5 py-1.5 text-xs font-medium text-secondary backdrop-blur-md">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-400" />
                </span>
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Code-aware RAG, Tree-sitter AST, and explainable risk ML
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-5xl sm:leading-[1.1]">
                Understand complex repositories with verified code evidence.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-secondary">
                Connect any GitHub repository to explore commits and contributors, map 3D cross-file
                dependencies, investigate bugs, audit security risks, and get answers grounded in
                real source lines.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link to="/register">
                  <Button size="lg">
                    Connect GitHub repository
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="secondary" size="lg">
                    Sign in to workspace
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2">
                {[
                  { label: 'AST Languages', value: 'Py · TS · JS' },
                  { label: 'Hybrid Search', value: 'Vector + BM25' },
                  { label: 'Line Grounding', value: '100% Cited' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-subtle bg-elevated px-3.5 py-2.5 backdrop-blur-md"
                  >
                    <div className="text-[11px] font-medium text-secondary">{stat.label}</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-accent">{stat.value}</div>
                  </div>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="relative lg:col-span-6"
            >
              <RepoTopologySphere3D
                heightClass="h-[440px] lg:h-[500px]"
                caption="GitHub Repository · 3D Branch, Commit & Dependency Constellation"
              />
            </motion.div>
          </div>
        </section>

        {/* Interactive Frosted Glass Showcase */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-primary">
                See what happens the moment you connect a repository
              </h2>
              <p className="mt-1 text-xs text-secondary">
                Explore live GitHub commits, citation-verified Q&A, and risk diagnostics in one place.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SHOWCASE_TABS.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-all ${
                      isActive
                        ? 'glass-pill-cta border-white/40'
                        : 'border-subtle bg-elevated text-secondary hover:border-strong hover:text-primary'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Card className="relative overflow-hidden border-strong p-6">
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${currentTab.accentClass} opacity-65`}
            />
            <div className="relative grid gap-6 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-5">
                <Badge tone="accent">{currentTab.label}</Badge>
                <h3 className="text-lg font-semibold text-primary">{currentTab.title}</h3>
                <p className="text-xs leading-relaxed text-secondary">{currentTab.subtitle}</p>
                <div className="pt-2">
                  <Link to="/register">
                    <Button size="sm">
                      Try with your GitHub repo
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {activeTab === 'commits' && (
                      <div className="space-y-2.5 rounded-2xl border border-subtle bg-elevated p-4 font-mono text-xs backdrop-blur-md">
                        <div className="flex items-center justify-between border-b border-subtle pb-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                            <GitBranch className="h-3.5 w-3.5 text-accent" />
                            tiangolo/fastapi · main
                          </span>
                          <Badge tone="signal">30 commits synced</Badge>
                        </div>
                        {[
                          { sha: '9f4a21c', msg: 'Fix OpenAPI schema validation for union deps', author: 'tiangolo', churn: '+42 / -11', fix: true },
                          { sha: '4d82e0b', msg: 'Add async lifespan dependency teardown tests', author: 'contrib', churn: '+68 / -9', fix: false },
                          { sha: '1c77f90', msg: 'Refine Form/File upload boundary checks', author: 'maint', churn: '+27 / -6', fix: true },
                        ].map((c) => (
                          <div key={c.sha} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-white/[0.06] px-3 py-2">
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium text-primary">{c.msg}</div>
                              <div className="text-[11px] text-secondary">{c.author} · {c.sha}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              {c.fix && <Badge tone="warn">bug-fix</Badge>}
                              <span className="text-signal">{c.churn}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeTab === 'assistant' && (
                      <div className="space-y-3 rounded-2xl border border-subtle bg-elevated p-4 text-xs backdrop-blur-md">
                        <div className="flex items-center justify-between border-b border-subtle pb-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                            <Bot className="h-3.5 w-3.5 text-accent" />
                            Where is JWT session verification handled?
                          </span>
                          <Badge tone="signal">
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </Badge>
                        </div>
                        <div className="space-y-2 rounded-xl border border-subtle bg-white/[0.06] p-3 font-mono text-[11px]">
                          <div className="font-semibold text-accent">app/api/dependencies.py:L24-L48</div>
                          <div className="text-secondary">
                            decode_access_token(token) validates signature + checks active session row in MongoDB.
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === 'security' && (
                      <div className="space-y-2.5 rounded-2xl border border-subtle bg-elevated p-4 text-xs backdrop-blur-md">
                        <div className="flex items-center justify-between border-b border-subtle pb-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                            <ShieldAlert className="h-3.5 w-3.5 text-danger" />
                            Static CWE Audit & ML Defect Risk
                          </span>
                          <Badge tone="warn">Ensemble Active</Badge>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="rounded-xl border border-danger/35 bg-danger/10 p-3">
                            <div className="font-mono font-semibold text-danger">HIGH RISK · 78.4%</div>
                            <div className="mt-1 text-secondary">app/ingestion/pipeline.py (high churn + complexity)</div>
                          </div>
                          <div className="rounded-xl border border-signal/35 bg-signal/10 p-3">
                            <div className="font-mono font-semibold text-signal">LOW RISK · 14.2%</div>
                            <div className="mt-1 text-secondary">app/schemas/repository.py (pure validation)</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </Card>
        </section>

        {/* Interactive Pipeline Matrix */}
        <section className="space-y-6">
          <div>
            <h2 className="text-xl font-semibold text-primary">
              How the RAG & verification pipeline works
            </h2>
            <p className="mt-1 text-xs text-secondary">
              Inspect each deterministic stage from repository ingestion to citation validation.
            </p>
          </div>
          <CodeSliceMatrix />
        </section>

        {/* AI Services 3x2 Luminous Glass Grid */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-primary">AI Intelligence Services</h2>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-accent">
              <Workflow className="h-3.5 w-3.5" />
              End-to-end codebase suite
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.4, delay: idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Card className="group flex h-full items-start justify-between gap-3 transition-all hover:-translate-y-0.5 hover:border-strong">
                    <div className="space-y-2.5">
                      <motion.div
                        whileHover={{ rotate: [0, -6, 6, 0], scale: 1.08 }}
                        transition={{ duration: 0.35 }}
                        className={`inline-flex rounded-xl bg-gradient-to-br ${item.iconBg} p-2.5 text-white shadow-[0_6px_18px_rgba(99,102,241,0.4)]`}
                      >
                        <Icon className="h-4 w-4" />
                      </motion.div>
                      <h3 className="text-sm font-semibold text-primary">{item.title}</h3>
                      <p className="text-xs leading-relaxed text-secondary">{item.desc}</p>
                    </div>
                    <Link
                      to="/register"
                      aria-label={`Explore ${item.title}`}
                      className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-subtle bg-elevated text-secondary transition-colors group-hover:border-accent group-hover:text-accent"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Bottom Glass CTA Banner */}
        <Card className="border-strong bg-gradient-to-r from-purple-500/15 via-surface to-sky-400/15 p-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-primary">
                Ready to inspect your GitHub repositories in 3D & verified AI?
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-secondary">
                Create a workspace, paste any GitHub URL, and immediately browse commits, architecture graphs, and grounded code answers.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/register">
                <Button size="lg">
                  Get started free
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  Sign in
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </main>

      <footer className="border-t border-subtle bg-surface/60 py-8 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center justify-between gap-4 px-6 text-xs text-secondary sm:flex-row sm:px-10 lg:px-14">
          <span>REPOINTEL AI — GitHub Repository Intelligence Platform</span>
          <span>FastAPI · MongoDB Atlas · Tree-sitter · LangGraph · Scikit-learn · Three.js</span>
        </div>
      </footer>
    </div>
  );
}
