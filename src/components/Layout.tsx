import { ReactNode } from 'react';
import { ThemeMode } from '../types/ingredient';
import { Footer } from './Footer';
import { MobileBottomNav } from './MobileBottomNav';
import { Navbar } from './Navbar';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallBanner } from './PWAInstallBanner';

interface LayoutProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCommandPalette?: () => void;
  children: ReactNode;
}

export function Layout({ theme, onToggleTheme, onOpenCommandPalette, children }: LayoutProps) {
  return (
    <div className="isolate relative flex min-h-screen flex-col overflow-x-clip bg-background text-foreground transition-colors duration-200">
      {/* Airy Lovable-style backdrop: faint dotted grid + soft emerald-to-teal blurred radial glow blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-background"
      >
        <div className="absolute -left-28 -top-28 h-[460px] w-[460px] rounded-full bg-emerald-400/14 blur-[110px] dark:bg-emerald-500/14" />
        <div className="absolute -right-24 -top-20 h-[440px] w-[440px] rounded-full bg-teal-400/12 blur-[110px] dark:bg-teal-500/12" />
        <div className="absolute -bottom-32 left-1/3 h-[420px] w-[420px] rounded-full bg-emerald-300/10 blur-[120px] dark:bg-emerald-600/10" />
        <div className="app-dot-overlay absolute inset-0" />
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
          onOpenCommandPalette={onOpenCommandPalette}
        />
        <main id="main-content" className="flex-1 pb-24 md:pb-12">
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
