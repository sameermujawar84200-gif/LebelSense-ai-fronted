import { ArrowRight, Bookmark, BookmarkPlus, Heart, Share2, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ProductImage } from '../components/ProductImage';
import { Badge, Button, Card } from '../components/ui';
import { ProductAnalysis, ProductCategory } from '../types/ingredient';

interface MyShelfPageProps {
  history: ProductAnalysis[];
  onToggleFavorite: (id: string) => void;
}

export function MyShelfPage({ history, onToggleFavorite }: MyShelfPageProps) {
  const { t } = useTranslation();
  const [category, setCategory] = useState<'all' | ProductCategory>('all');

  const favorites = useMemo(
    () => history.filter((item) => item.isFavorite),
    [history]
  );

  const filtered = useMemo(
    () =>
      category === 'all'
        ? favorites
        : favorites.filter((item) => (item.productCategory ?? 'food') === category),
    [favorites, category]
  );

  const recentNonFavorites = useMemo(
    () => history.filter((item) => !item.isFavorite).slice(0, 6),
    [history]
  );

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <Bookmark className="h-5 w-5" />
          <span>{t('suite.menu.myShelf')}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t('suite.shelf.title')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('suite.shelf.subtitle')}
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', t('suite.common.categoryAll')],
              ['food', t('categories.food', { defaultValue: 'Food' })],
              ['cosmetics', t('categories.cosmetics', { defaultValue: 'Cosmetics' })],
              ['supplements', t('categories.supplements', { defaultValue: 'Supplements' })],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                category === key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-secondary/50 text-foreground hover:bg-secondary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-sm font-medium text-muted-foreground tabular-nums">
          {t('suite.shelf.countLabel', { count: filtered.length })}
        </span>
      </div>

      {filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Heart className="h-7 w-7" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-xl font-bold text-foreground">
              {t('suite.shelf.emptyTitle')}
            </h2>
            <p className="text-base text-muted-foreground">{t('suite.shelf.emptyDesc')}</p>
          </div>
          <Link to={history.length > 0 ? '/history' : '/scan'}>
            <Button size="lg" className="min-h-[48px] px-6 text-base">
              {history.length > 0 ? t('suite.menu.history') : t('suite.common.goScan')}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between gap-4 p-5">
              <div className="flex items-start gap-3.5">
                <ProductImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="truncate font-display text-lg font-bold text-foreground">
                    {item.name}
                  </h2>
                  <p className="truncate text-sm text-muted-foreground">{item.brand}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <Badge tone="neutral" className="text-xs capitalize">
                      {item.productCategory ?? 'food'}
                    </Badge>
                    <Badge
                      tone={
                        item.healthScore >= 75
                          ? 'safe'
                          : item.healthScore >= 50
                            ? 'caution'
                            : 'harmful'
                      }
                      className="text-xs tabular-nums"
                    >
                      {item.healthScore}/100
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link to={`/result/${item.id}`} className="flex-1">
                  <Button className="min-h-[44px] w-full text-sm">
                    {t('suite.common.openReport')}
                  </Button>
                </Link>
                <Link to={`/share?id=${item.id}`}>
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label={t('suite.shelf.share')}
                    className="h-[44px] w-[44px]"
                  >
                    <Share2 className="h-4 w-4" />
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t('suite.shelf.remove')}
                  className="h-[44px] w-[44px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  onClick={() => onToggleFavorite(item.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {recentNonFavorites.length > 0 && (
        <section className="space-y-3 pt-2">
          <h2 className="font-display text-xl font-bold text-foreground">
            {t('suite.shelf.quickAddTitle')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recentNonFavorites.map((item) => (
              <Card key={item.id} className="flex items-center justify-between gap-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <ProductImage
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-11 w-11 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-foreground">{item.name}</p>
                    <p className="truncate text-xs text-muted-foreground capitalize">
                      {item.productCategory ?? 'food'} · {item.healthScore}/100
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  className="min-h-[42px] shrink-0 px-3 text-sm"
                  onClick={() => onToggleFavorite(item.id)}
                >
                  <BookmarkPlus className="h-4 w-4" />
                  {t('suite.shelf.add')}
                </Button>
              </Card>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
