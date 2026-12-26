import {
  Candy,
  ChevronDown,
  Droplets,
  FlaskConical,
  Leaf,
  MessageSquareText,
  Milk,
  ShieldQuestion,
  Sparkles,
  Wheat,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { ProductIngredient, SafetyLevel } from '../types/ingredient';
import { getIngredientReferenceTags } from '../utils/productExtras';
import { TrafficLightBadge } from './TrafficLightBadge';
import { Card } from './ui';

interface IngredientBreakdownProps {
  ingredients: ProductIngredient[];
  visibleIngredients: ProductIngredient[];
  analyzedCount: number;
  totalCount: number;
  breakdown: { safe: number; caution: number; harmful: number; unverified: number };
  safetyFilter: 'all' | SafetyLevel;
  onChangeSafetyFilter: (filter: 'all' | SafetyLevel) => void;
  expandedIngredients: Record<string, boolean>;
  onToggleExpand: (id: string) => void;
  onSelectFromTimeline: (id: string) => void;
  onAskAi: (ingredient: ProductIngredient) => void;
  className?: string;
}

function getIngredientCategoryIcon(ing: ProductIngredient) {
  if (ing.safetyLevel === 'unverified') {
    return {
      Icon: ShieldQuestion,
      tint: 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };
  }
  const text = `${ing.name} ${ing.role || ''} ${ing.purpose || ''} ${ing.insNumber || ''}`.toLowerCase();
  if (/ins\s*\d|preservative|colour|color|emulsifier|stabilizer|acidity|antioxidant|enhancer|thickener|additive|tbhq|msg/.test(text)) {
    return { Icon: FlaskConical, tint: 'bg-violet-500/12 text-violet-700 dark:text-violet-300' };
  }
  if (/milk|whey|casein|butter|cheese|dairy|lactose|cream|curd/.test(text)) {
    return { Icon: Milk, tint: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' };
  }
  if (/sugar|syrup|glucose|fructose|sucrose|honey|jaggery|dextrose|maltodextrin|sweetener|stevia/.test(text)) {
    return { Icon: Candy, tint: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' };
  }
  if (/oil|fat|palm|ghee|margarine|shorten|butterfat|lipid/.test(text)) {
    return { Icon: Droplets, tint: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' };
  }
  if (/wheat|flour|maida|oat|rice|corn|maize|ragi|millet|barley|grain|cereal|atta|noodle/.test(text)) {
    return { Icon: Wheat, tint: 'bg-orange-500/12 text-orange-700 dark:text-orange-300' };
  }
  if (/spice|herb|turmeric|chilli|pepper|ginger|garlic|almond|nut|seed|fruit|veg|leaf|natural|water/.test(text)) {
    return { Icon: Leaf, tint: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' };
  }
  return { Icon: Sparkles, tint: 'bg-teal-500/12 text-teal-700 dark:text-teal-300' };
}

export function IngredientBreakdown({
  ingredients,
  visibleIngredients,
  analyzedCount,
  totalCount,
  breakdown,
  safetyFilter,
  onChangeSafetyFilter,
  expandedIngredients,
  onToggleExpand,
  onSelectFromTimeline,
  onAskAi,
  className = '',
}: IngredientBreakdownProps) {
  const { t } = useTranslation();

  return (
    <Card className={`p-6 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-foreground dark:text-slate-100">
              {t('result.ingredientsTitle')}
            </h2>
            <span
              data-testid="ingredients-completeness-counter"
              className="rounded-md border border-safe/25 bg-safe-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-safe-foreground tabular-nums"
            >
              {t('smartScan.batchProgress', {
                analyzed: analyzedCount,
                total: totalCount,
              })}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t('result.tapIngredientHint')}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter ingredients by safety"
          className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900"
        >
          {(
            [
              { key: 'all', label: t('result.filterAllChip'), count: ingredients.length },
              { key: 'safe', label: t('result.safetyCounts.safe'), count: breakdown.safe },
              { key: 'caution', label: t('result.safetyCounts.caution'), count: breakdown.caution },
              { key: 'harmful', label: t('result.safetyCounts.harmful'), count: breakdown.harmful },
              ...(breakdown.unverified > 0
                ? [
                    {
                      key: 'unverified' as const,
                      label: t('categories.uncertain', 'Uncertain'),
                      count: breakdown.unverified,
                    },
                  ]
                : []),
            ] as const
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              role="tab"
              aria-selected={safetyFilter === chip.key}
              onClick={() => onChangeSafetyFilter(chip.key)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                safetyFilter === chip.key
                  ? 'bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {chip.label} ({chip.count})
            </button>
          ))}
        </div>
      </div>

      {ingredients.length > 0 && (
        <div className="mt-5 rounded-2xl border border-border bg-muted/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-foreground">
              {t('elevation.timelineTitle', 'Ingredient order & safety timeline')}
            </p>
            <span className="font-mono text-[10px] text-muted-foreground">
              1st → {ingredients.length}th
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {t(
              'elevation.timelineDesc',
              'First listed ingredients make up the largest share of the pack. Tap any segment to jump to it.'
            )}
          </p>
          <div
            className="mt-3 flex h-5 w-full gap-1 overflow-hidden rounded-full bg-card p-1 ring-1 ring-border"
            role="group"
            aria-label={t('elevation.timelineTitle', 'Ingredient order & safety timeline')}
          >
            {ingredients.map((ing, idx) => {
              const segClass =
                ing.safetyLevel === 'harmful'
                  ? 'bg-harmful hover:brightness-110'
                  : ing.safetyLevel === 'caution'
                    ? 'bg-caution hover:brightness-110'
                    : ing.safetyLevel === 'unverified'
                      ? 'bg-unverified hover:brightness-110'
                      : 'bg-safe hover:brightness-110';
              return (
                <button
                  key={`tl-${ing.id}`}
                  type="button"
                  title={`${idx + 1}. ${ing.name} (${ing.safetyLevel})`}
                  aria-label={t('elevation.timelineSegmentLabel', {
                    index: idx + 1,
                    name: ing.name,
                    level: ing.safetyLevel,
                  })}
                  onClick={() => onSelectFromTimeline(ing.id)}
                  className={`h-full flex-1 cursor-pointer rounded-full transition-transform hover:scale-y-110 focus-visible:outline-2 focus-visible:outline-ring ${segClass}`}
                />
              );
            })}
          </div>
        </div>
      )}

      <ul className="mt-5 space-y-3">
        {visibleIngredients.map((ing) => {
          const isExpanded = Boolean(expandedIngredients[ing.id]);
          const { Icon: CatIcon, tint: catTint } = getIngredientCategoryIcon(ing);
          const sourceTags = ing.sourceTag
            ? ing.sourceTag.split(/[·,/]+/).map((s) => s.trim()).filter(Boolean)
            : getIngredientReferenceTags(ing);

          return (
            <li
              key={ing.id}
              id={`ing-row-${ing.id}`}
              className="overflow-hidden rounded-xl border border-slate-200/85 bg-muted/50 transition-colors dark:border-border dark:bg-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => onToggleExpand(ing.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                      isExpanded ? 'rotate-180 text-primary dark:text-emerald-400' : ''
                    }`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${catTint}`}
                    aria-hidden="true"
                  >
                    <CatIcon className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm font-bold text-foreground dark:text-slate-100">
                        {ing.originalName &&
                        ing.englishName &&
                        !ing.name.toLowerCase().includes(ing.englishName.toLowerCase())
                          ? `${ing.originalName} (${ing.englishName})`
                          : ing.name}
                      </h3>
                      {ing.insNumber && (
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          ({ing.insNumber})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {ing.role}
                      {ing.fssaiMatched ? ' · FSSAI Verified' : ''}
                      {typeof ing.matchConfidence === 'number'
                        ? ` · ${ing.matchConfidence}% match`
                        : ''}
                    </p>
                  </div>
                </button>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {sourceTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-slate-200/90 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-border dark:bg-secondary dark:text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                  <TrafficLightBadge level={ing.safetyLevel} />
                  <button
                    type="button"
                    onClick={() => onAskAi(ing)}
                    aria-label={`Explain ${ing.name}`}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-safe-soft hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('result.askAiBtn')}</span>
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-1.5 overflow-hidden border-t border-slate-200/65 bg-white/80 px-4 py-3 dark:border-border/80 dark:bg-secondary/60"
                  >
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {ing.explanation}
                    </p>
                    {ing.unverifiedReason && (
                      <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">{t('result.reasonLabel', 'Reason')}: </span>
                        {ing.unverifiedReason}
                      </p>
                    )}
                    {ing.purpose && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {t('result.purposeLabel', 'Purpose')}:{' '}
                        </span>
                        {ing.purpose}
                      </p>
                    )}
                    {(ing.sourceReference || ing.lastReviewed) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {t('result.sourceLabel', 'Source')}:{' '}
                        </span>
                        {ing.sourceReference || sourceTags.join(' · ')}
                        {ing.lastReviewed ? ` · Reviewed ${ing.lastReviewed}` : ''}
                      </p>
                    )}
                    {ing.whoShouldAvoid && ing.whoShouldAvoid.length > 0 && (
                      <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        <span className="font-semibold">{t('smartScan.whoShouldAvoidLabel')} </span>
                        {ing.whoShouldAvoid.join(', ')}
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
