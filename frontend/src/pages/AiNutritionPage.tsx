import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  HeartPulse,
  Info,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { SavedScanPicker } from '../components/SavedScanPicker';
import { Badge, Button, Card } from '../components/ui';
import { ProductAnalysis } from '../types/ingredient';
import { analyzeProductNutrition } from '../utils/claimVerification';

interface AiNutritionPageProps {
  history: ProductAnalysis[];
}

export function AiNutritionPage({ history }: AiNutritionPageProps) {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get('id') || history[0]?.id || '';
  const [selectedId, setSelectedId] = useState(initialId);

  const selectedProduct = useMemo(
    () => history.find((item) => item.id === selectedId) || history[0] || null,
    [history, selectedId]
  );

  const insight = useMemo(
    () => (selectedProduct ? analyzeProductNutrition(selectedProduct) : null),
    [selectedProduct]
  );

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <HeartPulse className="h-5 w-5" />
          <span>{t('suite.menu.aiNutrition')}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t('suite.nutrition.title')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('suite.nutrition.subtitle')}
        </p>
      </header>

      <SavedScanPicker
        history={history}
        selectedId={selectedProduct?.id || ''}
        onSelect={setSelectedId}
      />

      {selectedProduct && insight && (
        <>
          {!insight.applicable ? (
            <Card className="space-y-4 border-amber-500/40 bg-amber-50/70 p-6 dark:bg-amber-950/20">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-bold text-foreground">
                    {selectedProduct.name}
                  </h2>
                  <p className="text-base text-muted-foreground">
                    {t(insight.disclaimerKey)}
                  </p>
                </div>
              </div>
              <Link to={`/result/${selectedProduct.id}`}>
                <Button size="lg" variant="secondary" className="min-h-[46px] text-base">
                  {t('suite.common.openReport')}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="space-y-5">
              <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-foreground">
                      {selectedProduct.name}
                    </h2>
                    <Badge tone="neutral" className="text-sm capitalize">
                      {insight.category}
                    </Badge>
                  </div>
                  <p className="text-base text-muted-foreground">
                    {selectedProduct.brand} · {t('categories.servingLabel', { defaultValue: 'Serving' })}:{' '}
                    {selectedProduct.servingSize || '—'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Link to={`/recommendations?id=${selectedProduct.id}`}>
                    <Button variant="secondary" className="min-h-[46px] px-4 text-base">
                      <Sparkles className="h-4 w-4" />
                      {t('suite.menu.recommendations')}
                    </Button>
                  </Link>
                  <Link to={`/result/${selectedProduct.id}`}>
                    <Button className="min-h-[46px] px-4 text-base">
                      {t('suite.common.openReport')}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </Card>

              <div className="grid gap-5 md:grid-cols-2">
                <Card className="space-y-4 border-emerald-500/30 p-6">
                  <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-6 w-6 shrink-0" />
                    <h3 className="font-display text-xl font-bold">
                      {t('suite.nutrition.strengthsTitle')}
                    </h3>
                  </div>
                  {insight.strengths.length === 0 ? (
                    <p className="text-base text-muted-foreground">
                      {t('suite.nutrition.noStrengths')}
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {insight.strengths.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-start justify-between gap-3 rounded-xl bg-emerald-500/10 px-4 py-3"
                        >
                          <span className="text-base font-medium text-foreground">
                            {t(item.titleKey)}
                          </span>
                          <span className="shrink-0 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                            {item.detail}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card className="space-y-4 border-amber-500/30 p-6">
                  <div className="flex items-center gap-2.5 text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-6 w-6 shrink-0" />
                    <h3 className="font-display text-xl font-bold">
                      {t('suite.nutrition.concernsTitle')}
                    </h3>
                  </div>
                  {insight.concerns.length === 0 ? (
                    <p className="text-base text-muted-foreground">
                      {t('suite.nutrition.noConcerns')}
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {insight.concerns.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-col gap-1 rounded-xl bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <span className="text-base font-medium text-foreground">
                            {t(item.titleKey)}
                          </span>
                          <span className="font-mono text-sm font-semibold text-amber-800 dark:text-amber-300">
                            {item.detail}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>

              {insight.missingNotes.length > 0 && (
                <Card className="space-y-3 border-border bg-secondary/40 p-5">
                  <h3 className="font-display text-lg font-bold text-foreground">
                    {t('suite.nutrition.missingTitle')}
                  </h3>
                  <ul className="list-disc space-y-1.5 pl-5 text-base text-muted-foreground">
                    {insight.missingNotes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </Card>
              )}

              <Card className="flex items-start gap-3 border-border bg-muted/40 p-5">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <p className="text-base text-muted-foreground">{t(insight.disclaimerKey)}</p>
              </Card>
            </div>
          )}
        </>
      )}
    </main>
  );
}
