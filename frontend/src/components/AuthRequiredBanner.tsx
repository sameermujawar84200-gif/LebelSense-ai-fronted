import { Lock, LogIn, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function AuthRequiredBanner() {
  const { isAuthenticated } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();

  if (isAuthenticated) return null;

  const nextParam = encodeURIComponent(`${location.pathname}${location.search}`);

  return (
    <div
      role="status"
      data-testid="auth-required-banner"
      className="mx-auto mb-5 max-w-[1160px] px-4 sm:px-6"
    >
      <div className="flex flex-col gap-3 rounded-[18px] border border-primary/25 bg-primary/8 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Lock className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {t('suite.auth.bannerTitle', 'Log in to save and see your private data')}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(
                'suite.auth.bannerDesc',
                'Your scan history, allergies, shelf, and reports stay separate for every account.'
              )}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            to={`/login?next=${nextParam}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{t('suite.auth.loginTab', 'Log in')}</span>
          </Link>
          <Link
            to={`/signup?next=${nextParam}`}
            className="bg-gradient-brand inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white shadow-sm transition-transform active:scale-[0.98]"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{t('suite.auth.signupTab', 'Sign up')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
