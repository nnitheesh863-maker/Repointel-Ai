import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Bug,
  Code2,
  FlaskConical,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Network,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Workflow,
  X,
} from 'lucide-react';

import { CommandPalette } from '@/components/navigation/CommandPalette';
import { Badge } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

const NAV_ITEMS = [
  { to: '/app/overview', label: 'Overview', icon: Activity },
  { to: '/app/repositories', label: 'Repositories', icon: FolderGit2 },
  { to: '/app/commits', label: 'Commits & History', icon: GitCommitHorizontal },
  { to: '/app/assistant', label: 'AI Assistant', icon: Bot },
  { to: '/app/code-explorer', label: 'Code Explorer', icon: Code2 },
  { to: '/app/architecture', label: 'Architecture', icon: Network },
  { to: '/app/bug-investigation', label: 'Bug Investigation', icon: Bug },
  { to: '/app/dependencies', label: 'Dependencies', icon: Workflow },
  { to: '/app/pull-requests', label: 'Pull Requests', icon: GitPullRequest },
  { to: '/app/security', label: 'Security', icon: ShieldAlert },
  { to: '/app/risk-analytics', label: 'Risk Analytics', icon: BarChart3 },
  { to: '/app/evaluation', label: 'Evaluation', icon: FlaskConical },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const {
    user,
    theme,
    toggleTheme,
    activeRepoId,
    setActiveRepoId,
    setCommandPaletteOpen,
    logout,
  } = useAppStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: repos = [], isSuccess: reposLoaded } = useQuery({
    queryKey: ['repositories'],
    queryFn: repointelApi.repositories.list,
  });

  useEffect(() => {
    if (!reposLoaded) return;
    if (repos.length === 0) {
      if (activeRepoId !== null) setActiveRepoId(null);
      return;
    }
    if (!activeRepoId || !repos.some((r) => r.id === activeRepoId)) {
      setActiveRepoId(repos[0].id);
    }
  }, [reposLoaded, repos, activeRepoId, setActiveRepoId]);

  const activeRepo = repos.find((r) => r.id === activeRepoId) ?? null;

  const { data: repoDetail } = useQuery({
    queryKey: ['repository', activeRepoId],
    queryFn: () => repointelApi.repositories.get(activeRepoId!),
    enabled: Boolean(activeRepo),
  });

  const branchMutation = useMutation({
    mutationFn: ({ id, branch }: { id: number; branch: string }) =>
      repointelApi.repositories.switchBranch(id, branch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['repository', activeRepoId] });
    },
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const branches = repoDetail?.branches ?? [];

  return (
    <div className="relative min-h-screen w-full overflow-x-clip p-0 text-primary lg:p-4">
      {/* Luminous atmospheric glass halos behind workspace frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 top-12 h-96 w-96 rounded-full border-[28px] border-sky-400/15 blur-xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-24 bottom-8 h-[420px] w-[420px] rounded-full border-[32px] border-purple-500/15 blur-2xl"
      />

      <CommandPalette repositories={repos} />

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Frosted Glass Tablet Frame */}
      <div className="glass-panel relative mx-auto flex min-h-screen max-w-[1480px] overflow-hidden lg:min-h-[calc(100vh-2rem)] lg:rounded-[28px]">
        {/* Left Floating Glass Icon Rail */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-subtle bg-surface/90 p-3 backdrop-blur-2xl transition-transform lg:static lg:m-3 lg:w-56 lg:translate-x-0 lg:rounded-[24px] lg:border lg:bg-elevated/45 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-12 items-center justify-between px-2">
            <button
              type="button"
              onClick={() => navigate('/app/overview')}
              className="flex items-center gap-2.5 text-left"
            >
              <img src="/logo.svg" alt="REPOINTEL AI" className="h-7 w-7 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" />
              <span className="text-sm font-bold tracking-tight text-primary">REPOINTEL AI</span>
            </button>
            <button
              type="button"
              className="rounded-full p-1 text-secondary hover:bg-elevated lg:hidden"
              onClick={() => setSidebarOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="mt-2 flex-1 space-y-1 overflow-y-auto pr-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `group flex items-center gap-2.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-all ${
                      isActive
                        ? 'border border-accent/35 bg-accent-soft text-primary shadow-[0_6px_18px_rgba(99,102,241,0.18)]'
                        : 'text-secondary hover:bg-elevated/60 hover:text-primary'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`inline-flex shrink-0 items-center justify-center rounded-full p-1.5 transition-all ${
                          isActive
                            ? 'glow-icon-solid'
                            : 'text-secondary group-hover:bg-accent-soft group-hover:text-accent'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-3 border-t border-subtle pt-3">
            <div className="glass-subcard flex items-center justify-between rounded-2xl px-3 py-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-primary">
                  {user?.full_name ?? 'Developer'}
                </div>
                <div className="truncate text-[11px] text-secondary">{user?.email}</div>
              </div>
              <button
                type="button"
                title="Sign out"
                onClick={handleLogout}
                className="rounded-full p-1.5 text-secondary hover:bg-danger/15 hover:text-danger"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Right Main Content Surface */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Frosted Glass Search & Controls Bar */}
          <header className="sticky top-0 z-20 flex h-16 flex-wrap items-center justify-between gap-3 border-b border-subtle bg-surface/55 px-4 backdrop-blur-xl lg:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-full border border-subtle bg-elevated p-2 text-secondary hover:text-primary lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Search anything pill (matching reference screenshot) */}
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="hidden min-w-[230px] items-center justify-between gap-3 rounded-full border border-subtle bg-elevated/80 px-4 py-1.5 text-xs text-secondary backdrop-blur-md transition-colors hover:border-strong hover:text-primary md:inline-flex"
              >
                <span className="inline-flex items-center gap-2">
                  <Search className="h-3.5 w-3.5 text-accent" />
                  <span>Search anything...</span>
                </span>
                <kbd className="rounded-full border border-subtle bg-surface/80 px-2 py-0.5 font-mono text-[10px]">
                  Ctrl K
                </kbd>
              </button>

              {/* Repository & Branch Pill Selectors */}
              <div className="flex items-center gap-2">
                <FolderGit2 className="hidden h-4 w-4 text-accent sm:block" />
                <select
                  aria-label="Active repository"
                  value={activeRepoId ?? ''}
                  onChange={(e) => setActiveRepoId(e.target.value ? Number(e.target.value) : null)}
                  className="max-w-[190px] truncate rounded-full border border-subtle bg-elevated/80 px-3 py-1.5 font-mono text-xs text-primary backdrop-blur-md focus:border-accent focus:outline-none"
                >
                  {repos.length === 0 ? (
                    <option value="" className="bg-[#142648] text-white">No repository connected</option>
                  ) : (
                    repos.map((r) => (
                      <option key={r.id} value={r.id} className="bg-[#142648] text-white">
                        {r.full_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {activeRepo && (
                <div className="hidden items-center gap-1.5 sm:flex">
                  <GitBranch className="h-3.5 w-3.5 text-secondary" />
                  <select
                    aria-label="Active branch"
                    value={activeRepo.active_branch}
                    onChange={(e) =>
                      branchMutation.mutate({ id: activeRepo.id, branch: e.target.value })
                    }
                    className="rounded-full border border-subtle bg-elevated/80 px-3 py-1.5 font-mono text-xs text-secondary backdrop-blur-md focus:border-accent focus:outline-none"
                  >
                    {branches.length > 0 ? (
                      branches.map((b) => (
                        <option key={b.id} value={b.name} className="bg-[#142648] text-white">
                          {b.name}
                        </option>
                      ))
                    ) : (
                      <option value={activeRepo.active_branch} className="bg-[#142648] text-white">
                        {activeRepo.active_branch}
                      </option>
                    )}
                  </select>
                </div>
              )}
            </div>

            {/* Top-Right Circular Glass Icons + Glowing Orb Avatar */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  onClick={() => setNotificationsOpen((prev) => !prev)}
                  className="rounded-full border border-subtle bg-elevated/80 p-2 text-secondary backdrop-blur-md transition-colors hover:border-strong hover:text-primary"
                >
                  <Bell className="h-4 w-4" />
                </button>
                {notificationsOpen && (
                  <div className="glass-panel absolute right-0 mt-2 w-72 rounded-2xl p-3.5 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                      <span>Repository status</span>
                      <Badge tone={activeRepo?.index_status === 'completed' ? 'signal' : 'neutral'}>
                        {activeRepo?.index_status ?? 'idle'}
                      </Badge>
                    </div>
                    <p className="text-xs text-secondary">
                      {activeRepo
                        ? `${activeRepo.full_name}: ${activeRepo.total_files} files, ${activeRepo.total_chunks} code chunks indexed.`
                        : 'Connect a repository to begin indexing.'}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-label="Command launcher"
                onClick={() => setCommandPaletteOpen(true)}
                className="rounded-full border border-subtle bg-elevated/80 p-2 text-secondary backdrop-blur-md transition-colors hover:border-strong hover:text-primary"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label="Toggle theme"
                onClick={toggleTheme}
                className="rounded-full border border-subtle bg-elevated/80 p-2 text-secondary backdrop-blur-md transition-colors hover:border-strong hover:text-primary"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => navigate('/app/settings')}
                title={user?.full_name ?? 'Workspace settings'}
                className="glow-icon-solid flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold"
              >
                {(user?.full_name?.[0] ?? 'R').toUpperCase()}
              </button>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto p-4 lg:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
