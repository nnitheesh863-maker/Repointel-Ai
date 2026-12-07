import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Bot, Code2, FileCode, Search } from 'lucide-react';

import { Badge, Button, Card, EmptyState, Input } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function CodeExplorerPage() {
  const { activeRepoId } = useAppStore();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  const { data: files = [] } = useQuery({
    queryKey: ['repo-files', activeRepoId, search],
    queryFn: () => repointelApi.code.files(activeRepoId!, search || undefined),
    enabled: Boolean(activeRepoId),
  });

  const currentPath = selectedPath ?? files[0]?.path ?? null;

  const { data: fileDetail } = useQuery({
    queryKey: ['repo-file-detail', activeRepoId, currentPath],
    queryFn: () => repointelApi.code.fileContent(activeRepoId!, currentPath!),
    enabled: Boolean(activeRepoId && currentPath),
  });

  const { data: symbols = [] } = useQuery({
    queryKey: ['repo-symbols', activeRepoId],
    queryFn: () => repointelApi.code.symbols(activeRepoId!),
    enabled: Boolean(activeRepoId),
  });

  const { data: edges = [] } = useQuery({
    queryKey: ['repo-file-deps', activeRepoId, currentPath],
    queryFn: () => repointelApi.code.dependencies(activeRepoId!, currentPath!),
    enabled: Boolean(activeRepoId && currentPath),
  });

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<Code2 className="h-6 w-6" />}
        title="No repository selected"
        description="Select an indexed repository to browse files, Tree-sitter symbols, and import dependencies."
      />
    );
  }

  const fileSymbols = symbols.filter((s) => s.file_path === currentPath);
  const codeLines = fileDetail ? fileDetail.content.split(/\r?\n/) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* File List */}
      <Card className="flex h-[calc(100vh-8.5rem)] flex-col p-3 lg:col-span-3">
        <div className="relative mb-3">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter files..."
            className="pl-8 text-xs"
          />
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto">
          {files.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedPath(f.path)}
              className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left font-mono text-xs ${
                f.path === currentPath
                  ? 'bg-accent-soft text-accent'
                  : 'text-secondary hover:bg-elevated hover:text-primary'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <FileCode className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{f.path}</span>
              </span>
            </button>
          ))}
        </div>
      </Card>

      {/* Source Viewer */}
      <Card className="flex h-[calc(100vh-8.5rem)] flex-col p-0 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-4 py-2.5">
          <div className="font-mono text-xs font-medium text-primary">
            {currentPath ?? 'Select a file'}
          </div>
          {fileDetail && (
            <div className="flex items-center gap-2">
              <Badge tone="neutral">{fileDetail.language}</Badge>
              <Badge tone="accent">complexity {fileDetail.complexity_score}</Badge>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  navigate(
                    `/app/assistant?prompt=${encodeURIComponent(
                      `Explain what ${currentPath} does, its key functions/classes, and how it connects to the codebase.`,
                    )}`,
                  )
                }
              >
                <Bot className="h-3.5 w-3.5" />
                Ask AI
              </Button>
            </div>
          )}
        </div>
        <div className="flex-1 overflow-auto bg-canvas p-3 font-mono text-xs">
          {fileDetail ? (
            <table className="w-full border-collapse">
              <tbody>
                {codeLines.map((ln, idx) => (
                  <tr key={idx} className="hover:bg-elevated/60">
                    <td className="w-12 select-none pr-3 text-right text-muted">{idx + 1}</td>
                    <td className="whitespace-pre text-primary">{ln}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-4 text-secondary">Index the repository to view source code.</p>
          )}
        </div>
      </Card>

      {/* Symbols & Dependencies */}
      <Card className="flex h-[calc(100vh-8.5rem)] flex-col space-y-4 overflow-y-auto p-3 lg:col-span-3">
        <div>
          <h3 className="mb-2 text-xs font-semibold text-primary">
            Symbols in file ({fileSymbols.length})
          </h3>
          {fileSymbols.length === 0 ? (
            <p className="text-xs text-muted">No extracted functions/classes in this file.</p>
          ) : (
            <div className="space-y-1.5">
              {fileSymbols.map((sym) => (
                <div key={sym.id} className="rounded border border-subtle bg-canvas p-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-primary">{sym.name}</span>
                    <Badge tone="neutral">{sym.kind}</Badge>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-muted">
                    L{sym.start_line}-L{sym.end_line} · complexity {sym.complexity}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-xs font-semibold text-primary">
            Imports & dependencies ({edges.length})
          </h3>
          {edges.length === 0 ? (
            <p className="text-xs text-muted">No dependency edges linked to this file.</p>
          ) : (
            <div className="space-y-1.5">
              {edges.map((edge) => (
                <button
                  key={edge.id}
                  type="button"
                  disabled={!edge.target_file_path}
                  onClick={() => {
                    if (edge.target_file_path) {
                      setSelectedPath(
                        edge.target_file_path === currentPath
                          ? edge.source_file_path
                          : edge.target_file_path,
                      );
                    }
                  }}
                  className="w-full rounded border border-subtle bg-canvas p-2 text-left font-mono text-[11px] hover:border-strong disabled:opacity-70"
                >
                  <div className="truncate text-primary">{edge.target_path_or_module}</div>
                  <div className="text-[10px] text-secondary">
                    {edge.source_file_path === currentPath ? 'imports ->' : `imported by ${edge.source_file_path}`}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
