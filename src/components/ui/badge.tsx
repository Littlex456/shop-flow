import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
        success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
        warning: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
        destructive: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
        secondary: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
