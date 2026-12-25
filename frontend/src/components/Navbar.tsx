import {
  ArrowRight,
  Bookmark,
  BookOpen,
  GitCompare,
  Globe,
  HeartPulse,
  History,
  Home,
  LayoutDashboard,
  Leaf,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  ScanLine,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { setAppLanguage } from '../i18n';
import { SupportedLanguage, ThemeMode } from '../types/ingredient';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './ui';
import { VoiceCommandNavButton } from './VoiceCommandNavButton';

interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function Navbar({ theme, onToggleTheme }: NavbarProps) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const currentLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  const menuGroups = [
    {
      id: 'analyze',
      heading: t('suite.menu.analyze', 'Analyze'),
      items: [
        { to: '/', label: t('suite.menu.home', 'Home'), icon: Home, end: true },
        { to: '/scan', label: t('suite.menu.scan', 'Scan'), icon: ScanLine, end: false },
        {
          to: '/claim-checker',
          label: t('suite.menu.claimChecker', 'Claim Checker'),
          icon: ShieldCheck,
          end: false,
        },
        { to: '/compare', label: t('suite.menu.compare', 'Compare'), icon: GitCompare, end: false },
        { to: '/ask', label: t('suite.menu.askAi', 'Ask AI'), icon: MessageSquareText, end: false },
        {
          to: '/ai-nutrition',
          label: t('suite.menu.aiNutrition', 'AI Nutrition'),
          icon: HeartPulse,
          end: false,
        },
        {
          to: '/recommendations',
          label: t('suite.menu.recommendations', 'Recommendations'),
          icon: Sparkles,
          end: false,
        },
      ],
    },
    {
      id: 'library',
      heading: t('suite.menu.library', 'Library'),
      items: [
        {
          to: '/ingredients',
          label: t('suite.menu.ingredientLibrary', 'Ingredient Library'),
          icon: BookOpen,
          end: false,
        },
        { to: '/shelf', label: t('suite.menu.myShelf', 'My Shelf'), icon: Bookmark, end: false },
        { to: '/history', label: t('suite.menu.history', 'History'), icon: History, end: false },
        {
          to: '/share',
          label: t('suite.menu.shareReports', 'Share Reports'),
          icon: Share2,
          end: false,
        },
      ],
    },
    {
      id: 'account',
      heading: t('suite.menu.account', 'Account'),
      items: [
        {
          to: '/dashboard',
          label: t('suite.menu.dashboard', 'Dashboard'),
          icon: LayoutDashboard,
          end: false,
        },
        {
          to: '/family',
          label: t('suite.menu.familyProfiles', 'Family Profiles'),
          icon: Users,
          end: false,
        },
        { to: '/profile', label: t('suite.menu.profile', 'Profile'), icon: User, end: false },
        { to: '/settings', label: t('suite.menu.settings', 'Settings'), icon: Settings, end: false },
        { to: '/admin', label: t('suite.menu.admin', 'Admin Dashboard'), icon: Shield, end: false },
      ],
    },
  ];

  const isItemActive = (to: string, end: boolean) => {
    if (end) return location.pathname === to;
    if (to === '/scan') {
      return location.pathname.startsWith('/scan') || location.pathname.startsWith('/result');
    }
    return location.pathname.startsWith(to);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5D9CC] bg-[#F5EFE6]/85 backdrop-blur-md transition-colors dark:border-border dark:bg-[#171411]/85">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-2 px-4 sm:h-[70px] sm:gap-4 sm:px-6">
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label={t('nav.openMenu', 'Open navigation menu')}
                aria-expanded={menuOpen}
                data-testid="hamburger-menu-btn"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground shadow-[0_2px_10px_rgba(224,122,95,0.08)] transition-all hover:bg-secondary active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Menu className="h-[19px] w-[19px]" strokeWidth={2} aria-hidden="true" />
              </button>
            </SheetTrigger>

            <SheetContent
              side="left"
              className="flex h-dvh w-[300px] max-w-[88vw] flex-col gap-0 border-r border-border bg-card p-5"
            >
              <SheetHeader className="shrink-0 border-b border-border pb-4 pr-12">
                <SheetTitle asChild>
                  <Link
                    to="/"
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-foreground"
                  >
                    <span className="bg-gradient-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-[0_6px_16px_-4px_rgba(224,122,95,0.5)]">
                      <Leaf className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                    </span>
                    <span>{t('brand')}</span>
                  </Link>
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  {t('nav.menuSubtitle', 'Food, Cosmetics & Supplements')}
                </SheetDescription>
              </SheetHeader>

              <nav
                aria-label={t('nav.sideMenuLabel', 'Main menu')}
                className="mt-4 flex flex-1 flex-col gap-5 overflow-y-auto pr-1"
              >
                {menuGroups.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <p className="px-3.5 pb-1 text-xs font-semibold text-muted-foreground">
                      {group.heading}
                    </p>
                    {group.items.map(({ to, label, icon: Icon, end }) => {
                      const active = isItemActive(to, end);
                      return (
                        <NavLink
                          key={to}
                          to={to}
                          end={end}
                          onClick={() => setMenuOpen(false)}
                          aria-current={active ? 'page' : undefined}
                          data-active={active ? 'true' : 'false'}
                          className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                            active
                              ? 'border border-[#F4D1BD] bg-[#FDECE2] font-semibold text-[#A44127] dark:border-[#6A3C2C] dark:bg-[#3A241C] dark:text-[#F6B49F]'
                              : 'font-medium text-foreground/85 hover:bg-[#F9F7F5] hover:text-foreground dark:hover:bg-secondary/60'
                          }`}
                        >
                          <Icon
                            className={`h-[19px] w-[19px] shrink-0 ${
                              active ? 'text-[#D96548]' : 'text-[#1F6E68] dark:text-[#7CD0C8]'
                            }`}
                            strokeWidth={active ? 2.2 : 1.8}
                            aria-hidden="true"
                          />
                          <span className="truncate">{label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                ))}
              </nav>

              <div className="mt-4 shrink-0 space-y-2.5 border-t border-border pt-4">
                {isAuthenticated && user ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/75 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      data-testid="sidebar-logout-btn"
                      onClick={() => {
                        setMenuOpen(false);
                        void logout().then(() => navigate('/'));
                      }}
                      className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('suite.auth.logoutBtn', 'Log out')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/login"
                      data-testid="sidebar-login-link"
                      onClick={() => setMenuOpen(false)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>{t('suite.auth.loginTab', 'Log in')}</span>
                    </Link>
                    <Link
                      to="/signup"
                      data-testid="sidebar-signup-link"
                      onClick={() => setMenuOpen(false)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#C5DFDC] bg-[#E6F2F1] px-3 text-sm font-semibold text-[#1F6E68] transition-colors hover:bg-[#D7EBE9] dark:border-[#2E5D58] dark:bg-[#17302E] dark:text-[#7CD0C8]"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>{t('suite.auth.signupTab', 'Sign up')}</span>
                    </Link>
                  </div>
                )}

                <Link
                  to="/scan"
                  onClick={() => setMenuOpen(false)}
                  className="bg-gradient-brand flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold text-white shadow-[0_8px_20px_-4px_rgba(224,122,95,0.45)] transition-all active:scale-[0.97]"
                >
                  <ScanLine className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
                  <span>{t('nav.scanCta', 'Scan Label')}</span>
                </Link>
              </div>
            </SheetContent>
          </Sheet>

          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full font-display text-base font-extrabold tracking-tight text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-2.5 sm:text-lg"
          >
            <span className="bg-gradient-brand flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-[0_6px_14px_-3px_rgba(224,122,95,0.45)] sm:h-9 sm:w-9">
              <Leaf className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <span className="hidden sm:inline">{t('brand')}</span>
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <VoiceCommandNavButton />

          <div className="relative flex items-center">
            <Globe
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <select
              aria-label={t('nav.languageLabel')}
              value={currentLang}
              onChange={(e) => setAppLanguage(e.target.value as SupportedLanguage)}
              className="h-9 cursor-pointer appearance-none rounded-full border border-border bg-card pl-7 pr-5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring sm:pl-8 sm:pr-6"
            >
              <option value="en">EN</option>
              <option value="hi">हिं</option>
              <option value="mr">मरा</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-all hover:bg-secondary active:scale-95 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <Link
            to="/scan"
            className="bg-gradient-brand inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-bold text-white shadow-[0_6px_18px_-4px_rgba(224,122,95,0.48)] transition-all hover:shadow-[0_10px_22px_-4px_rgba(209,102,73,0.52)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-10 sm:px-5 sm:text-sm"
          >
            <ScanLine className="h-3.5 w-3.5 sm:hidden" strokeWidth={2.2} aria-hidden="true" />
            <span>{t('nav.scanCta', 'Scan Label')}</span>
            <ArrowRight className="hidden h-3.5 w-3.5 sm:inline" strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
