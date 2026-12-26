import type { AdminOverviewData, AdminRecentScanRow } from '../services/backendApi';
import type { ProductCategory } from '../types/ingredient';

export interface GrowthBadgeInfo {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
  direction: 'up' | 'down' | 'flat';
}

export interface CategoryDonutDatum {
  key: ProductCategory;
  name: string;
  value: number;
  pct: number;
  color: string;
}

export interface CategoryBarDatum {
  key: ProductCategory;
  name: string;
  scans: number;
  ingredients: number;
  color: string;
}

export const CATEGORY_CHART_COLORS: Record<ProductCategory, string> = {
  food: '#D96548',
  cosmetics: '#1F6E68',
  supplements: '#D97706',
};

/**
 * Formats an honest week-over-week badge from real database counts.
 */
export function computeGrowthBadge(current: number, previous: number): GrowthBadgeInfo {
  const cur = Math.max(0, Math.round(current || 0));
  const prev = Math.max(0, Math.round(previous || 0));

  if (cur === 0 && prev === 0) {
    return { label: '0 this week', tone: 'neutral', direction: 'flat' };
  }
  if (prev === 0 && cur > 0) {
    return { label: `+${cur} this week`, tone: 'positive', direction: 'up' };
  }
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct > 0) {
    return { label: `+${pct}% this week`, tone: 'positive', direction: 'up' };
  }
  if (pct < 0) {
    return { label: `${pct}% this week`, tone: 'negative', direction: 'down' };
  }
  return { label: '0% vs last wk', tone: 'neutral', direction: 'flat' };
}

export function buildIngredientDonutData(
  ingredients?: AdminOverviewData['ingredients']
): CategoryDonutDatum[] {
  const food = ingredients?.food ?? 0;
  const cosmetics = ingredients?.cosmetics ?? 0;
  const supplements = ingredients?.supplements ?? 0;
  const total = food + cosmetics + supplements;

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  return [
    { key: 'food', name: 'Food', value: food, pct: pct(food), color: CATEGORY_CHART_COLORS.food },
    {
      key: 'cosmetics',
      name: 'Cosmetics',
      value: cosmetics,
      pct: pct(cosmetics),
      color: CATEGORY_CHART_COLORS.cosmetics,
    },
    {
      key: 'supplements',
      name: 'Supplements',
      value: supplements,
      pct: pct(supplements),
      color: CATEGORY_CHART_COLORS.supplements,
    },
  ];
}

export function buildCategoryBarData(overview: AdminOverviewData | null): CategoryBarDatum[] {
  return [
    {
      key: 'food',
      name: 'Food',
      scans: overview?.scansByCategory.food ?? 0,
      ingredients: overview?.ingredients.food ?? 0,
      color: CATEGORY_CHART_COLORS.food,
    },
    {
      key: 'cosmetics',
      name: 'Cosmetics',
      scans: overview?.scansByCategory.cosmetics ?? 0,
      ingredients: overview?.ingredients.cosmetics ?? 0,
      color: CATEGORY_CHART_COLORS.cosmetics,
    },
    {
      key: 'supplements',
      name: 'Supplements',
      scans: overview?.scansByCategory.supplements ?? 0,
      ingredients: overview?.ingredients.supplements ?? 0,
      color: CATEGORY_CHART_COLORS.supplements,
    },
  ];
}

export function filterRecentActivity(
  rows: AdminRecentScanRow[],
  options: {
    query: string;
    category: 'all' | ProductCategory;
    status: 'all' | 'verified' | 'flagged';
  }
): AdminRecentScanRow[] {
  const cleanQ = options.query.trim().toLowerCase();
  return rows.filter((row) => {
    if (options.category !== 'all' && row.category !== options.category) return false;
    if (options.status !== 'all' && row.status !== options.status) return false;
    if (!cleanQ) return true;
    const haystack = `${row.userName} ${row.userEmail} ${row.productName} ${row.brand} ${row.category}`.toLowerCase();
    return haystack.includes(cleanQ);
  });
}

export function formatRelativeTimestamp(iso: string, nowMs = Date.now()): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  const diffSec = Math.max(0, Math.round((nowMs - parsed) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
