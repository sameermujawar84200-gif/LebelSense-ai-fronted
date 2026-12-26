import { ChevronLeft, ChevronRight, Leaf, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Badge, Card } from './ui';

export interface HealthierAlternativeItem {
  id: string;
  name: string;
  reason: string;
  score: number;
  imageUrl?: string;
  linkedProductId?: string;
}

interface HealthierAlternativesProps {
  currentProductId: string;
  alternatives: HealthierAlternativeItem[];
}

export function HealthierAlternatives({
  currentProductId,
  alternatives,
}: HealthierAlternativesProps) {
  const { t } = useTranslation();
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [failedAltImgs, setFailedAltImgs] = useState<Record<string, boolean>>({});

  if (alternatives.length === 0) return null;

  return (
    <Card className="p-6" data-testid="healthier-alternatives-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-foreground">
              {t('extras.alternativesTitle')}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t('extras.alternativesDesc')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={t('elevation.carouselPrev', 'Previous alternatives')}
            onClick={() => carouselRef.current?.scrollBy({ left: -290, behavior: 'smooth' })}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t('elevation.carouselNext', 'Next alternatives')}
            onClick={() => carouselRef.current?.scrollBy({ left: 290, behavior: 'smooth' })}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={carouselRef}
        className="no-scrollbar mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
      >
        {alternatives.map((alt) => {
          const showImg = Boolean(alt.imageUrl) && !failedAltImgs[alt.id];
          return (
            <div
              key={alt.id}
              className="flex w-[264px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[20px] border border-border bg-muted/35 transition-shadow hover:shadow-[var(--shadow-soft)] sm:w-[280px]"
            >
              <div>
                <div className="relative h-36 w-full overflow-hidden bg-muted">
                  {showImg ? (
                    <img
                      src={alt.imageUrl}
                      alt={alt.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedAltImgs((prev) => ({ ...prev, [alt.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#FCEEE3] to-[#F7D7C2]/70 text-primary dark:from-[#3A241C] dark:to-[#2B1D17]">
                      <Leaf className="h-8 w-8" strokeWidth={1.6} aria-hidden="true" />
                    </div>
                  )}
                  <div className="absolute right-2.5 top-2.5">
                    <Badge tone="safe" className="shadow-sm tabular-nums">
                      {alt.score}/100
                    </Badge>
                  </div>
                </div>

                <div className="p-4 pb-2">
                  <h3 className="font-display text-sm font-bold text-foreground">
                    {alt.name}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {alt.reason}
                  </p>
                </div>
              </div>

              {alt.linkedProductId && (
                <div className="flex items-center gap-2 px-4 pb-4 pt-2">
                  <Link
                    to={`/compare?a=${encodeURIComponent(currentProductId)}`}
                    className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-muted"
                  >
                    {t('extras.compareAlternativeBtn')}
                  </Link>
                  <Link
                    to={`/result/${encodeURIComponent(alt.linkedProductId)}`}
                    className="bg-gradient-brand inline-flex h-8 flex-1 items-center justify-center rounded-lg px-2.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-95"
                  >
                    {t('extras.viewAlternativeBtn')}
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
