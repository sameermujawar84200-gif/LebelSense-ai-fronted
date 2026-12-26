import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface FssaiCheckState {
  validFormat: boolean;
  normalizedNumber: string;
  licenseTypeLabel: string;
  stateName: string | null;
  foscosUrl: string;
  message: string;
}

interface FssaiLicenseVerifierProps {
  licenseNumber?: string | null;
  compact?: boolean;
}

const FOSCOS_URL = 'https://foscos.fssai.gov.in/';

function localFormatCheck(raw: string): FssaiCheckState {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 14 || (digits[0] !== '1' && digits[0] !== '2')) {
    return {
      validFormat: false,
      normalizedNumber: digits,
      licenseTypeLabel: digits.length !== 14 ? 'Invalid length' : 'Unrecognized prefix',
      stateName: null,
      foscosUrl: FOSCOS_URL,
      message:
        digits.length !== 14
          ? `FSSAI numbers must have 14 digits (found ${digits.length}).`
          : 'FSSAI numbers start with 1 (License) or 2 (Registration).',
    };
  }
  const typeLabel =
    digits[0] === '2'
      ? 'Basic Registration'
      : digits.slice(1, 3) === '00'
        ? 'Central License'
        : 'State License';
  return {
    validFormat: true,
    normalizedNumber: digits,
    licenseTypeLabel: typeLabel,
    stateName: null,
    foscosUrl: FOSCOS_URL,
    message: `Valid 14-digit FSSAI ${typeLabel} format.`,
  };
}

export function FssaiLicenseVerifier({
  licenseNumber,
  compact = true,
}: FssaiLicenseVerifierProps) {
  const { t } = useTranslation();
  const cleanNumber = (licenseNumber || '').trim();
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FssaiCheckState | null>(null);

  useEffect(() => {
    setResult(null);
    setExpanded(false);
  }, [cleanNumber]);

  if (!cleanNumber) return null;

  const handleVerify = async () => {
    if (result) {
      setExpanded((prev) => !prev);
      return;
    }
    setExpanded(true);
    setLoading(true);
    try {
      const res = await fetch('/api/analysis/fssai-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseNumber: cleanNumber }),
      });
      if (!res.ok) throw new Error('Backend check unavailable');
      const data = await res.json();
      setResult({
        validFormat: Boolean(data.validFormat),
        normalizedNumber: data.normalizedNumber || cleanNumber,
        licenseTypeLabel: data.licenseTypeLabel || 'License',
        stateName: data.stateName ?? null,
        foscosUrl: data.foscosUrl || FOSCOS_URL,
        message: data.message || '',
      });
    } catch {
      setResult(localFormatCheck(cleanNumber));
    } finally {
      setLoading(false);
    }
  };

  return (
    <span className="inline-flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => void handleVerify()}
        data-testid="fssai-verify-btn"
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors ${
          result
            ? result.validFormat
              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333] dark:border-safe/30 dark:bg-safe-soft dark:text-safe-foreground'
              : 'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000] dark:border-caution/30 dark:bg-caution-soft dark:text-caution-foreground'
            : 'border-border bg-card text-foreground hover:bg-muted'
        }`}
        title={t('result.fssaiVerifyHint', 'Click to check 14-digit FSSAI license format')}
      >
        <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          {t('result.fssaiLicense')} {cleanNumber}
        </span>
      </button>

      {expanded && (
        <span
          role="status"
          data-testid="fssai-verify-result"
          className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-[11px] leading-snug ${
            compact ? 'max-w-sm' : 'w-full'
          } ${
            result?.validFormat
              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333] dark:border-safe/30 dark:bg-safe-soft dark:text-safe-foreground'
              : 'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000] dark:border-caution/30 dark:bg-caution-soft dark:text-caution-foreground'
          }`}
        >
          {loading ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Checking FSSAI number format...</span>
            </span>
          ) : result ? (
            <>
              <span className="inline-flex items-start gap-1.5 font-medium">
                {result.validFormat ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {result.message}
                  {result.stateName && result.validFormat ? ` · ${result.stateName}` : ''}
                </span>
              </span>
              <a
                href={result.foscosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-80"
              >
                <span>Verify on FoSCoS</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </>
          ) : null}
        </span>
      )}
    </span>
  );
}
