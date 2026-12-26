import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { setAppLanguage } from '../i18n';
import type { SupportedLanguage } from '../types/ingredient';

interface LanguageSelectorProps {
  className?: string;
}

export function LanguageSelector({ className = '' }: LanguageSelectorProps) {
  const { t, i18n } = useTranslation();
  const currentLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  return (
    <div className={`relative flex items-center ${className}`}>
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
  );
}
