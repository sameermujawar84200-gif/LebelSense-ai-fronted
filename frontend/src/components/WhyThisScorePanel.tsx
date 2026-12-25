import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ExplainableScoreResult, ProductCategory } from '../types/ingredient';
import { SCORE_ESTIMATE_DISCLAIMER } from '../utils/score';
import { CategoryBadge } from './CategoryTabs';
import { Card } from './ui';

interface WhyThisScorePanelProps {
  scoreResult: ExplainableScoreResult;
  category?: ProductCategory;
  portionLabel?: string;
}

export function WhyThisScorePanel({
  scoreResult,
  category = 'food',
  portionLabel,
}: WhyThisScorePanelProps) {
  const { t } = useTranslation();
  const ruleBullets = t(`categories.scoringRules.${category}.rules`, {
    returnObjects: true,
    defaultValue: [],
  }) as string[];

  return (
    <Card className="p-6" data-testid="why-this-score-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-foreground">
              {t('result.whyScoreTitle', 'Why This Score?')}
            </h2>
            <CategoryBadge category={category} />
            {portionLabel && (
              <span className="inline-flex items-center rounded-full border border-[#F4D1BD] bg-[#FDECE2] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#A44127] tabular-nums dark:border-[#6A3C2C] dark:bg-[#3A241C] dark:text-[#F6B49F]">
                {portionLabel}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(`categories.scoringRules.${category}.formula`, t('result.whyScoreFormula'))}
          </p>
        </div>

        <span className="rounded-full border border-[#E5D9CC] bg-[#F9F7F5] px-3 py-1 font-mono text-xs font-bold text-foreground tabular-nums dark:border-border dark:bg-secondary">
          90 base → {scoreResult.score}/100
        </span>
      </div>

      {Array.isArray(ruleBullets) && ruleBullets.length > 0 && (
        <div
          data-testid="scoring-rules-strip"
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {ruleBullets.map((rule) => (
            <span
              key={rule}
              className="rounded-full border border-[#DADCE0] bg-[#F1F3F4] px-2.5 py-1 text-[11px] font-medium text-[#3C4043] dark:border-border dark:bg-secondary dark:text-muted-foreground"
            >
              {rule}
            </span>
          ))}
        </div>
      )}

      {/* Easy 2-Column Positives vs Concerns Breakdown */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Positives Column */}
        <section
          aria-label={t('simulator.positivesTitle', 'Positives')}
          data-testid="score-positives-col"
          className="rounded-2xl border border-[#CEEAD6] bg-[#E6F4EA]/70 p-4 dark:border-[#1E4F33] dark:bg-[#132C1E]/55"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#137333] dark:text-[#7CE09F]">
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2.1} aria-hidden="true" />
              <span>{t('simulator.positivesTitle', 'Positives')}</span>
            </h3>
            <span className="rounded-full bg-white/85 px-2 py-0.5 font-mono text-[11px] font-bold text-[#137333] tabular-nums dark:bg-[#1A3B28] dark:text-[#7CE09F]">
              {scoreResult.raisedBy.length}
            </span>
          </div>

          {scoreResult.raisedBy.length === 0 ? (
            <p className="rounded-xl border border-[#CEEAD6]/80 bg-white/70 px-3 py-2.5 text-xs text-muted-foreground dark:border-[#1E4F33] dark:bg-card/60">
              {t('result.noPositiveDrivers', 'No standout positive boosts detected yet.')}
            </p>
          ) : (
            <ul className="space-y-2">
              {scoreResult.raisedBy.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-xl border border-[#CEEAD6]/90 bg-white/95 px-3 py-2.5 shadow-2xs dark:border-[#1E4F33] dark:bg-card/90"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#137333] dark:text-[#7CE09F]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-foreground">{item.label}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {item.reason}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#E6F4EA] px-2 py-0.5 font-mono text-[11px] font-bold text-[#137333] tabular-nums dark:bg-[#1A3B28] dark:text-[#7CE09F]">
                    +{item.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Concerns Column */}
        <section
          aria-label={t('simulator.concernsTitle', 'Concerns')}
          data-testid="score-concerns-col"
          className="rounded-2xl border border-[#FAD2CF] bg-[#FCE8E6]/65 p-4 dark:border-[#662B2B] dark:bg-[#351717]/45"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#C5221F] dark:text-[#F49A98]">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2.1} aria-hidden="true" />
              <span>{t('simulator.concernsTitle', 'Concerns')}</span>
            </h3>
            <span className="rounded-full bg-white/85 px-2 py-0.5 font-mono text-[11px] font-bold text-[#C5221F] tabular-nums dark:bg-[#491E1E] dark:text-[#F49A98]">
              {scoreResult.loweredBy.length}
            </span>
          </div>

          {scoreResult.loweredBy.length === 0 ? (
            <p className="rounded-xl border border-[#FAD2CF]/80 bg-white/70 px-3 py-2.5 text-xs text-muted-foreground dark:border-[#662B2B] dark:bg-card/60">
              {t('result.noNegativeDrivers', 'No major score penalties found.')}
            </p>
          ) : (
            <ul className="space-y-2">
              {scoreResult.loweredBy.map((item) => {
                const isSevere = item.delta <= -10;
                return (
                  <li
                    key={item.id}
                    className={`flex items-start gap-2.5 rounded-xl border bg-white/95 px-3 py-2.5 shadow-2xs dark:bg-card/90 ${
                      isSevere
                        ? 'border-[#FAD2CF] dark:border-[#662B2B]'
                        : 'border-[#FEEFC3] dark:border-[#624B18]'
                    }`}
                  >
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isSevere
                          ? 'text-[#C5221F] dark:text-[#F49A98]'
                          : 'text-[#B06000] dark:text-[#F6D365]'
                      }`}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-foreground">{item.label}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {item.reason}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                        isSevere
                          ? 'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#491E1E] dark:text-[#F49A98]'
                          : 'bg-[#FEF7E0] text-[#B06000] dark:bg-[#433312] dark:text-[#F6D365]'
                      }`}
                    >
                      {item.delta}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Missing information that lowers confidence */}
      {scoreResult.missingInformation && scoreResult.missingInformation.length > 0 && (
        <div
          data-testid="missing-info-panel"
          className="mt-5 rounded-xl border border-[#FEEFC3] bg-[#FEF7E0]/80 p-4 dark:border-[#624B18] dark:bg-[#33270E]/45"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#8A4D00] dark:text-[#F6D365]">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-[#B06000] dark:text-[#F6D365]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{t('result.missingInfoTitle', 'Missing information')}</span>
            </h3>
            <span className="font-mono text-[11px] font-semibold text-[#8A4D00] tabular-nums dark:text-[#F6D365]">
              {t('extras.confidenceLabel')}: {t(`extras.confidence${scoreResult.adjustedConfidence}`)}
            </span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#754200] dark:text-[#F6D365]/90">
            {scoreResult.missingInformation.map((info, idx) => (
              <li key={idx}>{info}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Required informational estimate disclaimer */}
      <div
        role="note"
        data-testid="score-disclaimer-note"
        className="mt-4 flex items-start gap-2 rounded-xl border border-[#E5D9CC] bg-[#F9F7F5] px-3.5 py-2.5 text-xs text-muted-foreground dark:border-border dark:bg-secondary/60"
      >
        <Info
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F6E68] dark:text-[#7CD0C8]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>
          {category === 'food'
            ? t('result.scoreEstimateDisclaimer', scoreResult.disclaimerNote || SCORE_ESTIMATE_DISCLAIMER)
            : t(
                `categories.scoringRules.${category}.disclaimer`,
                scoreResult.disclaimerNote || SCORE_ESTIMATE_DISCLAIMER
              )}
        </span>
      </div>
    </Card>
  );
}
