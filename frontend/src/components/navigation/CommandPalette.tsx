import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, FolderGit2, Bot, Code2, ShieldAlert, Activity, GitCommitHorizontal } from 'lucide-react';

import { useAppStore } from '@/stores/app-store';
import type { Repository } from '@/types/api';

const QUICK_ROUTES = [
  { label: 'Overview dashboard', path: '/app/overview', icon: Activity },
  { label: 'Repositories & indexing', path: '/app/repositories', icon: FolderGit2 },
  { label: 'Commits & change history', path: '/app/commits', icon: GitCommitHorizontal },
  { label: 'AI Assistant workspace', path: '/app/assistant', icon: Bot },
  { label: 'Code Explorer', path: '/app/code-explorer', icon: Code2 },
  { label: 'Security Analysis', path: '/app/security', icon: ShieldAlert },
];

export function CommandPalette({ repositories }: { repositories: Repository[] }) {
  const { commandPaletteOpen, setCommandPaletteOpen, setActiveRepoId } = useAppStore();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (!commandPaletteOpen) setQuery('');
  }, [commandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  const q = query.trim().toLowerCase();
  const filteredRoutes = QUICK_ROUTES.filter((r) => !q || r.label.toLowerCase().includes(q));
  const filteredRepos = repositories.filter((r) => !q || r.full_name.toLowerCase().includes(q));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/35 px-4 pt-24 backdrop-blur-[2px]"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-subtle px-4 py-3">
          <Search className="h-4 w-4 text-secondary" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace page or switch repository..."
            className="w-full bg-transparent text-sm text-primary placeholder:text-muted focus:outline-none"
          />
          <kbd className="rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-secondary">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filteredRoutes.length > 0 && (
            <div className="mb-2">
              <div className="px-2 py-1 text-xs font-medium text-muted">Navigation</div>
              {filteredRoutes.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => {
                      navigate(item.path);
                      setCommandPaletteOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-primary hover:bg-elevated"
                  >
                    <Icon className="h-4 w-4 text-secondary" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {filteredRepos.length > 0 && (
            <div>
              <div className="px-2 py-1 text-xs font-medium text-muted">Switch repository</div>
              {filteredRepos.map((repo) => (
                <button
                  key={repo.id}
                  type="button"
                  onClick={() => {
                    setActiveRepoId(repo.id);
                    setCommandPaletteOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm text-primary hover:bg-elevated"
                >
                  <span className="font-mono text-xs">{repo.full_name}</span>
                  <span className="text-xs text-secondary">{repo.active_branch}</span>
                </button>
              ))}
            </div>
          )}

          {filteredRoutes.length === 0 && filteredRepos.length === 0 && (
            <div className="py-6 text-center text-xs text-muted">No matching commands</div>
          )}
        </div>
      </div>
    </div>
  );
}
