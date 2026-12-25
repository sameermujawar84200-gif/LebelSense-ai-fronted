import React from 'react';
import { FlaskConical, Layers, Sparkles, Utensils } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ProductCategory } from '../types/ingredient';
import { cn } from '../lib/utils';

export type CategoryFilterValue = 'all' | ProductCategory;

interface CategoryTabsProps {
  value: CategoryFilterValue;
  onChange: (value: CategoryFilterValue) => void;
  includeAll?: boolean;
  counts?: Partial<Record<CategoryFilterValue, number>>;
  size?: 'sm' | 'md';
  className?: string;
}

export function CategoryTabs({
  value,
  onChange,
  includeAll = false,
  counts,
  size = 'md',
  className,
}: CategoryTabsProps) {
  const { t } = useTranslation();

  const items: Array<{ id: CategoryFilterValue; label: string; icon: React.ReactNode }> = [
    ...(includeAll
      ? [
          {
            id: 'all' as const,
            label: t('categories.all', 'All'),
            icon: <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />,
          },
        ]
      : []),
    {
      id: 'food',
      label: t('categories.food', 'Food'),
      icon: <Utensils className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'cosmetics',
      label: t('categories.cosmetics', 'Cosmetics'),
      icon: <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'supplements',
      label: t('categories.supplements', 'Supplements'),
      icon: <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label={t('categories.selectCategory', 'Select product category')}
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#E5D9CC] bg-[#F9F7F5] p-1 dark:border-border dark:bg-secondary',
        className
      )}
    >
      {items.map((item) => {
        const active = value === item.id;
        const count = counts?.[item.id];
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:gap-2',
              size === 'sm' ? 'px-2.5 py-1.5 text-xs sm:px-3' : 'px-2.5 py-2 text-xs sm:px-4 sm:text-sm',
              active
                ? 'border border-[#F4D1BD] bg-[#FDECE2] text-[#2B2623] shadow-[0_2px_8px_rgba(43,38,35,0.06)] dark:border-[#6A3C2C] dark:bg-[#3A241C] dark:text-foreground'
                : 'border border-transparent text-muted-foreground hover:bg-white/80 hover:text-foreground dark:hover:bg-card/60'
            )}
          >
            <span className={cn(active ? 'text-[#D96548]' : 'text-[#1F6E68] dark:text-[#7CD0C8]')}>
              {item.icon}
            </span>
            <span>{item.label}</span>
            {typeof count === 'number' && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums',
                  active ? 'bg-white text-[#A44127] dark:bg-card dark:text-[#F6B49F]' : 'bg-[#F1F3F4] text-[#3C4043] dark:bg-card/70 dark:text-muted-foreground'
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function CategoryBadge({
  category,
  className,
}: {
  category?: ProductCategory;
  className?: string;
}) {
  const { t } = useTranslation();
  const cat: ProductCategory = category ?? 'food';

  const config: Record<
    ProductCategory,
    { label: string; icon: React.ReactNode; style: string }
  > = {
    food: {
      label: t('categories.food', 'Food'),
      icon: <Utensils className="h-3 w-3" aria-hidden="true" />,
      style: 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333] dark:border-safe/30 dark:bg-safe-soft dark:text-safe-foreground',
    },
    cosmetics: {
      label: t('categories.cosmetics', 'Cosmetics'),
      icon: <Sparkles className="h-3 w-3" aria-hidden="true" />,
      style: 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F] dark:border-harmful/30 dark:bg-harmful-soft dark:text-harmful-foreground',
    },
    supplements: {
      label: t('categories.supplements', 'Supplements'),
      icon: <FlaskConical className="h-3 w-3" aria-hidden="true" />,
      style: 'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000] dark:border-caution/30 dark:bg-caution-soft dark:text-caution-foreground',
    },
  };

  const info = config[cat];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight',
        info.style,
        className
      )}
    >
      {info.icon}
      <span>{info.label}</span>
    </span>
  );
}
