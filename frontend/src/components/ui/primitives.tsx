import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { clsx } from 'clsx';

export function Card({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        'rounded-2xl border border-subtle bg-surface p-5 backdrop-blur-xl shadow-[var(--shadow-card)]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary: 'glass-pill-cta rounded-full',
    secondary:
      'rounded-full bg-elevated text-primary border border-strong backdrop-blur-md hover:bg-white/20 hover:border-accent/60',
    ghost:
      'rounded-full bg-transparent text-secondary hover:text-primary hover:bg-elevated border border-transparent',
    danger:
      'rounded-full bg-danger/15 text-danger border border-danger/35 hover:bg-danger/25 backdrop-blur-md',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-2.5 text-sm',
  };

  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-2 font-medium transition-all focus:outline-none focus:ring-2 focus:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={clsx(
          'w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2 text-sm text-primary backdrop-blur-md placeholder:text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent',
          className,
        )}
        {...props}
      />
    );
  },
);

type BadgeTone = 'neutral' | 'accent' | 'violet' | 'signal' | 'warn' | 'danger';

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: 'bg-elevated text-secondary border-subtle backdrop-blur-md',
    accent: 'bg-accent-soft text-accent border-accent/40 backdrop-blur-md',
    violet: 'bg-purple-500/15 text-[var(--accent-violet)] border-purple-400/40 backdrop-blur-md',
    signal: 'bg-signal/15 text-signal border-signal/35 backdrop-blur-md',
    warn: 'bg-warn/15 text-warn border-warn/35 backdrop-blur-md',
    danger: 'bg-danger/15 text-danger border-danger/35 backdrop-blur-md',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-2xl bg-elevated', className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center py-12 text-center">
      <div className="glow-icon-badge mb-3 rounded-2xl p-3.5">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-primary">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-secondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}
