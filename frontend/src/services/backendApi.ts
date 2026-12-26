import type {
  ProductAnalysis,
  ProductCategory,
  SafetyLevel,
  UserProfilePreferences,
} from '../types/ingredient';

export type UserRole = 'user' | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResult {
  ok: boolean;
  user?: AuthUser;
  token?: string;
  code?: string;
  message?: string;
}

export interface AdminIngredientRecord {
  id: string;
  name: string;
  code: string;
  category: ProductCategory;
  group: string;
  safetyLevel: SafetyLevel;
  purpose: string;
  concern: string;
  aliases: string[];
  allergen: boolean;
  source: string;
  verified: boolean;
}

export interface AdminIngredientInput {
  name: string;
  code?: string;
  category: ProductCategory;
  group?: string;
  safetyLevel: SafetyLevel;
  purpose?: string;
  concern?: string;
  aliases?: string[];
  allergen?: boolean;
  source?: string;
  verified?: boolean;
}

export interface AdminIngredientListResponse {
  ok: boolean;
  items: AdminIngredientRecord[];
  total: number;
  counts: { all: number; food: number; cosmetics: number; supplements: number };
}

export interface AdminScanActivityPoint {
  date: string;
  label: string;
  food: number;
  cosmetics: number;
  supplements: number;
  total: number;
}

export interface AdminRecentScanRow {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  productName: string;
  brand: string;
  category: ProductCategory;
  healthScore: number;
  status: 'verified' | 'flagged';
  scannedAt: string;
}

export interface AdminOverviewData {
  usersCount: number;
  adminsCount: number;
  totalScans: number;
  favoritesCount: number;
  claimChecksCount: number;
  scansByCategory: { food: number; cosmetics: number; supplements: number };
  ingredients: {
    all: number;
    food: number;
    cosmetics: number;
    supplements: number;
    verified: number;
    unverified: number;
  };
  weeklyGrowth?: {
    usersThisWeek: number;
    usersPrevWeek: number;
    scansThisWeek: number;
    scansPrevWeek: number;
    claimChecksThisWeek: number;
    claimChecksPrevWeek: number;
  };
  scanActivity?: AdminScanActivityPoint[];
  usersActivity?: number[];
  claimChecksActivity?: number[];
  recentScans?: AdminRecentScanRow[];
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  scanCount: number;
  lastScanAt: string | null;
}

export interface AdminBootstrapStatus {
  ok: boolean;
  hasAdmin: boolean;
  isAdmin: boolean;
  canClaim: boolean;
  requiresSetupCode: boolean;
  envEmailLocked: boolean;
}

export interface ApiActionResult<T = unknown> {
  ok: boolean;
  status: number;
  code?: string;
  message?: string;
  data?: T;
}

// Keep session bearer token strictly in JavaScript memory (never localStorage/sessionStorage).
let inMemoryToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token && token.trim() ? token.trim() : null;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setUnauthorizedHandler(cb: (() => void) | null): void {
  onUnauthorizedCallback = cb;
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: init?.signal ?? controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function safeFetchJson<T>(
  url: string,
  init?: RequestInit,
  options?: { requireAuth?: boolean }
): Promise<T | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  if (options?.requireAuth && !inMemoryToken) return null;

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init?.headers as Record<string, string> | undefined) || {}),
    };
    if (inMemoryToken) {
      headers.Authorization = `Bearer ${inMemoryToken}`;
    }

    const res = await fetchWithTimeout(url, {
      ...init,
      headers,
    });
    if (res.status === 401 && options?.requireAuth) {
      onUnauthorizedCallback?.();
      return null;
    }
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchAction<T>(url: string, init?: RequestInit): Promise<ApiActionResult<T>> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return { ok: false, status: 0, message: 'Network unavailable.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, status: 0, code: 'OFFLINE', message: 'You appear to be offline. Reconnect and try again.' };
  }
  if (!inMemoryToken) {
    return { ok: false, status: 401, code: 'AUTH_REQUIRED', message: 'Please log in to continue.' };
  }

  try {
    const res = await fetchWithTimeout(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryToken}`,
        ...((init?.headers as Record<string, string> | undefined) || {}),
      },
    });
    if (res.status === 401) {
      onUnauthorizedCallback?.();
    }
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      message?: string;
    } & T;
    if (!res.ok || payload?.ok === false) {
      return {
        ok: false,
        status: res.status,
        code: payload?.code,
        message: payload?.message || 'Request failed.',
      };
    }
    return { ok: true, status: res.status, data: payload };
  } catch {
    return { ok: false, status: 0, message: 'Unable to reach server. Please check your connection and try again.' };
  }
}

export async function apiSignup(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResult> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return { ok: false, message: 'Network unavailable.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, code: 'OFFLINE', message: 'You appear to be offline. Check your connection and try again.' };
  }
  try {
    const res = await fetchWithTimeout('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as AuthResult;
    if (!res.ok || !data?.ok || !data.token || !data.user) {
      return {
        ok: false,
        code: data?.code,
        message: data?.message || 'Could not create account.',
      };
    }
    setAuthToken(data.token);
    return data;
  } catch {
    return { ok: false, message: 'Unable to reach server. Please check your connection and try again.' };
  }
}

export async function apiLogin(input: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return { ok: false, message: 'Network unavailable.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, code: 'OFFLINE', message: 'You appear to be offline. Check your connection and try again.' };
  }
  try {
    const res = await fetchWithTimeout('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as AuthResult;
    if (!res.ok || !data?.ok || !data.token || !data.user) {
      return {
        ok: false,
        code: data?.code,
        message: data?.message || 'Invalid email or password.',
      };
    }
    setAuthToken(data.token);
    return data;
  } catch {
    return { ok: false, message: 'Unable to reach server. Please check your connection and try again.' };
  }
}

export async function apiLogout(): Promise<void> {
  const token = inMemoryToken;
  setAuthToken(null);
  if (typeof window === 'undefined' || typeof fetch !== 'function' || !token) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Token is already cleared locally
  }
}

export async function apiMe(): Promise<AuthUser | null> {
  const data = await safeFetchJson<{ ok?: boolean; user?: AuthUser }>('/api/auth/me', undefined, {
    requireAuth: true,
  });
  return data?.ok && data.user ? data.user : null;
}

export async function apiListIngredients(params: {
  q?: string;
  category?: string;
  safety?: string;
  verified?: string;
  limit?: number;
  offset?: number;
}): Promise<AdminIngredientListResponse | null> {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.safety && params.safety !== 'all') qs.set('safety', params.safety);
  if (params.verified && params.verified !== 'all') qs.set('verified', params.verified);
  qs.set('limit', String(params.limit ?? 30));
  qs.set('offset', String(params.offset ?? 0));
  const data = await safeFetchJson<AdminIngredientListResponse>(`/api/ingredients?${qs.toString()}`);
  return data?.ok ? data : null;
}

// ---- Admin API ----
export async function apiAdminBootstrapStatus(): Promise<ApiActionResult<AdminBootstrapStatus>> {
  return fetchAction<AdminBootstrapStatus>('/api/admin/bootstrap-status');
}

export async function apiAdminClaim(setupCode?: string): Promise<ApiActionResult<{ user: AuthUser }>> {
  return fetchAction<{ user: AuthUser }>('/api/admin/claim', {
    method: 'POST',
    body: JSON.stringify(setupCode ? { setupCode } : {}),
  });
}

export async function apiAdminOverview(): Promise<ApiActionResult<{ overview: AdminOverviewData }>> {
  return fetchAction<{ overview: AdminOverviewData }>('/api/admin/overview');
}

export async function apiAdminListUsers(): Promise<ApiActionResult<{ users: AdminUserRow[] }>> {
  return fetchAction<{ users: AdminUserRow[] }>('/api/admin/users');
}

export async function apiAdminSetUserRole(
  userId: string,
  role: UserRole
): Promise<ApiActionResult<{ user: AuthUser }>> {
  return fetchAction<{ user: AuthUser }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function apiAdminListIngredients(params: {
  q?: string;
  category?: string;
  safety?: string;
  verified?: string;
  limit?: number;
  offset?: number;
}): Promise<ApiActionResult<AdminIngredientListResponse>> {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.safety && params.safety !== 'all') qs.set('safety', params.safety);
  if (params.verified && params.verified !== 'all') qs.set('verified', params.verified);
  qs.set('limit', String(params.limit ?? 30));
  qs.set('offset', String(params.offset ?? 0));
  return fetchAction<AdminIngredientListResponse>(`/api/admin/ingredients?${qs.toString()}`);
}

export async function apiAdminCreateIngredient(
  input: AdminIngredientInput
): Promise<ApiActionResult<{ ingredient: AdminIngredientRecord }>> {
  return fetchAction<{ ingredient: AdminIngredientRecord }>('/api/admin/ingredients', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function apiAdminUpdateIngredient(
  id: string,
  input: Partial<AdminIngredientInput>
): Promise<ApiActionResult<{ ingredient: AdminIngredientRecord }>> {
  return fetchAction<{ ingredient: AdminIngredientRecord }>(
    `/api/admin/ingredients/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    }
  );
}

export async function apiAdminVerifyIngredient(
  id: string,
  verified: boolean,
  source?: string
): Promise<ApiActionResult<{ ingredient: AdminIngredientRecord }>> {
  return fetchAction<{ ingredient: AdminIngredientRecord }>(
    `/api/admin/ingredients/${encodeURIComponent(id)}/verify`,
    {
      method: 'PATCH',
      body: JSON.stringify(source !== undefined ? { verified, source } : { verified }),
    }
  );
}

export async function apiAdminDeleteIngredient(id: string): Promise<ApiActionResult<{ id: string }>> {
  return fetchAction<{ id: string }>(`/api/admin/ingredients/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function apiListScans(): Promise<ProductAnalysis[] | null> {
  const data = await safeFetchJson<{ ok?: boolean; scans?: ProductAnalysis[] }>(
    '/api/scans',
    undefined,
    { requireAuth: true }
  );
  if (!data?.ok || !Array.isArray(data.scans)) return null;
  return data.scans;
}

export async function apiUpsertScan(scan: ProductAnalysis): Promise<boolean> {
  const data = await safeFetchJson<{ ok?: boolean }>(
    '/api/scans',
    {
      method: 'POST',
      body: JSON.stringify({ scan }),
    },
    { requireAuth: true }
  );
  return Boolean(data?.ok);
}

export async function apiUpsertManyScans(scans: ProductAnalysis[]): Promise<boolean> {
  const data = await safeFetchJson<{ ok?: boolean }>(
    '/api/scans/bulk',
    {
      method: 'POST',
      body: JSON.stringify({ scans }),
    },
    { requireAuth: true }
  );
  return Boolean(data?.ok);
}

export async function apiSetScanFavorite(id: string, isFavorite: boolean): Promise<boolean> {
  const data = await safeFetchJson<{ ok?: boolean }>(
    `/api/scans/${encodeURIComponent(id)}/favorite`,
    {
      method: 'PATCH',
      body: JSON.stringify({ isFavorite }),
    },
    { requireAuth: true }
  );
  return Boolean(data?.ok);
}

export async function apiDeleteScan(id: string): Promise<boolean> {
  const data = await safeFetchJson<{ ok?: boolean }>(
    `/api/scans/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    { requireAuth: true }
  );
  return Boolean(data?.ok);
}

export async function apiClearScans(): Promise<boolean> {
  const data = await safeFetchJson<{ ok?: boolean }>(
    '/api/scans',
    {
      method: 'DELETE',
    },
    { requireAuth: true }
  );
  return Boolean(data?.ok);
}

export async function apiLoadProfile(): Promise<UserProfilePreferences | null> {
  const data = await safeFetchJson<{
    ok?: boolean;
    profile?: UserProfilePreferences | null;
    familyMembers?: UserProfilePreferences['familyMembers'];
  }>('/api/profile', undefined, { requireAuth: true });
  if (!data?.ok) return null;
  if (!data.profile) return null;
  return {
    ...data.profile,
    familyMembers:
      Array.isArray(data.familyMembers) && data.familyMembers.length > 0
        ? data.familyMembers
        : data.profile.familyMembers,
  };
}

export async function apiSaveProfile(profile: UserProfilePreferences): Promise<boolean> {
  const data = await safeFetchJson<{ ok?: boolean }>(
    '/api/profile',
    {
      method: 'PUT',
      body: JSON.stringify({ profile }),
    },
    { requireAuth: true }
  );
  return Boolean(data?.ok);
}

export async function apiSaveClaimCheck(entry: {
  category: string;
  claims: string[];
  ingredientsText: string;
  results: unknown[];
}): Promise<boolean> {
  const data = await safeFetchJson<{ ok?: boolean }>(
    '/api/claim-checks',
    {
      method: 'POST',
      body: JSON.stringify(entry),
    },
    { requireAuth: true }
  );
  return Boolean(data?.ok);
}
