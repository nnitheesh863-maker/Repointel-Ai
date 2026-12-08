import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bot,
  FileCode2,
  History,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';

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

const PROMPT_GRADIENTS = [
  'from-sky-400 to-cyan-500',
  'from-purple-400 to-fuchsia-500',
  'from-emerald-400 to-teal-500',
  'from-pink-400 to-indigo-500',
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

  const { data: aiStatus } = useQuery({
    queryKey: ['assistant-status'],
    queryFn: () => repointelApi.assistant.status(false),
    staleTime: 30_000,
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

  const handleFeedback = async (messageId: number, rating: number) => {
    try {
      await repointelApi.assistant.feedback({ message_id: messageId, rating });
      if (conversationId) {
        void queryClient.invalidateQueries({ queryKey: ['conversation', conversationId] });
      }
    } catch {
      // Ignore transient feedback errors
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
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
            <span className="glow-icon-badge flex h-7 w-7 items-center justify-center rounded-xl">
              <History className="h-3.5 w-3.5" />
            </span>
            Conversations
          </span>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setConversationId(null);
              setSelectedSources([]);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </Button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto">
          {conversations.length === 0 ? (
            <p className="p-2 text-xs text-muted">No conversations yet for this repository.</p>
          ) : (
            conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => setConversationId(conv.id)}
                className={`w-full rounded-xl border px-3 py-2.5 text-left text-xs transition-all backdrop-blur-md ${
                  conv.id === conversationId
                    ? 'border-accent/60 bg-accent-soft text-primary shadow-[0_6px_20px_rgba(56,189,248,0.2)]'
                    : 'glass-subcard text-secondary hover:text-primary'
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
      <Card className="flex h-[calc(100vh-8.5rem)] flex-col overflow-hidden p-0 lg:col-span-6">
        <div className="flex items-center justify-between border-b border-subtle bg-elevated/35 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span className="glow-icon-solid flex h-8 w-8 items-center justify-center rounded-xl">
              <Bot className="h-4 w-4 text-white" />
            </span>
            <div>
              <div className="text-sm font-semibold text-primary">Repository Intelligence Assistant</div>
              <div className="text-[10px] text-secondary">Hybrid Graph + RAG Evidence Engine</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {aiStatus && (
              <Badge tone={aiStatus.healthy ? 'signal' : 'warn'}>
                {aiStatus.healthy ? `${aiStatus.provider} active` : 'local fallback'}
              </Badge>
            )}
            {conversationId && (
              <Button size="sm" variant="ghost" onClick={handleClear}>
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        </div>

        {aiStatus && !aiStatus.healthy && aiStatus.provider !== 'local_synthesizer' && (
          <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-[11px] text-warn">
            Upstream LLM ({aiStatus.provider}) fallback active: {aiStatus.detail}
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && !isStreaming && (
            <div className="space-y-5 py-6">
              <div className="text-center">
                <div className="glow-icon-solid mx-auto mb-3 inline-flex rounded-full p-3.5">
                  <Sparkles className="h-5 w-5 text-white" />
                </div>
                <h3 className="text-base font-bold tracking-tight text-primary">
                  Ask anything about the indexed codebase
                </h3>
                <p className="mt-1 text-xs text-secondary">
                  Hybrid vector + BM25 + AST symbol retrieval with strict file & line verification.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {SUGGESTED_PROMPTS.map((p, idx) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void handleSend(p)}
                    className="glass-subcard group flex items-center justify-between gap-3 rounded-2xl p-3.5 text-left text-xs text-secondary hover:text-primary"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${PROMPT_GRADIENTS[idx % PROMPT_GRADIENTS.length]} text-white shadow-md`}
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </span>
                      <span className="leading-relaxed font-medium text-primary/90">{p}</span>
                    </div>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-subtle bg-elevated/70 text-secondary transition-all group-hover:border-accent/50 group-hover:bg-accent-soft group-hover:text-accent">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl border p-3.5 backdrop-blur-md ${
                msg.role === 'user'
                  ? 'ml-8 border-accent/45 bg-accent-soft/45 shadow-[0_6px_22px_rgba(56,189,248,0.16)]'
                  : 'glass-subcard'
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
                <>
                  <MarkdownRenderer content={msg.content} />
                  <div className="mt-3 flex items-center justify-between border-t border-subtle pt-2 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-signal" />
                      Citation verified
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Helpful response"
                        onClick={() => void handleFeedback(msg.id, 1)}
                        className={`rounded p-1 transition-colors ${
                          msg.feedback_rating === 1
                            ? 'bg-signal/15 text-signal'
                            : 'text-secondary hover:bg-elevated hover:text-primary'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Unhelpful response"
                        onClick={() => void handleFeedback(msg.id, -1)}
                        className={`rounded p-1 transition-colors ${
                          msg.feedback_rating === -1
                            ? 'bg-danger/15 text-danger'
                            : 'text-secondary hover:bg-elevated hover:text-primary'
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}

          {isStreaming && (
            <div className="glass-subcard rounded-2xl border-accent/45 p-3.5">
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
            <div className="rounded-xl border border-danger/40 bg-danger/15 p-3 text-xs text-danger backdrop-blur-md">
              {errorMsg}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-center gap-2 border-t border-subtle bg-elevated/30 p-3 backdrop-blur-md"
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
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
            <span className="glow-icon-badge flex h-7 w-7 items-center justify-center rounded-xl">
              <FileCode2 className="h-3.5 w-3.5" />
            </span>
            Retrieval evidence
          </span>
          <Badge tone="violet">{(streamingSources.length ? streamingSources : selectedSources).length}</Badge>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto">
          {(streamingSources.length ? streamingSources : selectedSources).length === 0 ? (
            <p className="text-xs text-muted">
              Retrieved file chunks, rerank scores, and exact line ranges appear here for every answer.
            </p>
          ) : (
            (streamingSources.length ? streamingSources : selectedSources).map((src, i) => (
              <div key={`${src.file_path}-${src.start_line}-${i}`} className="glass-subcard rounded-2xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-accent break-all">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                    {src.file_path}:L{src.start_line}-L{src.end_line}
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge tone="accent">{src.retrieval_method}</Badge>
                  <Badge tone="signal">score {src.rerank_score.toFixed(2)}</Badge>
                </div>
                <pre className="mt-2 max-h-28 overflow-auto rounded-xl border border-subtle bg-elevated/60 p-2 font-mono text-[11px] text-secondary">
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
