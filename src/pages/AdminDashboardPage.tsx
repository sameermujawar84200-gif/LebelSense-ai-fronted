import {
  CheckCircle2,
  Database,
  Edit3,
  ExternalLink,
  KeyRound,
  Lock,
  LogIn,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge, Button, Card, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import {
  apiAdminBootstrapStatus,
  apiAdminClaim,
  apiAdminCreateIngredient,
  apiAdminDeleteIngredient,
  apiAdminListIngredients,
  apiAdminListUsers,
  apiAdminOverview,
  apiAdminSetUserRole,
  apiAdminUpdateIngredient,
  apiAdminVerifyIngredient,
  type AdminBootstrapStatus,
  type AdminIngredientRecord,
  type AdminOverviewData,
  type AdminUserRow,
} from '../services/backendApi';
import type { ProductCategory, SafetyLevel } from '../types/ingredient';

type AdminTab = 'overview' | 'ingredients' | 'users';

interface IngredientFormState {
  id: string | null;
  name: string;
  code: string;
  category: ProductCategory;
  group: string;
  safetyLevel: SafetyLevel;
  purpose: string;
  concern: string;
  aliasesText: string;
  source: string;
  allergen: boolean;
  verified: boolean;
}

const EMPTY_FORM: IngredientFormState = {
  id: null,
  name: '',
  code: '',
  category: 'food',
  group: '',
  safetyLevel: 'safe',
  purpose: '',
  concern: '',
  aliasesText: '',
  source: '',
  allergen: false,
  verified: false,
};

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

export function AdminDashboardPage() {
  const { t } = useTranslation();
  const { user, isAuthenticated, isAdmin, refreshUser } = useAuth();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [bootstrap, setBootstrap] = useState<AdminBootstrapStatus | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [ingredients, setIngredients] = useState<AdminIngredientRecord[]>([]);
  const [ingredientsTotal, setIngredientsTotal] = useState(0);
  const [ingredientCounts, setIngredientCounts] = useState({
    all: 0,
    food: 0,
    cosmetics: 0,
    supplements: 0,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategory>('all');
  const [safetyFilter, setSafetyFilter] = useState<'all' | SafetyLevel>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [loadingData, setLoadingData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<IngredientFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    if (!isAuthenticated) {
      setBootstrap(null);
      return;
    }
    setCheckingAccess(true);
    try {
      const res = await apiAdminBootstrapStatus();
      if (res.ok && res.data) {
        setBootstrap(res.data);
      } else {
        setBootstrap(null);
      }
    } finally {
      setCheckingAccess(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap, user?.role]);

  const loadOverviewAndUsers = useCallback(async () => {
    if (!isAuthenticated || !isAdmin) return;
    setLoadingData(true);
    setActionError(null);
    try {
      const [ovRes, usersRes] = await Promise.all([apiAdminOverview(), apiAdminListUsers()]);
      if (ovRes.ok && ovRes.data) {
        setOverview(ovRes.data.overview);
      } else {
        setActionError(ovRes.message || 'Could not load overview.');
      }
      if (usersRes.ok && usersRes.data) {
        setUsers(usersRes.data.users);
      }
    } finally {
      setLoadingData(false);
    }
  }, [isAuthenticated, isAdmin]);

  const loadIngredients = useCallback(async () => {
    if (!isAuthenticated || !isAdmin) return;
    setLoadingData(true);
    setActionError(null);
    try {
      const res = await apiAdminListIngredients({
        q: searchQuery,
        category: categoryFilter,
        safety: safetyFilter,
        verified: verifiedFilter,
        limit: visibleLimit,
        offset: 0,
      });
      if (res.ok && res.data) {
        setIngredients(res.data.items);
        setIngredientsTotal(res.data.total);
        setIngredientCounts(res.data.counts);
      } else {
        setActionError(res.message || 'Could not load ingredients.');
      }
    } finally {
      setLoadingData(false);
    }
  }, [isAuthenticated, isAdmin, searchQuery, categoryFilter, safetyFilter, verifiedFilter, visibleLimit]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return;
    void loadOverviewAndUsers();
  }, [isAuthenticated, isAdmin, loadOverviewAndUsers]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return;
    if (tab !== 'ingredients') return;
    const timer = window.setTimeout(() => {
      void loadIngredients();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, isAdmin, tab, loadIngredients]);

  const handleClaimAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimBusy(true);
    try {
      const res = await apiAdminClaim(bootstrap?.requiresSetupCode ? setupCode.trim() : undefined);
      if (!res.ok) {
        setClaimError(res.message || 'Could not claim admin role.');
        return;
      }
      toast.success(t('suite.admin.claimSuccess', 'You now have admin access.'));
      await refreshUser();
      await loadBootstrap();
    } finally {
      setClaimBusy(false);
    }
  };

  const openAddForm = () => {
    setForm({
      ...EMPTY_FORM,
      category: categoryFilter === 'all' ? 'food' : categoryFilter,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (item: AdminIngredientRecord) => {
    setForm({
      id: item.id,
      name: item.name,
      code: item.code,
      category: item.category,
      group: item.group,
      safetyLevel: item.safetyLevel,
      purpose: item.purpose,
      concern: item.concern,
      aliasesText: item.aliases.join(', '),
      source: item.source,
      allergen: item.allergen,
      verified: item.verified,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanName = form.name.trim();
    if (!cleanName) {
      setFormError('Ingredient name is required.');
      return;
    }

    const payload = {
      name: cleanName,
      code: form.code.trim(),
      category: form.category,
      group: form.group.trim(),
      safetyLevel: form.safetyLevel,
      purpose: form.purpose.trim(),
      concern: form.concern.trim(),
      aliases: form.aliasesText
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      source: form.source.trim(),
      allergen: form.allergen,
      verified: form.verified,
    };

    setSavingForm(true);
    try {
      const res = form.id
        ? await apiAdminUpdateIngredient(form.id, payload)
        : await apiAdminCreateIngredient(payload);
      if (!res.ok) {
        setFormError(res.message || 'Could not save ingredient.');
        return;
      }
      toast.success(t('suite.admin.savedToast', 'Ingredient saved.'));
      setFormOpen(false);
      await Promise.all([loadIngredients(), loadOverviewAndUsers()]);
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleVerify = async (item: AdminIngredientRecord) => {
    setBusyId(item.id);
    setActionError(null);
    try {
      const nextVerified = !item.verified;
      const res = await apiAdminVerifyIngredient(item.id, nextVerified);
      if (!res.ok) {
        setActionError(res.message || 'Could not update verification.');
        return;
      }
      toast.success(
        nextVerified
          ? t('suite.admin.verifiedToast', 'Ingredient marked verified.')
          : t('suite.admin.unverifiedToast', 'Ingredient marked unverified.')
      );
      await Promise.all([loadIngredients(), loadOverviewAndUsers()]);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      const res = await apiAdminDeleteIngredient(id);
      if (!res.ok) {
        setActionError(res.message || 'Could not delete ingredient.');
        return;
      }
      setPendingDeleteId(null);
      toast.success(t('suite.admin.deletedToast', 'Ingredient deleted.'));
      await Promise.all([loadIngredients(), loadOverviewAndUsers()]);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserRole = async (row: AdminUserRow) => {
    const nextRole = row.role === 'admin' ? 'user' : 'admin';
    setBusyId(row.id);
    setActionError(null);
    try {
      const res = await apiAdminSetUserRole(row.id, nextRole);
      if (!res.ok) {
        setActionError(res.message || 'Could not update user role.');
        return;
      }
      toast.success(t('suite.admin.roleUpdatedToast', 'User role updated.'));
      await Promise.all([loadOverviewAndUsers(), refreshUser()]);
    } finally {
      setBusyId(null);
    }
  };

  const safetyTone = (level: SafetyLevel) => {
    if (level === 'safe') return 'safe' as const;
    if (level === 'caution') return 'caution' as const;
    if (level === 'harmful') return 'harmful' as const;
    return 'unverified' as const;
  };

  // Gate 1: Not logged in
  if (!isAuthenticated) {
    return (
      <section className="mx-auto max-w-lg px-4 py-12 sm:py-16">
        <Card className="space-y-4 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/12 text-primary">
            <Lock className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-foreground">
            {t('suite.admin.loginRequiredTitle', 'Sign in required')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(
              'suite.admin.loginRequiredDesc',
              'Log in with an administrator account to open the Admin Dashboard.'
            )}
          </p>
          <div className="pt-2">
            <Link
              to="/login?next=%2Fadmin"
              className="bg-gradient-brand inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white shadow-sm"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{t('suite.auth.loginTab', 'Log in')}</span>
            </Link>
          </div>
        </Card>
      </section>
    );
  }

  // Gate 2: Logged in as non-admin (either first-run claim or 403 forbidden)
  if (!isAdmin) {
    if (checkingAccess) {
      return (
        <section className="mx-auto max-w-lg px-4 py-16 text-center">
          <p className="text-sm text-muted-foreground">Checking permissions…</p>
        </section>
      );
    }

    if (bootstrap?.canClaim) {
      return (
        <section className="mx-auto max-w-lg px-4 py-12 sm:py-16">
          <Card className="space-y-5 p-6 sm:p-8" data-testid="admin-claim-card">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
                <KeyRound className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-extrabold text-foreground">
                  {t('suite.admin.claimTitle', 'Set up the first Admin account')}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    'suite.admin.claimDesc',
                    'No admin exists yet. Claim the first admin role for your signed-in account. Once claimed, this setup locks automatically.'
                  )}
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleClaimAdmin(e)} className="space-y-4">
              {bootstrap.requiresSetupCode && (
                <div>
                  <label
                    htmlFor="admin-setup-code"
                    className="mb-1.5 block text-sm font-semibold text-foreground"
                  >
                    {t('suite.admin.claimCodeLabel', 'Admin setup code')}
                  </label>
                  <Input
                    id="admin-setup-code"
                    type="password"
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value)}
                    placeholder={t('suite.admin.claimCodePlaceholder', 'Enter server setup code')}
                    className="min-h-[46px]"
                  />
                </div>
              )}

              {claimError && (
                <div
                  role="alert"
                  className="rounded-[12px] border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-300"
                >
                  {claimError}
                </div>
              )}

              <Button
                type="submit"
                variant="gradient"
                size="lg"
                disabled={claimBusy}
                data-testid="admin-claim-btn"
                className="min-h-[48px] w-full"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{claimBusy ? '…' : t('suite.admin.claimBtn', 'Claim Admin Access')}</span>
              </Button>
            </form>
          </Card>
        </section>
      );
    }

    return (
      <section className="mx-auto max-w-lg px-4 py-12 sm:py-16">
        <Card className="space-y-4 p-8 text-center" data-testid="admin-forbidden-card">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-foreground">
            {t('suite.admin.forbiddenTitle', 'Admin access required')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(
              'suite.admin.forbiddenDesc',
              'Your account does not have admin permission. The backend rejected this request.'
            )}
          </p>
          {bootstrap?.envEmailLocked && (
            <p className="text-xs text-muted-foreground">
              {t(
                'suite.admin.envManagedNote',
                'Admin access is controlled by ADMIN_EMAIL in the server .env file.'
              )}
            </p>
          )}
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
            <Shield className="h-4 w-4" aria-hidden="true" />
            <span>{t('suite.admin.badge', 'Admin only')}</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            {t('suite.admin.title', 'Admin Dashboard')}
          </h1>
          <p className="max-w-3xl text-base text-muted-foreground">
            {t(
              'suite.admin.subtitle',
              'Manage and verify ingredients for Food, Cosmetics, and Supplements, and view users and scan totals.'
            )}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="md"
          disabled={loadingData}
          onClick={() => {
            void loadOverviewAndUsers();
            if (tab === 'ingredients') void loadIngredients();
          }}
        >
          <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{t('suite.admin.refresh', 'Refresh')}</span>
        </Button>
      </header>

      {/* Tabs */}
      <div
        role="tablist"
        className="flex flex-wrap gap-2 rounded-[16px] border border-border bg-card/70 p-1.5"
      >
        {(
          [
            ['overview', t('suite.admin.tabOverview', 'Overview'), Shield],
            ['ingredients', t('suite.admin.tabIngredients', 'Ingredients'), Database],
            ['users', t('suite.admin.tabUsers', 'Users'), Users],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`admin-tab-${key}`}
              onClick={() => setTab(key)}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] px-4 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-[14px] border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
        >
          {actionError}
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6" data-testid="admin-overview-panel">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-sm font-medium">{t('suite.admin.statUsers', 'Total users')}</span>
                <Users className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {overview?.usersCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('suite.admin.statAdmins', {
                  count: overview?.adminsCount ?? 0,
                  defaultValue: `${overview?.adminsCount ?? 0} admin(s)`,
                })}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-sm font-medium">{t('suite.admin.statScans', 'Total scans')}</span>
                <ScanLine className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {overview?.totalScans ?? 0}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('suite.admin.statFavorites', {
                  count: overview?.favoritesCount ?? 0,
                  defaultValue: `${overview?.favoritesCount ?? 0} saved to shelf`,
                })}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-sm font-medium">
                  {t('suite.admin.statIngredients', 'Ingredients')}
                </span>
                <Database className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {overview?.ingredients.all ?? 0}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('suite.admin.statVerifiedRatio', {
                  verified: overview?.ingredients.verified ?? 0,
                  unverified: overview?.ingredients.unverified ?? 0,
                  defaultValue: `${overview?.ingredients.verified ?? 0} verified · ${overview?.ingredients.unverified ?? 0} draft`,
                })}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-sm font-medium">
                  {t('suite.admin.statClaimChecks', 'Claim checks')}
                </span>
                <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-foreground">
                {overview?.claimChecksCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Food · Cosmetics · Supplements</p>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-4 p-5">
              <h2 className="font-display text-lg font-bold text-foreground">
                {t('suite.admin.ingredientsByCategory', 'Ingredients by category')}
              </h2>
              <div className="space-y-3">
                {(
                  [
                    ['Food', overview?.ingredients.food ?? 0],
                    ['Cosmetics', overview?.ingredients.cosmetics ?? 0],
                    ['Supplements', overview?.ingredients.supplements ?? 0],
                  ] as const
                ).map(([label, count]) => (
                  <div key={label} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-foreground">{label}</span>
                    <span className="font-mono font-bold tabular-nums text-foreground">{count}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-4 p-5">
              <h2 className="font-display text-lg font-bold text-foreground">
                {t('suite.admin.scansByCategory', 'Scans by category')}
              </h2>
              <div className="space-y-3">
                {(
                  [
                    ['Food', overview?.scansByCategory.food ?? 0],
                    ['Cosmetics', overview?.scansByCategory.cosmetics ?? 0],
                    ['Supplements', overview?.scansByCategory.supplements ?? 0],
                  ] as const
                ).map(([label, count]) => (
                  <div key={label} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-foreground">{label}</span>
                    <span className="font-mono font-bold tabular-nums text-foreground">{count}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB: INGREDIENTS */}
      {tab === 'ingredients' && (
        <div className="space-y-5" data-testid="admin-ingredients-panel">
          <Card className="space-y-4 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  placeholder={t('suite.library.searchPlaceholder')}
                  className="min-h-[46px] pl-10"
                />
              </div>
              <Button
                type="button"
                variant="gradient"
                size="lg"
                data-testid="admin-add-ingredient-btn"
                onClick={openAddForm}
                className="min-h-[46px] shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('suite.admin.addIngredient', 'Add ingredient')}</span>
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', t('suite.common.categoryAll'), ingredientCounts.all],
                  ['food', t('categories.food', { defaultValue: 'Food' }), ingredientCounts.food],
                  ['cosmetics', t('categories.cosmetics', { defaultValue: 'Cosmetics' }), ingredientCounts.cosmetics],
                  ['supplements', t('categories.supplements', { defaultValue: 'Supplements' }), ingredientCounts.supplements],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(key);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  className={`min-h-[40px] cursor-pointer rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                    categoryFilter === key
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-secondary/50 text-foreground hover:bg-secondary'
                  }`}
                >
                  {label} <span className="ml-1 opacity-80 tabular-nums">({count})</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Verification status"
                value={verifiedFilter}
                onChange={(e) => {
                  setVerifiedFilter(e.target.value as 'all' | 'verified' | 'unverified');
                  setVisibleLimit(PAGE_STEP);
                }}
                className="min-h-[40px] rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground"
              >
                <option value="all">{t('suite.admin.verifiedFilterAll', 'All statuses')}</option>
                <option value="verified">{t('suite.admin.verifiedFilterYes', 'Verified')}</option>
                <option value="unverified">{t('suite.admin.verifiedFilterNo', 'Unverified')}</option>
              </select>

              <select
                aria-label="Safety level"
                value={safetyFilter}
                onChange={(e) => {
                  setSafetyFilter(e.target.value as 'all' | SafetyLevel);
                  setVisibleLimit(PAGE_STEP);
                }}
                className="min-h-[40px] rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground"
              >
                <option value="all">{t('suite.library.safetyAll')}</option>
                <option value="safe">{t('suite.library.safetySafe')}</option>
                <option value="caution">{t('suite.library.safetyCaution')}</option>
                <option value="harmful">{t('suite.library.safetyHarmful')}</option>
                <option value="unverified">{t('suite.common.uncertain')}</option>
              </select>

              <span className="ml-auto text-sm text-muted-foreground tabular-nums">
                {t('suite.common.showing', {
                  shown: ingredients.length,
                  total: ingredientsTotal,
                })}
              </span>
            </div>
          </Card>

          {formOpen && (
            <Card className="space-y-4 border-primary/40 p-5 sm:p-6" data-testid="admin-ingredient-form">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-foreground">
                  {form.id
                    ? t('suite.admin.editIngredient', 'Edit ingredient')
                    : t('suite.admin.addIngredient', 'Add ingredient')}
                </h2>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  aria-label="Close"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSaveForm(e)} className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldName', 'Ingredient name')} *
                  </label>
                  <Input
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className="min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldCode', 'Code (INS / INCI / Code)')}
                  </label>
                  <Input
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                    className="min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldCategory', 'Category')}
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value as ProductCategory }))
                    }
                    className="min-h-[44px] w-full rounded-[12px] border border-border bg-background px-3 text-sm text-foreground"
                  >
                    <option value="food">Food</option>
                    <option value="cosmetics">Cosmetics</option>
                    <option value="supplements">Supplements</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldSafety', 'Risk / Safety level')}
                  </label>
                  <select
                    value={form.safetyLevel}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, safetyLevel: e.target.value as SafetyLevel }))
                    }
                    className="min-h-[44px] w-full rounded-[12px] border border-border bg-background px-3 text-sm text-foreground"
                  >
                    <option value="safe">Safe</option>
                    <option value="caution">Caution</option>
                    <option value="harmful">Harmful</option>
                    <option value="unverified">Uncertain</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldGroup', 'Group / Role')}
                  </label>
                  <Input
                    value={form.group}
                    onChange={(e) => setForm((f) => ({ ...f, group: e.target.value }))}
                    className="min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldAliases', 'Aliases (comma-separated)')}
                  </label>
                  <Input
                    value={form.aliasesText}
                    onChange={(e) => setForm((f) => ({ ...f, aliasesText: e.target.value }))}
                    className="min-h-[44px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldPurpose', 'Purpose')}
                  </label>
                  <Input
                    value={form.purpose}
                    onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}
                    className="min-h-[44px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldConcern', 'Concern / Warning')}
                  </label>
                  <Input
                    value={form.concern}
                    onChange={(e) => setForm((f) => ({ ...f, concern: e.target.value }))}
                    className="min-h-[44px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    {t('suite.admin.fieldSource', 'Source URL or reference')}
                  </label>
                  <Input
                    value={form.source}
                    onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                    placeholder="https://..."
                    className="min-h-[44px]"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t(
                      'suite.admin.sourceHint',
                      'Leave blank if unsure. Only http:// or https:// links or plain reference notes are allowed.'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-5 sm:col-span-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={form.allergen}
                      onChange={(e) => setForm((f) => ({ ...f, allergen: e.target.checked }))}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>{t('suite.admin.fieldAllergen', 'Mark as common allergen')}</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={form.verified}
                      onChange={(e) => setForm((f) => ({ ...f, verified: e.target.checked }))}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>{t('suite.admin.fieldVerified', 'Mark as verified')}</span>
                  </label>
                </div>

                {formError && (
                  <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400 sm:col-span-2">
                    {formError}
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
                  <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                    {t('suite.admin.cancel', 'Cancel')}
                  </Button>
                  <Button type="submit" variant="gradient" disabled={savingForm} data-testid="admin-save-ingredient-btn">
                    {savingForm
                      ? '…'
                      : form.id
                        ? t('suite.admin.saveChanges', 'Save changes')
                        : t('suite.admin.createIngredient', 'Create ingredient')}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <div className="space-y-3">
            {ingredients.map((item) => {
              const isBusy = busyId === item.id;
              const confirmDel = pendingDeleteId === item.id;
              return (
                <Card key={item.id} className="space-y-3 p-4 sm:p-5" data-testid={`admin-ing-${item.id}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-foreground">{item.name}</h3>
                        {item.code && (
                          <Badge tone="neutral" className="font-mono text-xs">
                            {item.code}
                          </Badge>
                        )}
                        <Badge tone={safetyTone(item.safetyLevel)} className="capitalize text-xs">
                          {item.safetyLevel === 'unverified' ? t('suite.common.uncertain') : item.safetyLevel}
                        </Badge>
                        <Badge tone={item.verified ? 'emerald' : 'unverified'} className="text-xs">
                          {item.verified ? t('suite.common.verifiedRef') : t('suite.common.unverifiedDraft')}
                        </Badge>
                      </div>
                      <p className="text-xs font-medium capitalize text-muted-foreground">
                        {item.category}
                        {item.group ? ` · ${item.group}` : ''}
                        {item.allergen ? ` · ${t('suite.library.allergenTag')}` : ''}
                      </p>
                      {item.purpose && <p className="text-sm text-foreground">{item.purpose}</p>}
                      {item.concern && <p className="text-xs text-muted-foreground">{item.concern}</p>}
                      {item.source && (
                        <div className="text-xs text-muted-foreground">
                          {isSafeHttpUrl(item.source) ? (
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
                            <span>{item.source}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={item.verified ? 'outline' : 'secondary'}
                        disabled={isBusy}
                        onClick={() => void handleToggleVerify(item)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {item.verified
                            ? t('suite.admin.unverifyBtn', 'Unverify')
                            : t('suite.admin.verifyBtn', 'Verify')}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => openEditForm(item)}
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('suite.admin.editBtn', 'Edit')}</span>
                      </Button>

                      {confirmDel ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item.id)}
                        >
                          <span>{t('suite.admin.confirmDelete', 'Confirm delete')}</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => setPendingDeleteId(item.id)}
                          aria-label={t('suite.admin.deleteBtn', 'Delete')}
                        >
                          <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}

            {ingredients.length === 0 && !loadingData && (
              <Card className="p-8 text-center">
                <p className="text-sm text-muted-foreground">{t('suite.library.emptySearch')}</p>
              </Card>
            )}

            {ingredients.length < ingredientsTotal && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
                >
                  {t('suite.admin.loadMore', 'Load more')} ({ingredientsTotal - ingredients.length})
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: USERS */}
      {tab === 'users' && (
        <Card className="overflow-hidden p-0" data-testid="admin-users-panel">
          {users.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              {t('suite.admin.noUsers', 'No registered accounts yet.')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3.5">{t('suite.auth.nameLabel', 'Full name')}</th>
                    <th className="px-5 py-3.5">{t('suite.auth.emailLabel', 'Email address')}</th>
                    <th className="px-5 py-3.5">Role</th>
                    <th className="px-5 py-3.5 text-right">{t('suite.admin.scansCol', 'Scans')}</th>
                    <th className="px-5 py-3.5">{t('suite.admin.lastScan', 'Last scan')}</th>
                    <th className="px-5 py-3.5">{t('suite.admin.joined', 'Joined')}</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30">
                      <td className="px-5 py-3.5 font-semibold text-foreground">{row.name}</td>
                      <td className="px-5 py-3.5 text-muted-foreground">{row.email}</td>
                      <td className="px-5 py-3.5">
                        <Badge tone={row.role === 'admin' ? 'emerald' : 'neutral'} className="text-xs">
                          {row.role === 'admin'
                            ? t('suite.admin.roleAdmin', 'Admin')
                            : t('suite.admin.roleUser', 'User')}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-foreground">
                        {row.scanCount}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted-foreground">
                        {row.lastScanAt
                          ? new Date(row.lastScanAt).toLocaleDateString()
                          : t('suite.admin.never', 'Never')}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted-foreground">
                        {new Date(row.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === row.id}
                          onClick={() => void handleToggleUserRole(row)}
                        >
                          {row.role === 'admin'
                            ? t('suite.admin.setUser', 'Set user')
                            : t('suite.admin.makeAdmin', 'Make admin')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </section>
  );
}
