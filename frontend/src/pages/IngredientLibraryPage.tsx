import { BookOpen, ExternalLink, Info, Search, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, Input } from '../components/ui';
import { apiListIngredients } from '../services/backendApi';
import { ProductCategory, SafetyLevel } from '../types/ingredient';
import {
  filterIngredientLibrary,
  loadUnifiedIngredientLibrary,
  type LibraryIngredientItem,
} from '../utils/claimVerification';

const PAGE_STEP = 30;

function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function IngredientLibraryPage() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ProductCategory>('all');
  const [safety, setSafety] = useState<'all' | SafetyLevel>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

  const fallbackItems = useMemo(() => loadUnifiedIngredientLibrary(), []);
  const [remoteItems, setRemoteItems] = useState<LibraryIngredientItem[] | null>(null);
  const [remoteTotal, setRemoteTotal] = useState<number>(0);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const [remoteCounts, setRemoteCounts] = useState<{
    all: number;
    food: number;
    cosmetics: number;
    supplements: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void apiListIngredients({
        q: query,
        category,
        safety,
        limit: visibleCount,
        offset: 0,
      }).then((res) => {
        if (!active || !res) return;
        setRemoteItems(
          res.items.map((item) => ({
            id: item.id,
            name: item.name,
            code: item.code,
            category: item.category,
            group: item.group,
            safetyLevel: item.safetyLevel,
            purpose: item.purpose,
            concern: item.concern,
            aliases: item.aliases,
            allergen: item.allergen,
            source: item.source,
            verified: item.verified,
          }))
        );
        setRemoteTotal(res.total);
        setRemoteCounts(res.counts);
      });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, category, safety, visibleCount]);

  const fallbackFiltered = useMemo(
    () => filterIngredientLibrary(fallbackItems, query, category, safety),
    [fallbackItems, query, category, safety]
  );

  const counts = remoteCounts ?? {
    all: fallbackItems.length,
    food: fallbackItems.filter((i) => i.category === 'food').length,
    cosmetics: fallbackItems.filter((i) => i.category === 'cosmetics').length,
    supplements: fallbackItems.filter((i) => i.category === 'supplements').length,
  };

  const displayed = remoteItems ?? fallbackFiltered.slice(0, visibleCount);
  const totalCount = remoteItems ? remoteTotal : fallbackFiltered.length;

  const safetyTone = (level: SafetyLevel) => {
    if (level === 'safe') return 'safe' as const;
    if (level === 'caution') return 'caution' as const;
    if (level === 'harmful') return 'harmful' as const;
    return 'unverified' as const;
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <BookOpen className="h-5 w-5" />
          <span>{t('suite.menu.ingredientLibrary')}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t('suite.library.title')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('suite.library.subtitle')}
        </p>
      </header>

      {!isOnline && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#FEEFC3] bg-[#FEF7E0] px-4 py-2.5 text-xs font-medium text-[#B06000]"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('qaErrors.offlineNoticeLib')}</span>
        </div>
      )}

      <Card className="space-y-4 p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_STEP);
            }}
            placeholder={t('suite.library.searchPlaceholder')}
            aria-label={t('suite.library.searchPlaceholder')}
            className="min-h-[48px] pl-11 text-base"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', t('suite.common.categoryAll'), counts.all],
              ['food', t('categories.food', { defaultValue: 'Food' }), counts.food],
              ['cosmetics', t('categories.cosmetics', { defaultValue: 'Cosmetics' }), counts.cosmetics],
              ['supplements', t('categories.supplements', { defaultValue: 'Supplements' }), counts.supplements],
            ] as const
          ).map(([key, label, count]) => {
            const active = category === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setCategory(key);
                  setVisibleCount(PAGE_STEP);
                }}
                className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-secondary/50 text-foreground hover:bg-secondary'
                }`}
              >
                {label} <span className="ml-1 opacity-80 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', t('suite.library.safetyAll')],
              ['safe', t('suite.library.safetySafe')],
              ['caution', t('suite.library.safetyCaution')],
              ['harmful', t('suite.library.safetyHarmful')],
            ] as const
          ).map(([key, label]) => {
            const active = safety === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSafety(key);
                  setVisibleCount(PAGE_STEP);
                }}
                className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-background text-muted-foreground hover:bg-secondary'
                }`}
              >
                {label}
              </button>
            );
          })}
          <span className="ml-auto text-sm text-muted-foreground tabular-nums">
            {t('suite.common.showing', { shown: displayed.length, total: totalCount })}
          </span>
        </div>

        {category === 'food' && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 text-primary" />
            <span>{t('suite.library.foodNote')}</span>
          </p>
        )}
      </Card>

      {displayed.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-base text-muted-foreground">{t('suite.library.emptySearch')}</p>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {displayed.map((item) => (
              <Card key={item.id} className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-foreground">
                        {item.name}
                      </h2>
                      {item.code && (
                        <Badge tone="neutral" className="font-mono text-xs">
                          {item.code}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground capitalize">
                      {item.category} · {item.group}
                    </p>
                  </div>
                  <Badge tone={safetyTone(item.safetyLevel)} className="shrink-0 capitalize text-xs">
                    {item.safetyLevel === 'unverified'
                      ? t('suite.common.uncertain')
                      : item.safetyLevel}
                  </Badge>
                </div>

                {item.purpose && (
                  <p className="text-base text-foreground">
                    <span className="font-semibold">{t('suite.library.purpose')}:</span>{' '}
                    {item.purpose}
                  </p>
                )}

                {item.concern && (
                  <p className="text-sm text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {t('suite.library.concern')}:
                    </span>{' '}
                    {item.concern}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {item.allergen && (
                    <Badge tone="caution" className="text-xs">
                      {t('suite.library.allergenTag')}
                    </Badge>
                  )}
                  <Badge tone={item.verified ? 'emerald' : 'unverified'} className="text-xs">
                    {item.verified
                      ? t('suite.common.verifiedRef')
                      : t('suite.common.unverifiedDraft')}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {item.source ? (
                      isSafeHttpUrl(item.source) ? (
                        <a
                          href={item.source}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          <span className="break-all">{item.source}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        item.source
                      )
                    ) : (
                      t('suite.library.noSourceListed')
                    )}
                  </span>
                </div>
              </Card>
            ))}
          </div>

          {displayed.length < totalCount && (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                size="lg"
                className="min-h-[48px] px-6 text-base"
                onClick={() => setVisibleCount((c) => c + PAGE_STEP)}
              >
                {t('suite.common.viewAll')} ({totalCount - displayed.length})
              </Button>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
