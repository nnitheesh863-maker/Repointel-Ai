import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Github, KeyRound, Settings } from 'lucide-react';

import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

export function SettingsPage() {
  const { user, refreshUser } = useAppStore();
  const queryClient = useQueryClient();

  const { data: platform } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: repointelApi.analytics.settings,
  });

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [llmProvider, setLlmProvider] = useState('');
  const [llmModel, setLlmModel] = useState('');
  const [embeddingProvider, setEmbeddingProvider] = useState('');
  const [patToken, setPatToken] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (platform) {
      setLlmProvider(user?.llm_provider_override ?? platform.llm_provider);
      setLlmModel(user?.llm_model_override ?? platform.llm_model);
      setEmbeddingProvider(user?.embedding_provider_override ?? platform.embedding_provider);
    }
  }, [platform, user]);

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      repointelApi.analytics.updateSettings({
        full_name: fullName.trim() || undefined,
        llm_provider_override: llmProvider,
        llm_model_override: llmModel,
        embedding_provider_override: embeddingProvider,
      }),
    onSuccess: async () => {
      await refreshUser();
      void queryClient.invalidateQueries({ queryKey: ['platform-settings'] });
      setSavedNotice('Settings saved');
      setTimeout(() => setSavedNotice(null), 2000);
    },
  });

  const connectPatMutation = useMutation({
    mutationFn: () => repointelApi.auth.githubConnectToken({ access_token: patToken.trim() }),
    onSuccess: async () => {
      setPatToken('');
      await refreshUser();
      void queryClient.invalidateQueries({ queryKey: ['platform-settings'] });
      setSavedNotice('GitHub token verified and stored encrypted on server');
      setTimeout(() => setSavedNotice(null), 3000);
    },
  });

  const startOAuth = async () => {
    const res = await repointelApi.auth.githubOAuthStart();
    if (res.oauth_configured && res.authorize_url) {
      window.location.href = res.authorize_url;
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-primary">Workspace settings</h1>
        <p className="text-xs text-secondary">
          Configure account preferences, encrypted GitHub connectivity, LLM provider routing, and embedding backend.
        </p>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-md border border-signal/40 bg-signal/10 px-3 py-2 text-xs text-signal">
          <Check className="h-4 w-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Account & Model Config */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Settings className="h-4 w-4 text-accent" />
          Account & AI provider configuration
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-secondary">Full name</label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-secondary">LLM provider</label>
            <select
              value={llmProvider}
              onChange={(e) => setLlmProvider(e.target.value)}
              className="w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2 text-sm text-primary backdrop-blur-md"
            >
              <option value="vercel_gateway">vercel_gateway (AI Gateway)</option>
              <option value="local_synthesizer">local_synthesizer (evidence-only)</option>
              <option value="openai">openai</option>
              <option value="anthropic">anthropic</option>
              <option value="gemini">gemini</option>
              <option value="ollama">ollama (local)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-secondary">Model name</label>
            <Input value={llmModel} onChange={(e) => setLlmModel(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-secondary">Embedding provider</label>
            <select
              value={embeddingProvider}
              onChange={(e) => setEmbeddingProvider(e.target.value)}
              className="w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2 text-sm text-primary backdrop-blur-md"
            >
              <option value="local_tfidf">local_tfidf (deterministic 384d)</option>
              <option value="sentence_transformers">sentence_transformers</option>
              <option value="openai">openai</option>
            </select>
          </div>
        </div>

        <Button
          onClick={() => saveSettingsMutation.mutate()}
          disabled={saveSettingsMutation.isPending}
        >
          Save configuration
        </Button>
      </Card>

      {/* GitHub Connection */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Github className="h-4 w-4" />
            GitHub integration
          </div>
          <Badge tone={platform?.github_connected_account ? 'signal' : 'neutral'}>
            {platform?.github_connected_account
              ? `Connected: @${platform.github_connected_account}`
              : 'Not connected'}
          </Badge>
        </div>

        <p className="text-xs text-secondary">
          Tokens are encrypted server-side with Fernet and never stored in browser storage.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {platform?.github_oauth_configured && (
            <Button variant="secondary" onClick={startOAuth}>
              <Github className="h-4 w-4" />
              Connect via GitHub OAuth
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            type="password"
            value={patToken}
            onChange={(e) => setPatToken(e.target.value)}
            placeholder="Paste fine-grained GitHub PAT (repo:read)..."
          />
          <Button
            variant="secondary"
            disabled={!patToken.trim() || connectPatMutation.isPending}
            onClick={() => connectPatMutation.mutate()}
          >
            <KeyRound className="h-4 w-4" />
            Save token
          </Button>
        </div>
      </Card>
    </div>
  );
}
