import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, FileCode2, Plus, Send, Square, Trash2 } from 'lucide-react';

import { MarkdownRenderer } from '@/components/common/MarkdownRenderer';
import { Badge, Button, Card, EmptyState, Input } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { streamAssistantChat } from '@/services/streaming-client';
import { useAppStore } from '@/stores/app-store';
import type { ChatMessage, RetrievedSource } from '@/types/api';

const SUGGESTED_PROMPTS = [
  'Explain the complete architecture of this project.',
  'Where is user authentication implemented?',
  'How does the frontend communicate with the backend?',
  'Identify possible security vulnerabilities.',
];

export function AssistantPage() {
  const { activeRepoId } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [question, setQuestion] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingSources, setStreamingSources] = useState<RetrievedSource[]>([]);
  const [streamingStage, setStreamingStage] = useState<string | null>(null);
  const [selectedSources, setSelectedSources] = useState<RetrievedSource[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const handledPromptRef = useRef<string | null>(null);

  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations', activeRepoId],
    queryFn: () => repointelApi.assistant.conversations(activeRepoId!),
    enabled: Boolean(activeRepoId),
  });

  const { data: activeConversation } = useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => repointelApi.assistant.getConversation(conversationId!),
    enabled: Boolean(conversationId),
  });

  useEffect(() => {
    setConversationId(null);
    setSelectedSources([]);
  }, [activeRepoId]);

  useEffect(() => {
    const msgs = activeConversation?.messages ?? [];
    const lastAssistant = [...msgs].reverse().find((m) => m.role === 'assistant');
    if (lastAssistant) {
      setSelectedSources(lastAssistant.retrieved_sources);
    }
  }, [activeConversation]);

  useEffect(() => {
    const promptParam = searchParams.get('prompt')?.trim();
    if (!promptParam || !activeRepoId || isStreaming) return;
    if (handledPromptRef.current === promptParam) return;
    handledPromptRef.current = promptParam;
    setSearchParams({}, { replace: true });
    void handleSend(promptParam);
  }, [searchParams, activeRepoId, isStreaming, setSearchParams]);

  const handleSend = async (promptText?: string) => {
    const queryText = (promptText ?? question).trim();
    if (!activeRepoId || !queryText || isStreaming) return;

    setErrorMsg(null);
    if (!promptText) setQuestion('');
    setIsStreaming(true);
    setStreamingContent('');
    setStreamingSources([]);
    setStreamingStage('Initializing LangGraph workflow...');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamAssistantChat(
        {
          repository_id: activeRepoId,
          question: queryText,
          conversation_id: conversationId,
        },
        {
          onStatus: (stage) => setStreamingStage(stage.replace(/_/g, ' ')),
          onMetadata: (meta) => {
            setConversationId(meta.conversation_id);
            setStreamingSources(meta.sources);
            setSelectedSources(meta.sources);
            setStreamingStage(null);
          },
          onToken: (delta) => setStreamingContent((prev) => prev + delta),
          onDone: (done) => {
            setConversationId(done.conversation_id);
            void queryClient.invalidateQueries({ queryKey: ['conversations', activeRepoId] });
            void queryClient.invalidateQueries({ queryKey: ['conversation', done.conversation_id] });
          },
          onError: (err) => setErrorMsg(err.message),
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setErrorMsg((err as Error).message);
      }
    } finally {
      setIsStreaming(false);
      setStreamingStage(null);
      setStreamingContent('');
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingStage(null);
  };

  const handleClear = async () => {
    if (conversationId) {
      await repointelApi.assistant.deleteConversation(conversationId);
      setConversationId(null);
      setSelectedSources([]);
      void queryClient.invalidateQueries({ queryKey: ['conversations', activeRepoId] });
    }
  };

  if (!activeRepoId) {
    return (
      <EmptyState
        icon={<Bot className="h-6 w-6" />}
        title="Select a repository first"
        description="Choose or connect an indexed repository in the top bar to start asking evidence-backed engineering questions."
      />
    );
  }

  const messages: ChatMessage[] = activeConversation?.messages ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Conversation History */}
      <Card className="flex h-[calc(100vh-8.5rem)] flex-col p-3 lg:col-span-3">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-primary">Conversations</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setConversationId(null);
              setSelectedSources([]);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </Button>
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto">
          {conversations.length === 0 ? (
            <p className="p-2 text-xs text-muted">No conversations yet for this repository.</p>
          ) : (
            conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => setConversationId(conv.id)}
                className={`w-full rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                  conv.id === conversationId
                    ? 'border-accent bg-accent-soft text-primary'
                    : 'border-subtle bg-canvas text-secondary hover:text-primary'
                }`}
              >
                <div className="truncate font-medium">{conv.title}</div>
                <div className="mt-0.5 font-mono text-[10px] text-muted">{conv.branch}</div>
              </button>
            ))
          )}
        </div>
      </Card>

      {/* Main Chat Workspace */}
      <Card className="flex h-[calc(100vh-8.5rem)] flex-col p-0 lg:col-span-6">
        <div className="flex items-center justify-between border-b border-subtle px-4 py-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-accent" />
            <span className="text-sm font-semibold text-primary">Repository Intelligence Assistant</span>
          </div>
          {conversationId && (
            <Button size="sm" variant="ghost" onClick={handleClear}>
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && !isStreaming && (
            <div className="space-y-4 py-6">
              <div className="text-center">
                <h3 className="text-sm font-semibold text-primary">
                  Ask anything about the indexed codebase
                </h3>
                <p className="mt-1 text-xs text-secondary">
                  Hybrid vector + BM25 + AST symbol retrieval with strict file & line verification.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void handleSend(p)}
                    className="rounded-md border border-subtle bg-canvas p-3 text-left text-xs text-secondary hover:border-accent hover:text-primary"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-lg border p-3.5 ${
                msg.role === 'user'
                  ? 'ml-8 border-accent/30 bg-accent-soft/40'
                  : 'border-subtle bg-canvas'
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-primary">
                  {msg.role === 'user' ? 'You' : 'REPOINTEL AI'}
                </span>
                {msg.role === 'assistant' && (
                  <div className="flex items-center gap-1.5">
                    {msg.intent && <Badge tone="neutral">{msg.intent}</Badge>}
                    {msg.confidence_label && (
                      <Badge tone={msg.confidence_label === 'verified' ? 'signal' : 'warn'}>
                        {msg.confidence_label}
                      </Badge>
                    )}
                    {msg.retrieved_sources.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedSources(msg.retrieved_sources)}
                        className="font-mono text-[11px] text-accent hover:underline"
                      >
                        {msg.retrieved_sources.length} sources
                      </button>
                    )}
                  </div>
                )}
              </div>
              {msg.role === 'user' ? (
                <p className="text-sm text-primary">{msg.content}</p>
              ) : (
                <MarkdownRenderer content={msg.content} />
              )}
            </div>
          ))}

          {isStreaming && (
            <div className="rounded-lg border border-accent/40 bg-canvas p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-accent">REPOINTEL AI (streaming)</span>
                {streamingStage && <Badge tone="accent">{streamingStage}</Badge>}
              </div>
              {streamingContent ? (
                <MarkdownRenderer content={streamingContent} />
              ) : (
                <p className="text-xs text-secondary">Running hybrid retrieval & citation check...</p>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-md border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
              {errorMsg}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-center gap-2 border-t border-subtle p-3"
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about architecture, auth flows, dependencies, or a bug..."
            disabled={isStreaming}
          />
          {isStreaming ? (
            <Button type="button" variant="danger" onClick={handleStop}>
              <Square className="h-3.5 w-3.5" />
              Stop
            </Button>
          ) : (
            <Button type="submit" disabled={!question.trim()}>
              <Send className="h-3.5 w-3.5" />
              Ask
            </Button>
          )}
        </form>
      </Card>

      {/* Source Evidence Panel */}
      <Card className="flex h-[calc(100vh-8.5rem)] flex-col p-3 lg:col-span-3">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-primary">Retrieval evidence</span>
          <Badge tone="neutral">{(streamingSources.length ? streamingSources : selectedSources).length}</Badge>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto">
          {(streamingSources.length ? streamingSources : selectedSources).length === 0 ? (
            <p className="text-xs text-muted">
              Retrieved file chunks, rerank scores, and exact line ranges appear here for every answer.
            </p>
          ) : (
            (streamingSources.length ? streamingSources : selectedSources).map((src, i) => (
              <div key={`${src.file_path}-${src.start_line}-${i}`} className="rounded-md border border-subtle bg-canvas p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-accent break-all">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                    {src.file_path}:L{src.start_line}-L{src.end_line}
                  </div>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge tone="neutral">{src.retrieval_method}</Badge>
                  <Badge tone="signal">score {src.rerank_score.toFixed(2)}</Badge>
                </div>
                <pre className="mt-2 max-h-28 overflow-auto rounded bg-elevated p-2 font-mono text-[11px] text-secondary">
                  {src.snippet}
                </pre>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
