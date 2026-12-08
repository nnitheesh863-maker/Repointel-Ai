import { getApiBaseUrl, tokenStorage } from '@/services/api-client';
import type { RetrievedSource } from '@/types/api';

export interface StreamMetadataPayload {
  conversation_id: number;
  message_id: number;
  intent: string;
  confidence_label: string;
  latency_ms: number;
  sources: RetrievedSource[];
}

export interface StreamCallbacks {
  onStatus?: (stage: string) => void;
  onMetadata?: (meta: StreamMetadataPayload) => void;
  onToken: (delta: string) => void;
  onDone?: (payload: {
    conversation_id: number;
    user_message_id?: number;
    assistant_message_id: number;
  }) => void;
  onError?: (err: Error) => void;
}

export async function streamAssistantChat(
  params: {
    repository_id: number;
    question: string;
    conversation_id?: number | null;
    branch?: string | null;
  },
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const token = tokenStorage.getAccess();
  const response = await fetch(`${getApiBaseUrl()}/assistant/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(params),
    signal,
  });

  if (!response.ok || !response.body) {
    const message = await response.text().catch(() => 'Stream failed');
    throw new Error(message || `HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          const raw = line.slice(5).trim();
          if (!raw) continue;
          try {
            const parsed = JSON.parse(raw) as Record<string, unknown>;
            if (currentEvent === 'status' && typeof parsed.stage === 'string') {
              callbacks.onStatus?.(parsed.stage);
            } else if (currentEvent === 'metadata') {
              callbacks.onMetadata?.(parsed as unknown as StreamMetadataPayload);
            } else if (currentEvent === 'token' && typeof parsed.delta === 'string') {
              callbacks.onToken(parsed.delta);
            } else if (currentEvent === 'done') {
              callbacks.onDone?.(
                parsed as unknown as { conversation_id: number; assistant_message_id: number },
              );
            }
          } catch {
            // Ignore malformed SSE comment/keepalive lines
          }
        } else if (line === '') {
          currentEvent = 'message';
        }
      }
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') {
      callbacks.onError?.(err as Error);
      throw err;
    }
  }
}
