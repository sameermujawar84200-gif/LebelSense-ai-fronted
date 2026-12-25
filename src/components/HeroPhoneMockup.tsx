import {
  AlertOctagon,
  ArrowUpRight,
  Info,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  COSMETIC_DEMO_PRODUCTS,
  SUPPLEMENT_DEMO_PRODUCTS,
} from '../data/categoryMockProducts';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis, ProductCategory } from '../types/ingredient';
import { scoreProductByCategory } from '../utils/categoryScoring';
import { ProductImage } from './ProductImage';
import { Badge } from './ui/Badge';

interface PreviewTabItem {
  category: ProductCategory;
  product: ProductAnalysis;
  brandDisplay: string;
  isUrgent: boolean;
}

export function HeroPhoneMockup() {
  const { t } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const [selectedIdx, setSelectedIdx] = useState(0);

  const cleanBrand = (brand: string) => brand.replace(/\s*\(?Demo\)?$/i, '').trim();

  const previewItems: PreviewTabItem[] = [
    {
      category: 'food',
      product: MOCK_PRODUCTS[0],
      brandDisplay: cleanBrand(MOCK_PRODUCTS[0].brand),
      isUrgent: false,
    },
    {
      category: 'cosmetics',
      product: COSMETIC_DEMO_PRODUCTS[0],
      brandDisplay: cleanBrand(COSMETIC_DEMO_PRODUCTS[0].brand),
      isUrgent: true,
    },
    {
      category: 'supplements',
      product: SUPPLEMENT_DEMO_PRODUCTS[0],
      brandDisplay: cleanBrand(SUPPLEMENT_DEMO_PRODUCTS[0].brand),
      isUrgent: false,
    },
  ];

  const active = previewItems[selectedIdx] ?? previewItems[0];
  const sample = active.product;
  const activeScore = scoreProductByCategory(sample, {
    goal: 'balanced',
    skinType: sample.productCategory === 'cosmetics' ? 'sensitive' : undefined,
    cosmeticAllergies:
      sample.productCategory === 'cosmetics' ? ['fragrance', 'sulfates'] : undefined,
  });
  const displayScore = activeScore.score;

  const [animatedScore, setAnimatedScore] = useState(displayScore);

  useEffect(() => {
    if (prefersReducedMotion) {
      setAnimatedScore(displayScore);
      return;
    }
    let rafId = 0;
    const duration = 560;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(displayScore * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    setAnimatedScore(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [displayScore, sample.id, prefersReducedMotion]);

  const isGood = displayScore >= 70;
  const isModerate = displayScore >= 45 && displayScore < 70;
  const strokeColor = isGood
    ? '#137333'
    : isModerate
      ? '#B06000'
      : '#C5221F';
  const scoreTextClass = isGood
    ? 'text-safe'
    : isModerate
      ? 'text-caution'
      : 'text-harmful';

  const verdictText = isGood
    ? t('elevation.verdictGood', 'Good choice')
    : isModerate
      ? t('elevation.verdictOccasional', 'Consume occasionally')
      : t('elevation.verdictAvoid', 'Better avoid');

  const safeCount = sample.ingredients.filter((i) => i.safetyLevel === 'safe').length;
  const cautionCount = sample.ingredients.filter((i) => i.safetyLevel === 'caution').length;
  const harmfulCount = sample.ingredients.filter((i) => i.safetyLevel === 'harmful').length;
  const uncertainCount = sample.ingredients.filter((i) => i.safetyLevel === 'unverified').length;

  const getTabLabel = (cat: ProductCategory) => {
    if (cat === 'cosmetics') return t('landing.categoryCards.cosmeticsTitle', 'Cosmetics');
    if (cat === 'supplements') return t('landing.categoryCards.supplementsTitle', 'Supplements');
    return t('landing.categoryCards.foodTitle', 'Food');
  };

  const alertText =
    active.category === 'food'
      ? 'Dairy solids & soy detected in this Food demo sample.'
      : active.category === 'cosmetics'
        ? 'Parabens, SLS & Parfum flagged · 1 unmatched term marked Uncertain.'
        : '200 mg caffeine & 4 g added sugar per serving · No dosage advice.';

  const footerNote =
    active.category === 'food'
      ? t('landing.demo.foodInsNote', 'Food INS reference (Food only)')
      : active.category === 'cosmetics'
        ? t('landing.demo.cosmeticNote', 'INCI demo · Not dermatological advice')
        : t('landing.demo.supplementNote', 'Supplement demo · No medical or dosage advice');

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (displayScore / 100) * circumference;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="relative mx-auto w-full max-w-[470px] transition-transform duration-300 lg:-rotate-[1.2deg] lg:hover:rotate-0 lg:hover:-translate-y-1"
    >
      {/* Subtle reserved hero glow behind preview frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 -z-10 rounded-[36px] bg-gradient-to-tr from-[#FDECE2] via-[#1F6E68]/8 to-transparent blur-3xl dark:from-[#D96548]/18 dark:via-[#1F6E68]/18"
      />

      {/* Tilted Browser-Frame Mockup */}
      <div className="overflow-hidden rounded-2xl border border-[#E5D9CC] bg-card card-soft-shadow dark:border-border">
        {/* Browser Chrome */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E5D9CC] bg-[#F9F7F5] px-4 py-2.5 dark:border-border dark:bg-secondary/75">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D96548]/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#E6A23C]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#1F6E68]/80" />
          </div>
          <div className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E5D9CC] bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground dark:border-border">
            <Lock className="h-3 w-3 text-[#1F6E68] dark:text-[#7CD0C8]" strokeWidth={2} aria-hidden="true" />
            <span className="truncate">labelsense.app/result/{sample.id}</span>
          </div>
          <div className="w-8" aria-hidden="true" />
        </div>

        {/* Mockup Body */}
        <div className="p-4 sm:p-5">
          <p className="mb-2 px-0.5 text-[11px] font-semibold text-muted-foreground">
            {t('elevation.heroDemoTry', 'Preview a fictional demo')}
          </p>

          {/* 3-Category Interactive Tabs */}
          <div
            role="tablist"
            aria-label={t('elevation.heroDemoTry', 'Preview a fictional demo')}
            className="grid grid-cols-3 gap-1 rounded-xl border border-[#E5D9CC] bg-[#F9F7F5] p-1 dark:border-border dark:bg-secondary/85"
          >
            {previewItems.map((item, idx) => {
              const isSelected = selectedIdx === idx;
              return (
                <button
                  key={item.category}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedIdx(idx)}
                  className={`min-h-[36px] cursor-pointer rounded-lg px-2 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.97] ${
                    isSelected
                      ? 'border border-[#F4D1BD] bg-[#FDECE2] text-[#A44127] shadow-[0_2px_8px_rgba(43,38,35,0.06)] dark:border-[#6A3C2C] dark:bg-[#3A241C] dark:text-[#F6B49F]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {getTabLabel(item.category)}
                </button>
              );
            })}
          </div>

          {/* Product Score Row */}
          <div
            className={`mt-4 flex items-center gap-4 rounded-xl border border-[#E5D9CC] bg-[#F9F7F5] p-3.5 transition-shadow dark:border-border dark:bg-secondary/55 ${
              isGood ? 'score-good-glow' : ''
            }`}
          >
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
              <svg width="80" height="80" className="-rotate-90" aria-hidden="true">
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  strokeWidth="7"
                  className="stroke-muted"
                />
                <motion.circle
                  key={sample.id}
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  strokeWidth="7"
                  strokeLinecap="round"
                  stroke={strokeColor}
                  strokeDasharray={circumference}
                  initial={prefersReducedMotion ? false : { strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: offset }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`font-display text-xl font-extrabold tabular-nums ${scoreTextClass}`}>
                  {animatedScore}
                </span>
                <span className="font-mono text-[9px] text-muted-foreground">/100</span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-medium text-muted-foreground">
                  {active.brandDisplay}
                </p>
                <Badge tone="neutral" className="shrink-0 px-2 py-0.5 text-[10px]">
                  {t('landing.demo.demoBadge', 'Demo')}
                </Badge>
              </div>
              <p className="line-clamp-1 font-display text-base font-bold text-foreground">
                {sample.name}
              </p>
              <p className={`mt-0.5 text-xs font-semibold ${scoreTextClass}`}>{verdictText}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <Badge tone="safe" className="tabular-nums">
                  {safeCount} {t('landing.demo.safe', 'Safe')}
                </Badge>
                <Badge tone="caution" className="tabular-nums">
                  {cautionCount} {t('landing.demo.caution', 'Caution')}
                </Badge>
                {harmfulCount > 0 && (
                  <Badge tone="harmful" className="tabular-nums">
                    {harmfulCount} {t('landing.demo.harmful', 'Harmful')}
                  </Badge>
                )}
                {uncertainCount > 0 && (
                  <Badge tone="unverified" className="tabular-nums">
                    {uncertainCount} {t('landing.demo.uncertain', 'Uncertain')}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Product Preview Image */}
          <div className="mt-3.5 overflow-hidden rounded-[16px] border border-border">
            <ProductImage
              src={sample.imageUrl}
              alt={sample.name}
              category={sample.category}
              brand={active.brandDisplay}
              quantity={sample.quantity || sample.servingSize}
              imageSource={sample.imageSource}
              loading="eager"
              className="h-24 w-full"
            />
          </div>

          {/* Staggered Ingredient Chips appearing one by one */}
          <div className="mt-3 flex min-h-[28px] flex-wrap gap-1.5" aria-live="polite">
            <AnimatePresence mode="popLayout">
              {sample.ingredients.slice(0, 5).map((ing, idx) => (
                <motion.span
                  key={`${sample.id}-${ing.id}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{
                    duration: 0.22,
                    delay: prefersReducedMotion ? 0 : idx * 0.08,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  <Badge
                    tone={
                      ing.safetyLevel === 'harmful'
                        ? 'harmful'
                        : ing.safetyLevel === 'caution'
                          ? 'caution'
                          : ing.safetyLevel === 'unverified'
                            ? 'unverified'
                            : 'safe'
                    }
                    className="max-w-full"
                  >
                    {active.category === 'food' && ing.insNumber
                      ? ing.insNumber
                      : ing.name.replace(/\s*\([^)]*\)/g, '').trim()}
                  </Badge>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>

          {/* Alert & Honest Footer */}
          <div className="mt-3 space-y-2.5">
            <motion.div
              key={`alert-${sample.id}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: prefersReducedMotion ? 0 : 0.16 }}
              className={`flex items-start gap-2.5 rounded-[14px] border px-3 py-2.5 text-xs ${
                active.isUrgent
                  ? 'allergen-alert-pulse border-harmful/40 bg-harmful-soft text-harmful-foreground'
                  : 'border-caution/30 bg-caution-soft text-caution-foreground'
              }`}
            >
              {active.isUrgent ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-harmful" strokeWidth={1.9} aria-hidden="true" />
              ) : (
                <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-caution" strokeWidth={1.9} aria-hidden="true" />
              )}
              <span className="leading-snug">{alertText}</span>
            </motion.div>

            <div className="flex items-center justify-between gap-2 px-1 text-xs">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-muted-foreground">
                <Info className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.9} aria-hidden="true" />
                <span className="truncate">{footerNote}</span>
              </span>
              <Link
                to={`/result/${sample.id}`}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary-text hover:underline"
              >
                <span>{t('landing.demo.openFullReport', 'Open full report')}</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
