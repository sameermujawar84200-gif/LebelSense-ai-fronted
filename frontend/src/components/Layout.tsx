import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ThemeMode } from '../types/ingredient';
import { AuthRequiredBanner } from './AuthRequiredBanner';
import { Footer } from './Footer';
import { MobileBottomNav } from './MobileBottomNav';
import { Navbar } from './Navbar';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallBanner } from './PWAInstallBanner';

const PRIVATE_BANNER_ROUTES = [
  '/history',
  '/shelf',
  '/profile',
  '/family',
  '/share',
  '/dashboard',
];

interface LayoutProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  children: ReactNode;
}

export function Layout({ theme, onToggleTheme, children }: LayoutProps) {
  const { pathname } = useLocation();
  const showAuthBanner = PRIVATE_BANNER_ROUTES.some((route) => pathname.startsWith(route));

  return (
    <div className="isolate relative flex min-h-screen flex-col overflow-x-clip bg-background text-foreground transition-colors duration-200">
      {/* Deeper warm alabaster canvas (#F5EFE6) with reserved soft peach hero highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-background"
      >
        <div
          className="absolute left-1/2 -top-44 h-[520px] w-[1040px] -translate-x-1/2 rounded-full opacity-80 blur-[100px] dark:opacity-45"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(253, 236, 226, 0.95) 0%, rgba(253, 236, 226, 0.35) 50%, transparent 72%)',
          }}
        />
        <div className="absolute -right-24 top-20 h-[340px] w-[340px] rounded-full bg-[#1F6E68]/[0.05] blur-[110px] dark:bg-[#1F6E68]/15" />
      </div>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[12px] focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
        <main id="main-content" className="flex-1 pb-24 pt-4 md:pb-12">
          {showAuthBanner && <AuthRequiredBanner />}
          {children}
        </main>
        <Footer />
      </div>

      <PWAInstallBanner />
      <OfflineIndicator />
      <MobileBottomNav />
    </div>
  );
}
