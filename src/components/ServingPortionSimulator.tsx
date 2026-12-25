import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ProductAnalysis } from '../types/ingredient';
import {
  formatNutrientDisplay,
  NOT_AVAILABLE_LABEL,
} from '../utils/nutritionNormalization';
import {
  clampPortionMultiplier,
  getNutriGrade,
  PORTION_MAX_MULTIPLIER,
  PORTION_MIN_MULTIPLIER,
  PORTION_PRESETS,
  PORTION_STEP,
  simulateNutrientsForPortion,
} from '../utils/portionSimulator';

interface ServingPortionSimulatorProps {
  product: ProductAnalysis;
  multiplier: number;
  onMultiplierChange: (next: number) => void;
  liveScore: number;
  baselineScore: number;
}

export function ServingPortionSimulator({
  product,
  multiplier,
  onMultiplierChange,
  liveScore,
  baselineScore,
}: ServingPortionSimulatorProps) {
  const { t } = useTranslation();
  const safeMultiplier = clampPortionMultiplier(multiplier);
  const simulated = simulateNutrientsForPortion(product, safeMultiplier);
  const liveGrade = getNutriGrade(liveScore);
  const scoreDelta = Math.round(liveScore) - Math.round(baselineScore);

  const sliderProgressPct =
    ((safeMultiplier - PORTION_MIN_MULTIPLIER) /
      (PORTION_MAX_MULTIPLIER - PORTION_MIN_MULTIPLIER)) *
    100;

  const handleGramsChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = Number.parseFloat(e.target.value);
    if (!Number.isFinite(raw) || raw <= 0 || !simulated.servingGrams) return;
    onMultiplierChange(clampPortionMultiplier(raw / simulated.servingGrams));
  };

  return (
    <div className="space-y-5" data-testid="serving-portion-simulator">
      {/* Live Slider & Preset Controls */}
      <div className="space-y-3.5 rounded-2xl border border-[#E5D9CC] bg-[#F9F7F5] p-4 dark:border-border dark:bg-secondary/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E6F2F1] text-[#1F6E68] dark:bg-[#17302E] dark:text-[#7CD0C8]">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold text-foreground">
                {t('simulator.title', 'Serving & Portion Simulator')}
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {simulated.scaledGrams !== null
                  ? `${safeMultiplier}× = ${simulated.scaledGrams} ${simulated.servingUnit}`
                  : `${safeMultiplier}× ${t('simulator.servingWord', 'serving')}`}
                {product.servingSize ? ` · ${t('simulator.baseLabel', 'Base')}: ${product.servingSize}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              data-testid="simulator-live-score"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums ${liveGrade.softBgClass} ${liveGrade.textClass}`}
            >
              <span>{liveGrade.letter}</span>
              <span aria-hidden="true">·</span>
              <span>{Math.round(liveScore)}/100</span>
              {scoreDelta !== 0 && (
                <span className="opacity-85">
                  ({scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta})
                </span>
              )}
            </span>
            {Math.abs(safeMultiplier - 1) > 0.01 && (
              <button
                type="button"
                onClick={() => onMultiplierChange(1)}
                aria-label={t('simulator.resetBtn', 'Reset to 1x standard serving')}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E5D9CC] bg-card text-muted-foreground transition-colors hover:text-foreground dark:border-border"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Preset Quick-Select Buttons */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('simulator.presetsAria', 'Serving size presets')}>
          {PORTION_PRESETS.map((preset) => {
            const isActive = Math.abs(safeMultiplier - preset.value) < 0.01;
            return (
              <button
                key={preset.value}
                type="button"
                data-testid={`portion-preset-${preset.value}`}
                aria-pressed={isActive}
                onClick={() => onMultiplierChange(preset.value)}
                className={`min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-all active:scale-[0.97] ${
                  isActive
                    ? 'border-[#F4D1BD] bg-[#FDECE2] text-[#A44127] shadow-2xs dark:border-[#6A3C2C] dark:bg-[#3A241C] dark:text-[#F6B49F]'
                    : 'border-[#E5D9CC] bg-card text-foreground/85 hover:border-[#1F6E68]/45 hover:text-[#1F6E68] dark:border-border dark:bg-card dark:hover:text-[#7CD0C8]'
                }`}
              >
                {t(preset.labelKey, preset.fallbackLabel)}
              </button>
            );
          })}
        </div>

        {/* Live Range Slider + Optional Custom Grams Input */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="relative flex h-9 min-w-[180px] flex-1 items-center">
            <div className="pointer-events-none absolute inset-x-0 h-2.5 overflow-hidden rounded-full bg-[#E5DDD2] dark:bg-muted">
              <div
                className="h-full rounded-full bg-[#1F6E68] transition-[width] duration-75 dark:bg-[#4FB3AA]"
                style={{ width: `${Math.max(0, Math.min(100, sliderProgressPct))}%` }}
              />
            </div>
            <input
              type="range"
              data-testid="portion-slider"
              aria-label={t('simulator.sliderAria', 'Adjust serving multiplier')}
              min={PORTION_MIN_MULTIPLIER}
              max={PORTION_MAX_MULTIPLIER}
              step={PORTION_STEP}
              value={safeMultiplier}
              onChange={(e) => onMultiplierChange(clampPortionMultiplier(Number(e.target.value)))}
              className="relative z-10 h-9 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[#D96548] [&::-moz-range-thumb]:shadow-md [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#D96548] [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:active:scale-110"
            />
          </div>

          {simulated.servingGrams !== null && (
            <label className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E5D9CC] bg-card px-2.5 py-1.5 text-xs dark:border-border">
              <span className="font-medium text-muted-foreground">
                {t('simulator.customLabel', 'Custom')}
              </span>
              <input
                type="number"
                data-testid="portion-grams-input"
                aria-label={t('simulator.customGramsAria', `Custom portion in ${simulated.servingUnit}`)}
                min={Math.max(1, Math.round(simulated.servingGrams * PORTION_MIN_MULTIPLIER))}
                max={Math.round(simulated.servingGrams * PORTION_MAX_MULTIPLIER)}
                step={5}
                value={simulated.scaledGrams ?? ''}
                onChange={handleGramsChange}
                className="w-14 bg-transparent text-right font-mono text-xs font-bold text-foreground tabular-nums focus:outline-none"
              />
              <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                {simulated.servingUnit}
              </span>
            </label>
          )}
        </div>

        <div className="relative h-4 font-mono text-[10px] font-medium text-muted-foreground tabular-nums sm:mr-[126px]">
          <span className="absolute left-0">{PORTION_MIN_MULTIPLIER}×</span>
          <span className="absolute left-[27.3%] -translate-x-1/2">1×</span>
          <span className="absolute left-[63.6%] -translate-x-1/2">2×</span>
          <span className="absolute right-0">{PORTION_MAX_MULTIPLIER}×</span>
        </div>
      </div>

      {/* Live Daily-Limit Progress Bars */}
      <div className="space-y-3.5" data-testid="simulated-nutrient-bars">
        {simulated.rows.map((row) => {
          const barColor = row.missingOnPack
            ? 'bg-muted-foreground/25'
            : row.status === 'safe'
              ? 'bg-[#137333] dark:bg-[#38B05C]'
              : row.status === 'caution'
                ? 'bg-[#D49A00] dark:bg-[#E0A914]'
                : 'bg-[#C5221F] dark:bg-[#DC3D3A]';

          const badgeColor = row.missingOnPack
            ? 'bg-[#F1F3F4] text-[#3C4043] dark:bg-secondary dark:text-muted-foreground'
            : row.status === 'safe'
              ? 'bg-[#E6F4EA] text-[#137333] dark:bg-[#132C1E] dark:text-[#7CE09F]'
              : row.status === 'caution'
                ? 'bg-[#FEF7E0] text-[#9A6700] dark:bg-[#33270E] dark:text-[#F6D365]'
                : 'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#351717] dark:text-[#F49A98]';

          const pctLabel = row.isPositiveTarget
            ? t('simulator.dailyTargetPct', {
                pct: row.dailyLimitPct,
                defaultValue: `${row.dailyLimitPct}% target`,
              })
            : t('simulator.dailyLimitPct', {
                pct: row.dailyLimitPct,
                defaultValue: `${row.dailyLimitPct}% limit`,
              });

          return (
            <div key={row.key} className="space-y-1.5" data-testid={`nutrient-row-${row.key}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{row.label}</span>
                  {!row.missingOnPack && (
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${badgeColor}`}
                    >
                      {pctLabel}
                    </span>
                  )}
                </div>

                <div className="text-right font-mono text-xs tabular-nums">
                  {row.missingOnPack || row.scaledValue === null ? (
                    <span className="font-sans text-[11px] italic text-muted-foreground">
                      {t('result.notAvailableOnPack', NOT_AVAILABLE_LABEL)}
                    </span>
                  ) : (
                    <>
                      <span
                        data-testid={`nutrient-value-${row.key}`}
                        className="font-bold text-foreground"
                      >
                        {formatNutrientDisplay(row.scaledValue, row.unit, false)}
                      </span>
                      {row.dailyLimit > 0 && (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          / {row.dailyLimit} {row.unit}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div
                role="progressbar"
                aria-label={`${row.label} ${row.isPositiveTarget ? 'daily target' : 'daily limit'}`}
                aria-valuenow={Math.min(100, row.dailyLimitPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#ECE8E3] dark:bg-muted"
              >
                <div
                  className={`h-full rounded-full transition-[width,background-color] duration-200 ${barColor}`}
                  style={{
                    width: row.missingOnPack ? '0%' : `${Math.max(row.barWidthPct, 2)}%`,
                  }}
                />
              </div>
              {row.overLimit && (
                <p className="text-[11px] font-semibold text-[#C5221F] dark:text-[#F49A98]">
                  {t('simulator.exceedsDailyLimit', 'Exceeds 100% of daily recommended limit at this portion.')}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
