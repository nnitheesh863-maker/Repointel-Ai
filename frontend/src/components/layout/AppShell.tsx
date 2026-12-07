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
  { to: '/app/architecture', label: 'Architecture Intelligence', icon: Network },
  { to: '/app/bug-investigation', label: 'Bug Investigation', icon: Bug },
  { to: '/app/dependencies', label: 'Dependency Analysis', icon: Workflow },
  { to: '/app/pull-requests', label: 'Pull Request Intelligence', icon: GitPullRequest },
  { to: '/app/security', label: 'Security Analysis', icon: ShieldAlert },
  { to: '/app/risk-analytics', label: 'Risk Analytics', icon: BarChart3 },
  { to: '/app/evaluation', label: 'Evaluation Center', icon: FlaskConical },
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

  const { data: repos = [] } = useQuery({
    queryKey: ['repositories'],
    queryFn: repointelApi.repositories.list,
  });

  useEffect(() => {
    if (repos.length > 0 && (!activeRepoId || !repos.some((r) => r.id === activeRepoId))) {
      setActiveRepoId(repos[0].id);
    }
  }, [repos, activeRepoId, setActiveRepoId]);

  const activeRepo = repos.find((r) => r.id === activeRepoId) ?? null;

  const { data: repoDetail } = useQuery({
    queryKey: ['repository', activeRepoId],
    queryFn: () => repointelApi.repositories.get(activeRepoId!),
    enabled: Boolean(activeRepoId),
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
    <div className="flex min-h-screen bg-canvas text-primary">
      <CommandPalette repositories={repos} />

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-subtle bg-surface transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-subtle px-4">
          <button
            type="button"
            onClick={() => navigate('/app/overview')}
            className="flex items-center gap-2.5 text-left"
          >
            <img src="/logo.svg" alt="REPOINTEL AI" className="h-7 w-7" />
            <span className="text-sm font-bold tracking-tight text-primary">REPOINTEL AI</span>
          </button>
          <button
            type="button"
            className="rounded p-1 text-secondary hover:bg-elevated lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-accent-soft text-accent'
                      : 'text-secondary hover:bg-elevated hover:text-primary'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-subtle p-3">
          <div className="flex items-center justify-between rounded-md bg-elevated px-3 py-2">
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
              className="rounded p-1.5 text-secondary hover:bg-surface hover:text-danger"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-subtle bg-surface/95 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded p-1.5 text-secondary hover:bg-elevated lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Current Repository Selector */}
            <div className="flex items-center gap-2">
              <FolderGit2 className="hidden h-4 w-4 text-secondary sm:block" />
              <select
                aria-label="Active repository"
                value={activeRepoId ?? ''}
                onChange={(e) => setActiveRepoId(e.target.value ? Number(e.target.value) : null)}
                className="max-w-[200px] truncate rounded-md border border-subtle bg-canvas px-2.5 py-1.5 font-mono text-xs text-primary focus:border-accent focus:outline-none"
              >
                {repos.length === 0 ? (
                  <option value="">No repository connected</option>
                ) : (
                  repos.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.full_name}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Branch Selector */}
            {activeRepo && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <GitBranch className="h-3.5 w-3.5 text-secondary" />
                <select
                  aria-label="Active branch"
                  value={activeRepo.active_branch}
                  onChange={(e) =>
                    branchMutation.mutate({ id: activeRepo.id, branch: e.target.value })
                  }
                  className="rounded-md border border-subtle bg-canvas px-2 py-1.5 font-mono text-xs text-secondary focus:border-accent focus:outline-none"
                >
                  {branches.length > 0 ? (
                    branches.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))
                  ) : (
                    <option value={activeRepo.active_branch}>{activeRepo.active_branch}</option>
                  )}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden items-center gap-2 rounded-md border border-subtle bg-canvas px-3 py-1.5 text-xs text-secondary hover:border-strong hover:text-primary md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search & commands</span>
              <kbd className="rounded border border-subtle bg-elevated px-1 font-mono text-[10px]">
                Ctrl K
              </kbd>
            </button>

            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                className="rounded-md border border-subtle bg-canvas p-1.5 text-secondary hover:text-primary"
              >
                <Bell className="h-4 w-4" />
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-lg border border-strong bg-surface p-3 shadow-xl">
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
              aria-label="Toggle theme"
              onClick={toggleTheme}
              className="rounded-md border border-subtle bg-canvas p-1.5 text-secondary hover:text-primary"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
