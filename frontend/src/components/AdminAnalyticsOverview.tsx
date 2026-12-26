import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Minus,
  ScanLine,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminOverviewData } from '../services/backendApi';
import type { ProductCategory } from '../types/ingredient';
import {
  buildCategoryBarData,
  buildIngredientDonutData,
  CATEGORY_CHART_COLORS,
  computeGrowthBadge,
  filterRecentActivity,
  formatRelativeTimestamp,
  type GrowthBadgeInfo,
} from '../utils/adminAnalytics';
import { Button, Card, Input } from './ui';

interface AdminAnalyticsOverviewProps {
  overview: AdminOverviewData | null;
  loading?: boolean;
  onNavigateTab: (tab: 'ingredients' | 'users') => void;
}

type ScanChartMode = 'daily' | 'category';

function GrowthBadge({ info }: { info: GrowthBadgeInfo }) {
  const toneClass =
    info.tone === 'positive'
      ? 'border-safe-border bg-safe-soft text-safe-foreground'
      : info.tone === 'negative'
        ? 'border-harmful-border bg-harmful-soft text-harmful-foreground'
        : 'border-border bg-muted text-muted-foreground';

  const Icon =
    info.direction === 'up' ? TrendingUp : info.direction === 'down' ? TrendingDown : Minus;

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${toneClass}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{info.label}</span>
    </span>
  );
}

function MiniSparkline({
  values,
  stroke,
  gradientId,
}: {
  values: number[];
  stroke: string;
  gradientId: string;
}) {
  const data = useMemo(() => {
    const safe = values.length > 0 ? values : [0, 0, 0, 0, 0, 0, 0];
    return safe.map((v, idx) => ({ idx, value: v }));
  }, [values]);

  return (
    <div className="h-10 w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={stroke} stopOpacity={0.28} />
              <stop offset="95%" stopColor={stroke} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={stroke}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartTooltipCard({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; payload?: { pct?: number } }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs shadow-lg">
      {label && <p className="mb-1.5 font-display font-bold text-foreground">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || '#D96548' }}
                aria-hidden="true"
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              {entry.value ?? 0}
              {typeof entry.payload?.pct === 'number' ? ` (${entry.payload.pct}%)` : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function categoryLabel(cat: ProductCategory): string {
  if (cat === 'cosmetics') return 'Cosmetics';
  if (cat === 'supplements') return 'Supplements';
  return 'Food';
}

function categoryDotClass(cat: ProductCategory): string {
  if (cat === 'cosmetics') return 'text-teal-brand bg-teal-soft border-teal-border';
  if (cat === 'supplements') return 'text-caution-foreground bg-caution-soft border-caution-border';
  return 'text-[#B34B31] bg-[#FDECE2] border-[#F2CBB8] dark:text-[#F6B49F] dark:bg-[#D96548]/18 dark:border-[#D96548]/35';
}

export function AdminAnalyticsOverview({
  overview,
  loading = false,
  onNavigateTab,
}: AdminAnalyticsOverviewProps) {
  const { t } = useTranslation();
  const [chartMode, setChartMode] = useState<ScanChartMode>('daily');
  const [activityQuery, setActivityQuery] = useState('');
  const [activityCategory, setActivityCategory] = useState<'all' | ProductCategory>('all');
  const [activityStatus, setActivityStatus] = useState<'all' | 'verified' | 'flagged'>('all');

  const growth = overview?.weeklyGrowth;
  const usersBadge = computeGrowthBadge(growth?.usersThisWeek ?? 0, growth?.usersPrevWeek ?? 0);
  const scansBadge = computeGrowthBadge(growth?.scansThisWeek ?? 0, growth?.scansPrevWeek ?? 0);
  const claimsBadge = computeGrowthBadge(
    growth?.claimChecksThisWeek ?? 0,
    growth?.claimChecksPrevWeek ?? 0
  );

  const totalIngredients = overview?.ingredients.all ?? 0;
  const verifiedIngredients = overview?.ingredients.verified ?? 0;
  const unverifiedIngredients = overview?.ingredients.unverified ?? 0;
  const verifiedPct =
    totalIngredients > 0 ? Math.round((verifiedIngredients / totalIngredients) * 100) : 0;

  const donutData = useMemo(
    () => buildIngredientDonutData(overview?.ingredients),
    [overview?.ingredients]
  );

  const categoryBarData = useMemo(() => buildCategoryBarData(overview), [overview]);

  const dailySeries = useMemo(() => {
    if (overview?.scanActivity && overview.scanActivity.length > 0) {
      return overview.scanActivity;
    }
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, idx) => ({
      date: `d-${idx}`,
      label,
      food: 0,
      cosmetics: 0,
      supplements: 0,
      total: 0,
    }));
  }, [overview?.scanActivity]);

  const scansSparkValues = useMemo(
    () => dailySeries.map((d) => d.total),
    [dailySeries]
  );

  const recentScans = overview?.recentScans ?? [];
  const filteredActivity = useMemo(
    () =>
      filterRecentActivity(recentScans, {
        query: activityQuery,
        category: activityCategory,
        status: activityStatus,
      }),
    [recentScans, activityQuery, activityCategory, activityStatus]
  );

  const hasAnyScanActivity = (overview?.totalScans ?? 0) > 0;

  return (
    <div className="space-y-6" data-testid="admin-overview-panel">
      {/* 1. Enhanced KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Users */}
        <Card className="group flex flex-col justify-between gap-3 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D96548]/40 hover:shadow-[0_14px_32px_-8px_rgba(43,38,35,0.14)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('suite.admin.statUsers', 'Total users')}
              </p>
              <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {loading && !overview ? '—' : (overview?.usersCount ?? 0)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F2CBB8] bg-[#FDECE2] text-[#D96548] transition-transform duration-200 group-hover:scale-105 dark:border-[#D96548]/35 dark:bg-[#D96548]/15 dark:text-[#F6B49F]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          <MiniSparkline
            values={overview?.usersActivity ?? []}
            stroke="#D96548"
            gradientId="sparkUsers"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
            <GrowthBadge info={usersBadge} />
            <span className="text-xs text-muted-foreground tabular-nums">
              {t('suite.admin.statAdmins', {
                count: overview?.adminsCount ?? 0,
                defaultValue: `${overview?.adminsCount ?? 0} admin(s)`,
              })}
            </span>
          </div>
        </Card>

        {/* Total Scans */}
        <Card className="group flex flex-col justify-between gap-3 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1F6E68]/40 hover:shadow-[0_14px_32px_-8px_rgba(43,38,35,0.14)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('suite.admin.statScans', 'Total scans')}
              </p>
              <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {loading && !overview ? '—' : (overview?.totalScans ?? 0)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-border bg-teal-soft text-teal-brand transition-transform duration-200 group-hover:scale-105">
              <ScanLine className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          <MiniSparkline
            values={scansSparkValues}
            stroke="#1F6E68"
            gradientId="sparkScans"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
            <GrowthBadge info={scansBadge} />
            <span className="text-xs text-muted-foreground tabular-nums">
              {t('suite.admin.statFavorites', {
                count: overview?.favoritesCount ?? 0,
                defaultValue: `${overview?.favoritesCount ?? 0} saved`,
              })}
            </span>
          </div>
        </Card>

        {/* Ingredients */}
        <Card className="group flex flex-col justify-between gap-3 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-safe-border hover:shadow-[0_14px_32px_-8px_rgba(43,38,35,0.14)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('suite.admin.statIngredients', 'Ingredients')}
              </p>
              <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {loading && !overview ? '—' : totalIngredients}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-safe-border bg-safe-soft text-safe-foreground transition-transform duration-200 group-hover:scale-105">
              <Database className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          <div className="flex h-10 flex-col justify-center gap-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground tabular-nums">
              <span>Verified coverage</span>
              <span className="font-mono font-bold text-foreground">{verifiedPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[#137333] transition-all duration-300 dark:bg-emerald-400"
                style={{ width: `${verifiedPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-safe-border bg-safe-soft px-2 py-0.5 text-[11px] font-semibold tabular-nums text-safe-foreground">
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{verifiedPct}% verified</span>
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {unverifiedIngredients} draft
            </span>
          </div>
        </Card>

        {/* Claim Checks */}
        <Card className="group flex flex-col justify-between gap-3 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-caution-border hover:shadow-[0_14px_32px_-8px_rgba(43,38,35,0.14)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('suite.admin.statClaimChecks', 'Claim checks')}
              </p>
              <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {loading && !overview ? '—' : (overview?.claimChecksCount ?? 0)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-caution-border bg-caution-soft text-caution-foreground transition-transform duration-200 group-hover:scale-105">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          <MiniSparkline
            values={overview?.claimChecksActivity ?? []}
            stroke="#D97706"
            gradientId="sparkClaims"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
            <GrowthBadge info={claimsBadge} />
            <span className="text-xs text-muted-foreground">3 categories</span>
          </div>
        </Card>
      </div>

      {/* 2. Interactive Recharts Section (Side-by-Side) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Donut Chart: Ingredients by Category */}
        <Card className="flex flex-col justify-between p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">
                {t('suite.admin.ingredientsByCategory', 'Ingredients by category')}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Distribution across Food, Cosmetics &amp; Supplements
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('ingredients')}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-semibold text-teal-brand hover:underline"
            >
              <span>Manage</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
            <div className="relative mx-auto h-[230px] w-full max-w-[240px] sm:col-span-6">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={94}
                    paddingAngle={3}
                    strokeWidth={0}
                  >
                    {donutData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltipCard />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-2xl font-extrabold tabular-nums text-foreground">
                  {totalIngredients}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">Total items</span>
              </div>
            </div>

            <div className="space-y-3 sm:col-span-6">
              {donutData.map((entry) => (
                <div
                  key={entry.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: entry.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm font-semibold text-foreground">
                      {entry.name}
                    </span>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <span className="font-mono text-sm font-bold text-foreground">
                      {entry.value}
                    </span>
                    <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                      {entry.pct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground tabular-nums">
            <span>
              <strong className="text-foreground">{verifiedIngredients}</strong> verified reference entries
            </span>
            <span>
              <strong className="text-foreground">{unverifiedIngredients}</strong> awaiting review
            </span>
          </div>
        </Card>

        {/* Area / Bar Chart: Scan Activity & Category Distribution */}
        <Card className="flex flex-col justify-between p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">
                {chartMode === 'daily'
                  ? 'Weekly scan activity'
                  : t('suite.admin.scansByCategory', 'Scans by category')}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {chartMode === 'daily'
                  ? 'Last 7 days broken down by product type'
                  : 'Total recorded scans per category'}
              </p>
            </div>

            <div
              role="group"
              aria-label="Chart view"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted/70 p-1"
            >
              {(
                [
                  ['daily', '7 days'],
                  ['category', 'By category'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`admin-chart-mode-${mode}`}
                  aria-pressed={chartMode === mode}
                  onClick={() => setChartMode(mode)}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    chartMode === mode
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'daily' ? (
                <AreaChart data={dailySeries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="areaFood" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CATEGORY_CHART_COLORS.food} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={CATEGORY_CHART_COLORS.food} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="areaCosmetics" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CATEGORY_CHART_COLORS.cosmetics} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={CATEGORY_CHART_COLORS.cosmetics} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="areaSupplements" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CATEGORY_CHART_COLORS.supplements} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={CATEGORY_CHART_COLORS.supplements} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120,113,108,0.18)" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'currentColor', opacity: 0.65 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'currentColor', opacity: 0.65 }}
                  />
                  <Tooltip content={<ChartTooltipCard />} />
                  <Area
                    type="monotone"
                    dataKey="food"
                    name="Food"
                    stackId="1"
                    stroke={CATEGORY_CHART_COLORS.food}
                    strokeWidth={2}
                    fill="url(#areaFood)"
                  />
                  <Area
                    type="monotone"
                    dataKey="cosmetics"
                    name="Cosmetics"
                    stackId="1"
                    stroke={CATEGORY_CHART_COLORS.cosmetics}
                    strokeWidth={2}
                    fill="url(#areaCosmetics)"
                  />
                  <Area
                    type="monotone"
                    dataKey="supplements"
                    name="Supplements"
                    stackId="1"
                    stroke={CATEGORY_CHART_COLORS.supplements}
                    strokeWidth={2}
                    fill="url(#areaSupplements)"
                  />
                </AreaChart>
              ) : (
                <BarChart data={categoryBarData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120,113,108,0.18)" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'currentColor', opacity: 0.7 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'currentColor', opacity: 0.65 }}
                  />
                  <Tooltip content={<ChartTooltipCard />} cursor={{ fill: 'rgba(120,113,108,0.08)' }} />
                  <Bar dataKey="scans" name="Scans" radius={[8, 8, 0, 0]} maxBarSize={56}>
                    {categoryBarData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3">
              {(['food', 'cosmetics', 'supplements'] as const).map((cat) => (
                <span key={cat} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: CATEGORY_CHART_COLORS[cat] }}
                    aria-hidden="true"
                  />
                  <span>{categoryLabel(cat)}</span>
                </span>
              ))}
            </div>
            {!hasAnyScanActivity && (
              <span className="italic">No scans recorded yet</span>
            )}
          </div>
        </Card>
      </div>

      {/* 3. Recent Scans & User Activity Table */}
      <Card className="overflow-hidden p-0" data-testid="admin-recent-activity">
        <div className="flex flex-col gap-4 border-b border-border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">
                Recent scans &amp; user activity
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Latest label scans logged across all accounts
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('ingredients')}
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manage ingredients</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('users')}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>View users</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={activityQuery}
                onChange={(e) => setActivityQuery(e.target.value)}
                placeholder="Search user, product, or brand…"
                aria-label="Search recent activity"
                className="min-h-[40px] pl-9 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter activity by category"
                value={activityCategory}
                onChange={(e) => setActivityCategory(e.target.value as 'all' | ProductCategory)}
                className="min-h-[40px] cursor-pointer rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground"
              >
                <option value="all">All categories</option>
                <option value="food">Food</option>
                <option value="cosmetics">Cosmetics</option>
                <option value="supplements">Supplements</option>
              </select>

              <select
                aria-label="Filter activity by status"
                value={activityStatus}
                onChange={(e) => setActivityStatus(e.target.value as 'all' | 'verified' | 'flagged')}
                className="min-h-[40px] cursor-pointer rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground"
              >
                <option value="all">All statuses</option>
                <option value="verified">Verified</option>
                <option value="flagged">Flagged</option>
              </select>
            </div>
          </div>
        </div>

        {filteredActivity.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <ScanLine className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-display text-sm font-bold text-foreground">
                {recentScans.length === 0 ? 'No scan activity yet' : 'No matching records'}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {recentScans.length === 0
                  ? 'Once users scan food, cosmetic, or supplement labels, their activity will appear here.'
                  : 'Try clearing your search or choosing a different category or status filter.'}
              </p>
            </div>
            {recentScans.length === 0 ? (
              <Link
                to="/scan"
                className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                <span>Open scanner</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setActivityQuery('');
                  setActivityCategory('all');
                  setActivityStatus('all');
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/45 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th className="px-6 py-3">User / Item</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Score</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filteredActivity.map((row) => {
                    const isVerified = row.status === 'verified';
                    return (
                      <tr
                        key={`${row.userId}-${row.id}`}
                        className="transition-colors hover:bg-muted/35"
                      >
                        <td className="px-6 py-3.5">
                          <p className="font-semibold text-foreground">{row.productName}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {row.userName}
                            {row.brand ? ` · ${row.brand}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${categoryDotClass(row.category)}`}
                          >
                            {categoryLabel(row.category)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-sm font-bold tabular-nums text-foreground">
                          {row.healthScore}/100
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              isVerified
                                ? 'border-safe-border bg-safe-soft text-safe-foreground'
                                : 'border-harmful-border bg-harmful-soft text-harmful-foreground'
                            }`}
                          >
                            {isVerified ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{isVerified ? 'Verified' : 'Flagged'}</span>
                          </span>
                        </td>
                        <td
                          className="whitespace-nowrap px-6 py-3.5 text-right font-mono text-xs tabular-nums text-muted-foreground"
                          title={row.scannedAt ? new Date(row.scannedAt).toLocaleString() : ''}
                        >
                          {formatRelativeTimestamp(row.scannedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <ul className="divide-y divide-border/70 md:hidden">
              {filteredActivity.map((row) => {
                const isVerified = row.status === 'verified';
                return (
                  <li key={`${row.userId}-${row.id}-m`} className="space-y-2.5 px-5 py-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{row.productName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {row.userName}
                          {row.brand ? ` · ${row.brand}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-foreground">
                        {row.healthScore}/100
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${categoryDotClass(row.category)}`}
                        >
                          {categoryLabel(row.category)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            isVerified
                              ? 'border-safe-border bg-safe-soft text-safe-foreground'
                              : 'border-harmful-border bg-harmful-soft text-harmful-foreground'
                          }`}
                        >
                          {isVerified ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>{isVerified ? 'Verified' : 'Flagged'}</span>
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {formatRelativeTimestamp(row.scannedAt)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
