import { motion } from 'framer-motion';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Lock, Mail, User } from 'lucide-react';
import { z } from 'zod';

import { GitHubBranchHelix3D } from '@/components/graphics/GitHubBranchHelix3D';
import { Button, Card, Input } from '@/components/ui/primitives';
import { ApiError, tokenStorage } from '@/services/api-client';
import { repointelApi } from '@/services/repointel-api';
import { useAppStore } from '@/stores/app-store';

const registerSchema = z.object({
  full_name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const { setAuthenticatedUser } = useAppStore();
  const [serverError, setServerError] = useState<string | null>(null);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    setAlreadyRegistered(false);
    try {
      const tokens = await repointelApi.auth.register(values);
      tokenStorage.setTokens(tokens.access_token, tokens.refresh_token);
      setAuthenticatedUser(tokens.user);
      navigate('/app/overview');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setAlreadyRegistered(true);
        setServerError('An account with this email already exists.');
        return;
      }
      setServerError(err instanceof ApiError ? err.detail : 'Unable to create account');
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
          <GitHubBranchHelix3D
            heightClass="h-[360px]"
            caption="GitHub Branch, Commit & PR Merge Pipeline"
          />
          <p className="text-xs leading-relaxed text-secondary">
            Connect any GitHub repository URL to inspect commits, branches, pull requests, and AI code answers.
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
              <h1 className="pt-2 text-xl font-semibold text-primary">Create your workspace</h1>
              <p className="text-xs text-secondary">
                Start indexing repositories and running grounded AI architecture reviews.
              </p>
            </div>

            {serverError && (
              <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                <span>{serverError}</span>
                {alreadyRegistered && (
                  <Link to="/login" className="ml-2 font-semibold underline hover:text-primary">
                    Sign in instead
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-name" className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <User className="h-3.5 w-3.5 text-accent" />
                  Full name
                </label>
                <Input id="reg-name" placeholder="Alex Rivera" {...register('full_name')} />
                {errors.full_name && <p className="text-xs text-danger">{errors.full_name.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <Mail className="h-3.5 w-3.5 text-accent" />
                  Work email
                </label>
                <Input
                  id="reg-email"
                  type="email"
                  placeholder="alex@company.com"
                  {...register('email')}
                />
                {errors.email && <p className="text-xs text-danger">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <Lock className="h-3.5 w-3.5 text-accent" />
                  Password
                </label>
                <Input
                  id="reg-password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  {...register('password')}
                />
                {errors.password && <p className="text-xs text-danger">{errors.password.message}</p>}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Creating account...' : 'Create workspace'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="border-t border-subtle pt-4 text-center text-xs text-secondary">
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-accent hover:underline">
                Sign in
              </Link>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
