import {
  Check,
  Copy,
  FileDown,
  Loader2,
  MessageCircle,
  Share2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { SavedScanPicker } from '../components/SavedScanPicker';
import { Badge, Button, Card } from '../components/ui';
import {
  FamilyMemberProfile,
  ProductAnalysis,
  UserProfilePreferences,
} from '../types/ingredient';
import { detectAllergenAlerts } from '../utils/analysisLogic';
import { scoreProductByCategory } from '../utils/categoryScoring';
import {
  buildWhatsAppShareText,
  buildWhatsAppUrl,
  evaluateProductForFamilyMembers,
} from '../utils/claimVerification';
import { buildProductPdfFile, downloadProductPdfReport } from '../utils/pdfReport';

interface ShareReportsPageProps {
  history: ProductAnalysis[];
  profile: UserProfilePreferences;
  familyMembers: FamilyMemberProfile[];
}

export function ShareReportsPage({
  history,
  profile,
  familyMembers,
}: ShareReportsPageProps) {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get('id') || history[0]?.id || '';
  const [selectedId, setSelectedId] = useState(initialId);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');
  const [fallbackUrl, setFallbackUrl] = useState('');

  const selectedProduct = useMemo(
    () => history.find((item) => item.id === selectedId) || history[0] || null,
    [history, selectedId]
  );

  const scoreResult = useMemo(() => {
    if (!selectedProduct) return null;
    return scoreProductByCategory(selectedProduct, {
      goal: profile.healthGoal || 'balanced',
      skinType: profile.skinType,
      cosmeticAllergies: profile.cosmeticAllergies,
    });
  }, [selectedProduct, profile]);

  const alerts = useMemo(
    () => (selectedProduct ? detectAllergenAlerts(selectedProduct, profile) : []),
    [selectedProduct, profile]
  );

  const affectedNames = useMemo(() => {
    if (!selectedProduct) return [];
    return evaluateProductForFamilyMembers(selectedProduct, familyMembers)
      .filter((imp) => imp.status === 'affected')
      .map((imp) => imp.memberName);
  }, [selectedProduct, familyMembers]);

  const shareText = useMemo(() => {
    if (!selectedProduct || !scoreResult) return '';
    return buildWhatsAppShareText(selectedProduct, scoreResult.score, {
      affectedMembers: affectedNames,
    });
  }, [selectedProduct, scoreResult, affectedNames]);

  const whatsAppHref = useMemo(() => buildWhatsAppUrl(shareText), [shareText]);

  const handleCopy = async () => {
    if (!shareText) return;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!selectedProduct || !scoreResult) return;
    setBusy(true);
    setNotice('');
    try {
      const res = await downloadProductPdfReport(selectedProduct, scoreResult, alerts);
      if (res.containsNonLatinText) {
        setNotice(t('qaErrors.pdfNonLatinNotice'));
      }
    } catch {
      setNotice(t('qaErrors.pdfFailed'));
    } finally {
      setBusy(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!selectedProduct || !scoreResult) return;
    setBusy(true);
    setNotice('');
    setFallbackUrl('');
    try {
      const { file, blob, filename } = await buildProductPdfFile(
        selectedProduct,
        scoreResult,
        alerts
      );
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
        await nav.share({
          title: `${selectedProduct.name} — LabelSense Report`,
          text: shareText,
          files: [file],
        });
        setNotice(t('suite.share.sharedOk'));
        return;
      }

      // Fallback: auto-download PDF and show safe WhatsApp text link
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
      setFallbackUrl(whatsAppHref);
      setNotice(t('suite.share.pdfFallbackNote'));
    } catch {
      setFallbackUrl(whatsAppHref);
      setNotice(t('suite.share.pdfFallbackNote'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <Share2 className="h-5 w-5" />
          <span>{t('suite.menu.shareReports')}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t('suite.share.title')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('suite.share.subtitle')}
        </p>
      </header>

      <SavedScanPicker
        history={history}
        selectedId={selectedProduct?.id || ''}
        onSelect={(id) => {
          setSelectedId(id);
          setNotice('');
          setFallbackUrl('');
        }}
      />

      {selectedProduct && scoreResult && (
        <Card className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-foreground">
              {t('suite.share.previewTitle')}
            </h2>
            <Badge tone="neutral" className="text-sm tabular-nums">
              {scoreResult.score}/100
            </Badge>
          </div>

          <pre className="whitespace-pre-wrap rounded-xl border border-border bg-secondary/40 p-4 font-sans text-base leading-relaxed text-foreground">
            {shareText}
          </pre>

          {affectedNames.length > 0 && (
            <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
              {t('suite.share.includeFamily')} ({affectedNames.join(', ')})
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              size="lg"
              disabled={busy}
              onClick={handleShareWhatsApp}
              className="min-h-[48px] bg-[#D96548] px-6 text-base font-bold text-white shadow-[0_6px_18px_-4px_rgba(224,122,95,0.45)] hover:bg-[#C45337]"
            >
              {busy ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <MessageCircle className="h-5 w-5" />
              )}
              <span>{busy ? t('suite.share.preparing') : t('suite.share.whatsappBtn')}</span>
            </Button>

            <Button
              variant="secondary"
              size="lg"
              disabled={busy}
              onClick={handleDownloadPdf}
              className="min-h-[48px] px-5 text-base"
            >
              <FileDown className="h-5 w-5" />
              <span>{t('suite.common.downloadPdf')}</span>
            </Button>

            <Button
              variant="outline"
              size="lg"
              onClick={handleCopy}
              className="min-h-[48px] px-5 text-base"
            >
              {copied ? <Check className="h-5 w-5 text-safe" /> : <Copy className="h-5 w-5" />}
              <span>{copied ? t('suite.common.copied') : t('suite.common.copyText')}</span>
            </Button>
          </div>

          {notice && (
            <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-50/70 p-4 dark:bg-amber-950/20">
              <p className="text-base text-foreground">{notice}</p>
              {fallbackUrl && (
                <a
                  href={fallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D96548] px-5 text-base font-bold text-white shadow-[0_6px_18px_-4px_rgba(224,122,95,0.45)] transition-colors hover:bg-[#C45337]"
                >
                  <MessageCircle className="h-5 w-5" />
                  <span>{t('suite.share.openWhatsappLink')}</span>
                </a>
              )}
            </div>
          )}
        </Card>
      )}
    </main>
  );
}
