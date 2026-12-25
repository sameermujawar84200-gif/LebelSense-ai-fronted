import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion } from 'motion/react';
import { ButtonHTMLAttributes, forwardRef, ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type ButtonVariant =
  | 'primary'
  | 'gradient'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl font-bold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-[#D96548] text-white shadow-[0_6px_18px_-4px_rgba(217,101,72,0.45)] hover:bg-[#C45337] hover:shadow-[0_10px_22px_-4px_rgba(196,83,55,0.48)]',
        gradient:
          'bg-gradient-brand text-white shadow-[0_8px_20px_-4px_rgba(217,101,72,0.45)] hover:shadow-[0_12px_26px_-4px_rgba(196,83,55,0.5)]',
        secondary:
          'border border-[#C5DFDC] bg-[#E6F2F1] text-[#1F6E68] hover:bg-[#D7EBE9] dark:border-[#2E5D58] dark:bg-[#17302E] dark:text-[#7CD0C8] dark:hover:bg-[#1E3D3A]',
        outline:
          'border border-[#1F6E68]/35 bg-card text-[#1F6E68] shadow-[0_2px_8px_rgba(43,38,35,0.05)] hover:border-[#1F6E68]/65 hover:bg-[#E6F2F1]/70 dark:border-[#7CD0C8]/35 dark:text-[#7CD0C8] dark:hover:bg-[#17302E]/60',
        ghost:
          'font-semibold text-muted-foreground hover:bg-[#F1F3F4] hover:text-[#2B2623] dark:hover:bg-secondary dark:hover:text-foreground',
        danger:
          'border border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F] hover:brightness-95 dark:border-harmful/30 dark:bg-harmful-soft dark:text-harmful-foreground',
        link:
          'font-semibold text-[#1F6E68] underline-offset-4 hover:underline dark:text-[#7CD0C8]',
      },
      size: {
        sm: 'h-9 px-3.5 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-sm',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onAnimationStart'>,
    VariantProps<typeof buttonVariants> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
  children: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    asChild = false,
    className,
    type = 'button',
    disabled,
    children,
    ...props
  },
  ref
) {
  if (asChild) {
    return (
      <Slot ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props}>
        {children}
      </Slot>
    );
  }

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      className={cn(buttonVariants({ variant, size }), className)}
      {...(props as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
});
