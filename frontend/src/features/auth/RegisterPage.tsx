import { motion } from 'framer-motion';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { RepoTopologySphere3D } from '@/components/graphics/RepoTopologySphere3D';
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

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const tokens = await repointelApi.auth.register(values);
      tokenStorage.setTokens(tokens.access_token, tokens.refresh_token);
      setAuthenticatedUser(tokens.user);
      navigate('/app/overview');
    } catch (err) {
      setServerError(err instanceof ApiError ? err.detail : 'Unable to create account');
    }
  };

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-12">
      <div className="hidden items-center justify-center border-r border-subtle bg-surface p-10 lg:col-span-6 lg:flex">
        <div className="w-full max-w-lg space-y-5">
          <RepoTopologySphere3D
            heightClass="h-[340px]"
            caption="REPOINTEL AI · Hybrid RAG + Explainable ML"
          />
          <p className="text-xs leading-relaxed text-secondary">
            Start indexing repositories, running root-cause bug investigations, and scoring change risk.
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
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-name" className="text-xs font-medium text-secondary">
                  Full name
                </label>
                <Input id="reg-name" placeholder="Alex Rivera" {...register('full_name')} />
                {errors.full_name && <p className="text-xs text-danger">{errors.full_name.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="text-xs font-medium text-secondary">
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
                <label htmlFor="reg-password" className="text-xs font-medium text-secondary">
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
