import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/utils';

export const cardVariants = cva(
  'rounded-2xl border border-[#E5D9CC] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:border-border',
  {
    variants: {
      tone: {
        default: 'bg-card text-card-foreground card-soft-shadow',
        subtle: 'bg-[#F9F7F5] text-card-foreground dark:bg-secondary',
        emerald:
          'border-[#C5DFDC] bg-gradient-to-br from-[#EDF6F5] via-[#F9F7F5] to-white text-card-foreground card-soft-shadow dark:border-border dark:from-[#162927] dark:via-[#1B2220] dark:to-card',
        glass:
          'bg-card/90 text-card-foreground backdrop-blur-md card-soft-shadow',
      },
      interactive: {
        true: 'hover:-translate-y-1 hover:border-[#1F6E68]/45 hover:shadow-[var(--shadow-soft-hover)]',
        false: '',
      },
    },
    defaultVariants: {
      tone: 'default',
      interactive: false,
    },
  }
);

export interface CardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  children: ReactNode;
  interactive?: boolean;
  tone?: 'default' | 'subtle' | 'emerald' | 'glass';
}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { children, interactive = false, tone = 'default', className, ...props },
  ref
) {
  return (
    <div ref={ref} className={cn(cardVariants({ tone, interactive }), className)} {...props}>
      {children}
    </div>
  );
});

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('font-display text-lg font-bold tracking-tight text-foreground', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm leading-relaxed text-muted-foreground', className)} {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6 pt-0', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-center p-6 pt-0', className)} {...props} />;
}
