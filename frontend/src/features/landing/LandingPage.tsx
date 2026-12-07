import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Code2,
  GitPullRequest,
  Layers,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';

import { CodeSliceMatrix } from '@/components/graphics/CodeSliceMatrix';
import { RepoTopologySphere3D } from '@/components/graphics/RepoTopologySphere3D';
import { Button, Card } from '@/components/ui/primitives';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-primary">
      <header className="sticky top-0 z-30 border-b border-subtle bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="REPOINTEL AI" className="h-8 w-8" />
            <span className="text-base font-bold tracking-tight">REPOINTEL AI</span>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-medium text-secondary hover:text-primary">
              Sign in
            </Link>
            <Link to="/register">
              <Button size="sm">Create workspace</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-24 px-6 py-16">
        {/* Hero with live interactive 3D topology sphere */}
        <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-subtle bg-surface px-3 py-1 text-xs font-medium text-secondary">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Code-aware RAG, Tree-sitter AST, and explainable risk ML
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-5xl sm:leading-[1.1]">
              Understand complex repositories with verified code evidence.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-secondary">
              Connect any GitHub repository to map 3D cross-file dependencies, investigate production
              bugs, audit security risks, review pull requests, and score change risk with
              explainable machine learning.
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
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <RepoTopologySphere3D
              heightClass="h-[390px]"
              caption="repointel-core · 3D AST & Dependency Constellation (drag cursor to tilt)"
            />
          </motion.div>
        </section>

        {/* Interactive Pipeline Matrix */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold text-primary">
                How the RAG & verification pipeline works
              </h2>
              <p className="mt-1 text-xs text-secondary">
                Inspect each deterministic stage from repository ingestion to citation validation.
              </p>
            </div>
          </div>
          <CodeSliceMatrix />
        </section>

        {/* Capabilities */}
        <section className="space-y-6">
          <h2 className="text-xl font-semibold text-primary">Core intelligence capabilities</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Bot,
                title: 'Evidence-grounded AI Assistant',
                desc: 'Streams answers over SSE with inline file:line citations and a live retrieval evidence inspector.',
              },
              {
                icon: Code2,
                title: 'Code Explorer & Symbols',
                desc: 'Navigate indexed source trees, inspect Tree-sitter extracted functions/classes, and jump straight to AI analysis.',
              },
              {
                icon: Layers,
                title: '3D Architecture & Dependencies',
                desc: 'Maps inbound and outbound module edges in 3D across frontend, API, service, and data layers.',
              },
              {
                icon: GitPullRequest,
                title: 'Pull Request Intelligence',
                desc: 'Flags missing test coverage, structural blast radius, and security regressions in PR diffs.',
              },
              {
                icon: ShieldCheck,
                title: 'Static Security Auditing',
                desc: 'Detects shell injection, unsafe deserialization, SQL string interpolation, and hardcoded credentials.',
              },
              {
                icon: Workflow,
                title: 'Explainable ML Risk Scoring',
                desc: 'Temporal-split Random Forest & Logistic Regression risk scoring with feature-level attributions.',
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.4, delay: idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Card className="h-full space-y-2.5 transition-colors hover:border-strong">
                    <div className="inline-flex rounded-md border border-subtle bg-elevated p-2 text-accent">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-primary">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-secondary">{item.desc}</p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-subtle bg-surface py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-secondary sm:flex-row">
          <span>REPOINTEL AI — GitHub Repository Intelligence Platform</span>
          <span>FastAPI · MongoDB Atlas · Tree-sitter · LangGraph · Scikit-learn · Three.js</span>
        </div>
      </footer>
    </div>
  );
}
