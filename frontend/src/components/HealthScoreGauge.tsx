import { motion, useReducedMotion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getNutriGrade, NUTRI_GRADE_SCALE } from '../utils/portionSimulator';

interface HealthScoreGaugeProps {
  score: number;
  size?: number;
  verdict?: string;
  baselineScore?: number;
  portionLabel?: string;
  layout?: 'stacked' | 'horizontal';
}

export function HealthScoreGauge({
  score,
  size = 168,
  verdict,
  baselineScore,
  portionLabel,
  layout = 'stacked',
}: HealthScoreGaugeProps) {
  const { t } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const grade = getNutriGrade(clamped);

  const prevValueRef = useRef<number>(clamped);
  const [displayValue, setDisplayValue] = useState(clamped);

  useEffect(() => {
    const startVal = prevValueRef.current;
    prevValueRef.current = clamped;

    if (prefersReducedMotion || startVal === clamped) {
      setDisplayValue(clamped);
      return;
    }

    let rafId = 0;
    const duration = Math.abs(clamped - startVal) > 25 ? 520 : 280;
    const startTime = performance.now();
    const delta = clamped - startVal;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(startVal + delta * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clamped, prefersReducedMotion]);

  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const gradeLabels: Record<string, string> = {
    A: t('simulator.gradeA', 'Excellent'),
    B: t('simulator.gradeB', 'Good'),
    C: t('simulator.gradeC', 'Moderate'),
    D: t('simulator.gradeD', 'Limit'),
    E: t('simulator.gradeE', 'Avoid'),
  };

  const localizedGradeLabel = gradeLabels[grade.letter] || grade.label;
  const scoreDelta =
    typeof baselineScore === 'number' ? clamped - Math.round(baselineScore) : 0;

  const fallbackVerdict =
    grade.letter === 'A'
      ? t('elevation.verdictHintGood', 'Mostly clean ingredients with low additive load.')
      : grade.letter === 'B'
        ? t('simulator.verdictB', 'Good for regular use with mostly balanced ingredients.')
        : grade.letter === 'C'
          ? t(
              'elevation.verdictHintOccasional',
              'Good for occasional consumption — watch serving size and sugar.'
            )
          : t(
              'elevation.verdictHintAvoid',
              'Best to limit due to high sugar, sodium, or flagged additives.'
            );

  const displayedVerdict = verdict || fallbackVerdict;

  const gaugeCircle = (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-full border p-2 transition-colors duration-300 ${grade.softBgClass}`}
      style={{ width: size + 18, height: size + 18 }}
      role="img"
      aria-label={`${t('result.scoreLabel')}: ${clamped} out of 100 — Grade ${grade.letter} (${localizedGradeLabel})`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-[#E5D9CC]/80 dark:stroke-border"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          stroke={grade.strokeColor}
          strokeDasharray={circumference}
          initial={prefersReducedMotion ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ type: 'spring', stiffness: 95, damping: 20, mass: 0.8 }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          data-testid="health-score-value"
          className="font-display text-[44px] font-extrabold leading-none tracking-tight text-foreground tabular-nums sm:text-5xl"
        >
          {displayValue}
        </span>
        <span className="mt-1 font-mono text-xs font-semibold text-muted-foreground tabular-nums">
          / 100
        </span>
        {scoreDelta !== 0 && (
          <span
            data-testid="health-score-delta"
            className={`mt-1 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
              scoreDelta > 0
                ? 'bg-[#E6F4EA] text-[#137333] dark:bg-[#132C1E] dark:text-[#7CE09F]'
                : 'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#351717] dark:text-[#F49A98]'
            }`}
          >
            {scoreDelta > 0 ? (
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
            )}
            {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta}
          </span>
        )}
      </div>
    </div>
  );

  const gradeBadgeRow = (
    <div className="flex flex-wrap items-center gap-2">
      <div
        data-testid="nutri-grade-badge"
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold shadow-xs ${grade.badgeClass}`}
      >
        <span className="font-display text-sm font-extrabold leading-none">
          {grade.letter}
        </span>
        <span className="h-3 w-px bg-current/35" aria-hidden="true" />
        <span>{localizedGradeLabel}</span>
      </div>
      {portionLabel && (
        <span className="inline-flex items-center rounded-full border border-[#E5D9CC] bg-[#F9F7F5] px-2.5 py-1 font-mono text-[11px] font-semibold text-muted-foreground tabular-nums dark:border-border dark:bg-secondary">
          {portionLabel}
        </span>
      )}
    </div>
  );

  const gradeScaleStrip = (
    <div
      className="flex items-center gap-1"
      aria-label={t('simulator.gradeScaleLabel', 'Nutri-Grade scale from A (Excellent) to E (Avoid)')}
    >
      {NUTRI_GRADE_SCALE.map((step) => {
        const isActive = step.letter === grade.letter;
        return (
          <span
            key={step.letter}
            title={`${step.letter} — ${gradeLabels[step.letter] || step.label}`}
            className={`flex items-center justify-center rounded-md font-display text-[11px] font-extrabold transition-all duration-200 ${
              isActive
                ? 'h-7 w-9 text-white shadow-sm ring-2 ring-foreground/20 dark:ring-white/30'
                : 'h-5 w-6 text-white/90 opacity-55'
            }`}
            style={{ backgroundColor: step.stripHex }}
          >
            {step.letter}
          </span>
        );
      })}
    </div>
  );

  if (layout === 'horizontal') {
    return (
      <div className="flex w-full flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6">
        {gaugeCircle}
        <div className="flex min-w-0 flex-1 flex-col items-center text-center sm:items-start sm:text-left">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1F6E68] dark:text-[#7CD0C8]">
            {t('result.scoreLabel', 'Health Score')}
          </p>
          <div className="mt-2">{gradeBadgeRow}</div>
          <p
            data-testid="health-score-verdict"
            className="mt-2.5 max-w-[38ch] text-sm font-semibold leading-snug text-foreground sm:text-[15px]"
          >
            {displayedVerdict}
          </p>
          <div className="mt-3">{gradeScaleStrip}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center">
      {gaugeCircle}
      <div className="mt-4">{gradeBadgeRow}</div>
      <div className="mt-2.5">{gradeScaleStrip}</div>
      <p
        data-testid="health-score-verdict"
        className="mt-2.5 max-w-[260px] text-xs font-medium leading-relaxed text-muted-foreground"
      >
        {displayedVerdict}
      </p>
      <p className="mt-1 text-[11px] font-medium text-muted-foreground/80">
        {t('result.scoreLabel')}
      </p>
    </div>
  );
}
