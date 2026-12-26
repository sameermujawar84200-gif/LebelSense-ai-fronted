import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCategoryBarData,
  buildIngredientDonutData,
  computeGrowthBadge,
  filterRecentActivity,
  formatRelativeTimestamp,
} from './adminAnalytics.ts';
import type { AdminOverviewData, AdminRecentScanRow } from '../services/backendApi.ts';

test('computeGrowthBadge returns accurate honest deltas', () => {
  assert.deepEqual(computeGrowthBadge(0, 0), {
    label: '0 this week',
    tone: 'neutral',
    direction: 'flat',
  });
  assert.deepEqual(computeGrowthBadge(5, 0), {
    label: '+5 this week',
    tone: 'positive',
    direction: 'up',
  });
  assert.deepEqual(computeGrowthBadge(12, 10), {
    label: '+20% this week',
    tone: 'positive',
    direction: 'up',
  });
  assert.deepEqual(computeGrowthBadge(6, 10), {
    label: '-40% this week',
    tone: 'negative',
    direction: 'down',
  });
  assert.deepEqual(computeGrowthBadge(8, 8), {
    label: '0% vs last wk',
    tone: 'neutral',
    direction: 'flat',
  });
});

test('buildIngredientDonutData and buildCategoryBarData compute totals and percentages', () => {
  const overview: AdminOverviewData = {
    usersCount: 4,
    adminsCount: 1,
    totalScans: 10,
    favoritesCount: 3,
    claimChecksCount: 2,
    scansByCategory: { food: 6, cosmetics: 3, supplements: 1 },
    ingredients: {
      all: 500,
      food: 200,
      cosmetics: 150,
      supplements: 150,
      verified: 350,
      unverified: 150,
    },
  };

  const donut = buildIngredientDonutData(overview.ingredients);
  assert.equal(donut.length, 3);
  assert.equal(donut[0].pct, 40);
  assert.equal(donut[1].pct, 30);
  assert.equal(donut[2].pct, 30);

  const emptyDonut = buildIngredientDonutData(undefined);
  assert.equal(emptyDonut[0].pct, 0);

  const bars = buildCategoryBarData(overview);
  assert.equal(bars[0].scans, 6);
  assert.equal(bars[1].scans, 3);
  assert.equal(bars[2].scans, 1);
});

test('filterRecentActivity searches and filters by category and status', () => {
  const rows: AdminRecentScanRow[] = [
    {
      id: '1',
      userId: 'u1',
      userName: 'Sameer',
      userEmail: 'sameer@example.com',
      productName: 'Oat Digestive Biscuits',
      brand: 'Oat & Co',
      category: 'food',
      healthScore: 72,
      status: 'verified',
      scannedAt: '2026-12-26T01:00:00.000Z',
    },
    {
      id: '2',
      userId: 'u2',
      userName: 'Priya',
      userEmail: 'priya@example.com',
      productName: 'Daily Face Wash',
      brand: 'PureSkin',
      category: 'cosmetics',
      healthScore: 41,
      status: 'flagged',
      scannedAt: '2026-12-25T12:00:00.000Z',
    },
  ];

  assert.equal(filterRecentActivity(rows, { query: '', category: 'all', status: 'all' }).length, 2);
  assert.equal(filterRecentActivity(rows, { query: 'priya', category: 'all', status: 'all' }).length, 1);
  assert.equal(filterRecentActivity(rows, { query: '', category: 'food', status: 'all' }).length, 1);
  assert.equal(filterRecentActivity(rows, { query: '', category: 'all', status: 'flagged' }).length, 1);
  assert.equal(filterRecentActivity(rows, { query: 'oat', category: 'cosmetics', status: 'all' }).length, 0);
});

test('formatRelativeTimestamp formats recent and older timestamps clearly', () => {
  const now = Date.parse('2026-12-26T10:00:00.000Z');
  assert.equal(formatRelativeTimestamp('2026-12-26T09:59:30.000Z', now), 'Just now');
  assert.equal(formatRelativeTimestamp('2026-12-26T09:45:00.000Z', now), '15m ago');
  assert.equal(formatRelativeTimestamp('2026-12-26T07:00:00.000Z', now), '3h ago');
  assert.equal(formatRelativeTimestamp('2026-12-24T10:00:00.000Z', now), '2d ago');
  assert.equal(formatRelativeTimestamp('not-a-date', now), '—');
});
