import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  apiLogin,
  apiLogout,
  apiMe,
  apiSignup,
  setAuthToken,
  setUnauthorizedHandler,
  type AuthResult,
  type AuthUser,
} from '../services/backendApi';
import { clearScansDb } from '../utils/indexedDbHistory';
import { STORAGE_KEYS } from '../utils/storage';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  signup: (name: string, email: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function wipeBrowserUserCaches(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEYS.history);
    window.localStorage.removeItem(STORAGE_KEYS.profile);
  }
  void clearScansDb();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [user, setUser] = useState<AuthUser | null>(null);

  const clearSessionState = useCallback(() => {
    setAuthToken(null);
    wipeBrowserUserCaches();
    setUser(null);
  }, []);

  useEffect(() => {
    // Ensure a fresh page load never leaves a previous user's cached local data exposed
    // while the in-memory token is empty.
    wipeBrowserUserCaches();
    setUnauthorizedHandler(() => {
      clearSessionState();
      toast.error(t('suite.auth.sessionExpiredToast', 'Session expired. Please log in again.'));
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [clearSessionState, t]);

  const login = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    wipeBrowserUserCaches();
    const res = await apiLogin({ email, password });
    if (res.ok && res.user) {
      setUser(res.user);
      toast.success(
        t('suite.auth.welcomeToast', {
          name: res.user.name,
          defaultValue: `Signed in as ${res.user.name}`,
        })
      );
    }
    return res;
  }, [t]);

  const signup = useCallback(
    async (name: string, email: string, password: string): Promise<AuthResult> => {
      wipeBrowserUserCaches();
      const res = await apiSignup({ name, email, password });
      if (res.ok && res.user) {
        setUser(res.user);
        toast.success(
          t('suite.auth.welcomeToast', {
            name: res.user.name,
            defaultValue: `Signed in as ${res.user.name}`,
          })
        );
      }
      return res;
    },
    [t]
  );

  const logout = useCallback(async () => {
    await apiLogout();
    wipeBrowserUserCaches();
    setUser(null);
    toast.success(t('suite.auth.loggedOutToast', 'You have been logged out.'));
  }, [t]);

  const refreshUser = useCallback(async () => {
    const fresh = await apiMe();
    if (fresh) {
      setUser(fresh);
    }
    return fresh;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      login,
      signup,
      logout,
      refreshUser,
    }),
    [user, login, signup, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
