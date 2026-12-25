import { cva, type VariantProps } from 'class-variance-authority';
import { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type BadgeTone = 'safe' | 'caution' | 'harmful' | 'emerald' | 'neutral' | 'unverified';

export const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.01em] transition-colors',
  {
    variants: {
      tone: {
        safe: 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333] dark:border-safe/30 dark:bg-safe-soft dark:text-safe-foreground',
        caution: 'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000] dark:border-caution/30 dark:bg-caution-soft dark:text-caution-foreground',
        harmful: 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F] dark:border-harmful/30 dark:bg-harmful-soft dark:text-harmful-foreground',
        emerald: 'border-[#F4D1BD] bg-[#FDECE2] text-[#A44127] dark:border-[#6A3C2C] dark:bg-[#3A241C] dark:text-[#F6B49F]',
        neutral: 'border-[#DADCE0] bg-[#F1F3F4] text-[#3C4043] dark:border-unverified/30 dark:bg-unverified-soft dark:text-unverified-foreground',
        unverified: 'border-[#DADCE0] bg-[#F1F3F4] text-[#3C4043] dark:border-unverified/30 dark:bg-unverified-soft dark:text-unverified-foreground',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  }
);

export interface BadgeProps extends VariantProps<typeof badgeVariants> {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  title?: string;
}

export function Badge({ tone = 'neutral', children, className, title }: BadgeProps) {
  return (
    <span title={title} className={cn(badgeVariants({ tone }), className)}>
      {children}
    </span>
  );
}
