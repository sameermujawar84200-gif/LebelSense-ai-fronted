import {
  ArrowRight,
  CheckSquare,
  Info,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { SavedScanPicker } from '../components/SavedScanPicker';
import { Badge, Button, Card } from '../components/ui';
import { ProductAnalysis, UserProfilePreferences } from '../types/ingredient';
import { getSameCategoryCriteriaRecommendations } from '../utils/claimVerification';

interface RecommendationsPageProps {
  history: ProductAnalysis[];
  profile: UserProfilePreferences;
}

export function RecommendationsPage({ history, profile }: RecommendationsPageProps) {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get('id') || history[0]?.id || '';
  const [selectedId, setSelectedId] = useState(initialId);

  const selectedProduct = useMemo(
    () => history.find((item) => item.id === selectedId) || history[0] || null,
    [history, selectedId]
  );

  const rec = useMemo(
    () =>
      selectedProduct
        ? getSameCategoryCriteriaRecommendations(selectedProduct, profile)
        : null,
    [selectedProduct, profile]
  );

  const categoryLabel = rec
    ? rec.category === 'cosmetics'
      ? t('categories.cosmetics', { defaultValue: 'Cosmetics' })
      : rec.category === 'supplements'
        ? t('categories.supplements', { defaultValue: 'Supplements' })
        : t('categories.food', { defaultValue: 'Food' })
    : '';

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <Sparkles className="h-5 w-5" />
          <span>{t('suite.menu.recommendations')}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t('suite.recommendations.title')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('suite.recommendations.subtitle')}
        </p>
      </header>

      <SavedScanPicker
        history={history}
        selectedId={selectedProduct?.id || ''}
        onSelect={setSelectedId}
      />

      {selectedProduct && rec && (
        <div className="space-y-5">
          <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-foreground">
                  {selectedProduct.name}
                </h2>
                <Badge tone="neutral" className="text-sm">
                  {categoryLabel}
                </Badge>
              </div>
              <p className="text-base text-muted-foreground">
                {t('suite.recommendations.sameCategoryNote', { category: categoryLabel })}
              </p>
            </div>
            <Link to={`/result/${selectedProduct.id}`}>
              <Button variant="secondary" className="min-h-[46px] px-4 text-base">
                {t('suite.common.openReport')}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <Card className="space-y-4 border-[#F2DFCE] p-6 dark:border-border">
              <div className="flex items-center gap-2.5 text-primary-text">
                <CheckSquare className="h-6 w-6 shrink-0" />
                <h3 className="font-display text-xl font-bold text-foreground">
                  {t('suite.recommendations.lookForTitle', { category: categoryLabel })}
                </h3>
              </div>
              <ul className="space-y-3">
                {rec.lookFor.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl bg-secondary px-4 py-3 text-base leading-relaxed text-foreground"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="space-y-4 border-rose-500/30 p-6">
              <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400">
                <ShieldAlert className="h-6 w-6 shrink-0" />
                <h3 className="font-display text-xl font-bold">
                  {t('suite.recommendations.avoidTitle')}
                </h3>
              </div>
              <ul className="space-y-3">
                {rec.avoid.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl bg-rose-500/10 px-4 py-3 text-base leading-relaxed text-foreground"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <Card className="space-y-3 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-foreground">
                <UserCheck className="h-5 w-5 text-primary" />
                <h3 className="font-display text-lg font-bold">
                  {t('suite.recommendations.profileApplied')}
                </h3>
              </div>
              <Link to="/family">
                <Button variant="outline" className="min-h-[44px] px-4 text-sm">
                  {t('suite.recommendations.editProfile')}
                </Button>
              </Link>
            </div>
            {rec.profileNotes.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {rec.profileNotes.map((note) => (
                  <Badge key={note} tone="emerald" className="px-3 py-1.5 text-sm">
                    {note}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="flex items-start gap-2 text-base text-muted-foreground">
                <Info className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{t('suite.recommendations.noProfileFilters')}</span>
              </p>
            )}
          </Card>
        </div>
      )}
    </main>
  );
}
