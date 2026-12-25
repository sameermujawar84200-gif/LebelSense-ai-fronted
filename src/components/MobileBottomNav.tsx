import { Camera, GitCompare, History, Home, MessageSquareText } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';

export function MobileBottomNav() {
  const { t } = useTranslation();
  const location = useLocation();

  const leftItems = [
    { to: '/', label: t('nav.home'), icon: Home, end: true },
    { to: '/history', label: t('nav.history'), icon: History, end: false },
  ];

  const rightItems = [
    { to: '/ask', label: t('nav.ask'), icon: MessageSquareText, end: false },
    { to: '/compare', label: t('nav.compare'), icon: GitCompare, end: false },
  ];

  const isScanActive =
    location.pathname.startsWith('/scan') || location.pathname.startsWith('/result');

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="glass-pill-nav fixed bottom-3 left-3 right-3 z-40 rounded-full border px-2 md:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center">
        {leftItems.map(({ to, label, icon: Icon, end }) => {
          const isActive = end ? location.pathname === to : location.pathname.startsWith(to);
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-medium transition-colors ${
                isActive ? 'font-bold text-[#1F6E68] dark:text-[#7CD0C8]' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={isActive ? 2.2 : 1.75} aria-hidden="true" />
              <span className="max-w-full truncate">{label}</span>
            </NavLink>
          );
        })}

        <div className="flex items-center justify-center">
          <NavLink
            to="/scan"
            aria-label={t('nav.scan')}
            className="flex flex-col items-center justify-center"
          >
            <motion.span
              whileTap={{ scale: 0.94 }}
              className={`bg-gradient-brand -mt-6 flex h-14 w-14 items-center justify-center rounded-full border-4 border-background text-white shadow-[0_10px_24px_-4px_rgba(217,101,72,0.52)] ${
                isScanActive ? 'ring-2 ring-primary/40 ring-offset-2 ring-offset-background' : ''
              }`}
            >
              <Camera className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
            </motion.span>
          </NavLink>
        </div>

        {rightItems.map(({ to, label, icon: Icon, end }) => {
          const isActive = end ? location.pathname === to : location.pathname.startsWith(to);
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-medium transition-colors ${
                isActive ? 'font-bold text-[#1F6E68] dark:text-[#7CD0C8]' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={isActive ? 2.2 : 1.75} aria-hidden="true" />
              <span className="max-w-full truncate">{label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
