import { Eye, EyeOff, Lock, LogIn, Mail, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'login' | 'signup';

function getSafeNextPath(raw: string | null): string {
  if (!raw) return '/history';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/history';
  }
  if (trimmed === '/login' || trimmed === '/signup') {
    return '/history';
  }
  return trimmed;
}

export function AuthPage({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, user, login, signup, logout } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  const nextPath = getSafeNextPath(searchParams.get('next'));

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    const suffix = searchParams.get('next')
      ? `?next=${encodeURIComponent(nextPath)}`
      : '';
    navigate(nextMode === 'signup' ? `/signup${suffix}` : `/login${suffix}`, { replace: true });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (mode === 'signup' && !cleanName) {
      setError(t('suite.auth.errNameRequired', 'Please enter your name.'));
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(t('suite.auth.errInvalidEmail', 'Please enter a valid email address.'));
      return;
    }
    if (password.length < 8) {
      setError(t('suite.auth.errShortPassword', 'Password must be at least 8 characters.'));
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'signup'
          ? await signup(cleanName, cleanEmail, password)
          : await login(cleanEmail, password);

      if (!result.ok) {
        if (result.code === 'EMAIL_EXISTS') {
          setError(t('suite.auth.errEmailExists', 'An account with this email already exists.'));
        } else if (result.code === 'INVALID_CREDENTIALS') {
          setError(t('suite.auth.errInvalidCredentials', 'Invalid email or password.'));
        } else {
          setError(result.message || t('suite.auth.errInvalidCredentials', 'Invalid email or password.'));
        }
        return;
      }

      navigate(nextPath, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  if (isAuthenticated && user) {
    return (
      <section className="mx-auto max-w-md px-4 py-12 sm:py-16">
        <div className="rounded-[24px] border border-border bg-card/95 p-6 text-center shadow-[0_20px_50px_-24px_rgba(15,23,42,0.16)] backdrop-blur sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/12 text-primary">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t('suite.auth.signedInAs', 'Signed in as')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-foreground">
            {user.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{user.email}</p>
          <div className="mt-6 flex flex-col gap-3">
            <Button
              type="button"
              variant="gradient"
              size="lg"
              onClick={() => navigate('/history')}
              className="w-full"
            >
              {t('suite.menu.history', 'History')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => void logout()}
              className="w-full"
            >
              {t('suite.auth.logoutBtn', 'Log out')}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-md px-4 py-8 sm:py-14">
      <div className="rounded-[24px] border border-border bg-card/95 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.16)] backdrop-blur sm:p-8">
        <div className="mb-6 flex rounded-full border border-border bg-muted/60 p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            data-testid="auth-tab-login"
            className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all ${
              mode === 'login'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{t('suite.auth.loginTab', 'Log in')}</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            data-testid="auth-tab-signup"
            className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all ${
              mode === 'signup'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{t('suite.auth.signupTab', 'Sign up')}</span>
          </button>
        </div>

        <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {mode === 'signup'
            ? t('suite.auth.signupTitle', 'Create your private account')
            : t('suite.auth.loginTitle', 'Welcome back')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t(
            'suite.auth.subtitle',
            'Each account sees only its own scan history, allergies, family profiles, and reports.'
          )}
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block text-sm font-semibold text-foreground">
                {t('suite.auth.nameLabel', 'Full name')}
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('suite.auth.namePlaceholder', 'Your name')}
                  className="min-h-[48px] w-full rounded-[14px] border border-border bg-background pl-10 pr-4 text-[15px] text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-sm font-semibold text-foreground">
              {t('suite.auth.emailLabel', 'Email address')}
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('suite.auth.emailPlaceholder', 'you@example.com')}
                className="min-h-[48px] w-full rounded-[14px] border border-border bg-background pl-10 pr-4 text-[15px] text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              {t('suite.auth.passwordLabel', 'Password')}
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('suite.auth.passwordPlaceholder', 'At least 8 characters')}
                className="min-h-[48px] w-full rounded-[14px] border border-border bg-background pl-10 pr-12 text-[15px] text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? t('suite.auth.hidePassword', 'Hide password')
                    : t('suite.auth.showPassword', 'Show password')
                }
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              data-testid="auth-error"
              className="rounded-[12px] border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="gradient"
            size="lg"
            disabled={submitting}
            data-testid="auth-submit-btn"
            className="min-h-[48px] w-full text-[15px]"
          >
            {submitting
              ? '…'
              : mode === 'signup'
                ? t('suite.auth.signupBtn', 'Create account')
                : t('suite.auth.loginBtn', 'Log in')}
          </Button>
        </form>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
            className="cursor-pointer text-sm font-semibold text-primary hover:underline"
          >
            {mode === 'signup'
              ? t('suite.auth.switchToLogin', 'Already have an account? Log in')
              : t('suite.auth.switchToSignup', 'New here? Create an account')}
          </button>
        </div>

        <div className="mt-6 flex items-start gap-2.5 rounded-[14px] border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            {t(
              'suite.auth.privacyNote',
              'Passwords are salted and hashed on the server. Session tokens stay in memory only and clear on log out or page reload.'
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
