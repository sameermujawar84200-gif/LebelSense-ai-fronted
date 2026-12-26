import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SafetyLevel } from '../types/ingredient';
import { Badge } from './ui';

interface TrafficLightBadgeProps {
  level: SafetyLevel;
}

export function TrafficLightBadge({ level }: TrafficLightBadgeProps) {
  const { t } = useTranslation();

  if (level === 'safe') {
    return (
      <Badge tone="safe">
        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
        <span>{t('result.safetyCounts.safe')}</span>
      </Badge>
    );
  }

  if (level === 'caution') {
    return (
      <Badge tone="caution">
        <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
        <span>{t('result.safetyCounts.caution')}</span>
      </Badge>
    );
  }

  if (level === 'unverified') {
    return (
      <Badge tone="unverified" data-testid="unverified-ingredient-badge">
        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
        <span>{t('categories.uncertain', 'Uncertain')}</span>
      </Badge>
    );
  }

  return (
    <Badge tone="harmful">
      <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
      <span>{t('result.safetyCounts.harmful')}</span>
    </Badge>
  );
}
