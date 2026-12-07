import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { Card } from '@/components/ui/primitives';
import { repointelApi } from '@/services/repointel-api';

export function GitHubCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState('Completing GitHub authorization...');

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    if (!code || !state) {
      setStatus('Missing OAuth code or state parameter.');
      return;
    }

    repointelApi.auth
      .githubOAuthCallback({ code, state })
      .then(() => {
        navigate('/app/settings', { replace: true });
      })
      .catch((err: Error) => {
        setStatus(`GitHub connection failed: ${err.message}`);
      });
  }, [searchParams, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <Card className="max-w-md text-center text-sm text-secondary">{status}</Card>
    </div>
  );
}
