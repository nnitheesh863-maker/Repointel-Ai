import { motion } from 'framer-motion';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-react';
import { z } from 'zod';

import { GitHubVault3D } from '@/components/graphics/GitHubVault3D';
import { Button, Card, Input } from '@/components/ui/primitives';
import { ApiError, tokenStorage } from '@/services/api-client';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { setAuthenticatedUser } = useAppStore();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const tokens = await repointelApi.auth.login(values);
      tokenStorage.setTokens(tokens.access_token, tokens.refresh_token);
      setAuthenticatedUser(tokens.user);
      navigate('/app/overview');
    } catch (err) {
      setServerError(err instanceof ApiError ? err.detail : 'Unable to sign in right now');
    }
  };

  return (
    <div className="relative grid min-h-screen overflow-hidden lg:grid-cols-12">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-sky-400/20 blur-[110px]" />
        <div className="absolute -right-24 bottom-10 h-96 w-96 rounded-full bg-purple-500/20 blur-[110px]" />
      </div>
      <div className="relative hidden items-center justify-center border-r border-subtle bg-surface/40 p-10 backdrop-blur-xl lg:col-span-6 lg:flex">
        <div className="w-full max-w-lg space-y-5">
          <GitHubVault3D
            heightClass="h-[360px]"
            caption="GitHub OAuth & Encrypted Credential Vault"
          />
          <p className="text-xs leading-relaxed text-secondary">
            Sign in to access your connected GitHub repositories, commit analytics, and verified RAG assistant.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-12 lg:col-span-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          <Card className="space-y-6 border-strong">
            <div className="space-y-1.5">
              <Link to="/" className="inline-flex items-center gap-2">
                <img src="/logo.svg" alt="REPOINTEL AI" className="h-7 w-7" />
                <span className="text-sm font-bold">REPOINTEL AI</span>
              </Link>
              <h1 className="pt-2 text-xl font-semibold text-primary">Sign in to your workspace</h1>
              <p className="text-xs text-secondary">
                Access connected repositories, code intelligence, and AI investigations.
              </p>
            </div>

            {serverError && (
              <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                <span>{serverError}</span>
                <Link to="/register" className="ml-2 font-semibold underline hover:text-primary">
                  Create a new account
                </Link>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <Mail className="h-3.5 w-3.5 text-accent" />
                  Email address
                </label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="you@company.com"
                  {...register('email')}
                />
                {errors.email && <p className="text-xs text-danger">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <Lock className="h-3.5 w-3.5 text-accent" />
                  Password
                </label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder="••••••••"
                  {...register('password')}
                />
                {errors.password && <p className="text-xs text-danger">{errors.password.message}</p>}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in...' : 'Sign in'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-signal" />
              <span>JWT + Argon2 encrypted session</span>
            </div>

            <div className="border-t border-subtle pt-4 text-center text-xs text-secondary">
              New to REPOINTEL AI?{' '}
              <Link to="/register" className="font-medium text-accent hover:underline">
                Create an account
              </Link>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
