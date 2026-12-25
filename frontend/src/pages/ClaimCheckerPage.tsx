import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  HelpCircle,
  Info,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { ChangeEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card } from '../components/ui';
import { apiSaveClaimCheck } from '../services/backendApi';
import { detectCameraFrame, GeminiServiceError } from '../services/apiClient';
import { ProductCategory } from '../types/ingredient';
import { checkClaimsAgainstIngredients } from '../utils/claimVerification';
import {
  compressImageToJpeg,
  getImageErrorTranslationKey,
  ImageUploadError,
  validateImageUploadFile,
} from '../utils/imageCompression';

const QUICK_CLAIMS: Record<ProductCategory, string[]> = {
  food: ['No Added Sugar', 'No Artificial Colors', 'No MSG', 'No Palm Oil', 'Preservative Free'],
  cosmetics: ['Paraben Free', 'Sulfate Free', 'Fragrance Free', 'Preservative Free'],
  supplements: ['No Added Sugar', 'Caffeine Free', 'No Artificial Sweeteners', 'No Artificial Colors'],
};

export function ClaimCheckerPage() {
  const { t } = useTranslation();
  const [category, setCategory] = useState<ProductCategory>('food');
  const [frontPreview, setFrontPreview] = useState<string>('');
  const [backPreview, setBackPreview] = useState<string>('');
  const [frontLoading, setFrontLoading] = useState(false);
  const [backLoading, setBackLoading] = useState(false);
  const [frontStatus, setFrontStatus] = useState<string>('');
  const [backStatus, setBackStatus] = useState<string>('');

  const [claimsInput, setClaimsInput] = useState('');
  const [ingredientsText, setIngredientsText] = useState('');
  const [checkedOnce, setCheckedOnce] = useState(false);

  const parsedClaims = useMemo(
    () =>
      claimsInput
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [claimsInput]
  );

  const results = useMemo(
    () => (checkedOnce ? checkClaimsAgainstIngredients(parsedClaims, ingredientsText) : []),
    [checkedOnce, parsedClaims, ingredientsText]
  );

  const mapUploadErr = (err: unknown): string => {
    if (err instanceof ImageUploadError) {
      return t(getImageErrorTranslationKey(err.code));
    }
    if (err instanceof GeminiServiceError) {
      if (err.code === 'OFFLINE') return t('qaErrors.claimOffline');
      if (err.code === 'BLURRY_IMAGE') return t('qaErrors.claimBlurry');
      if (err.code === 'NO_TEXT_FOUND') return t('qaErrors.claimNoText');
      return err.message;
    }
    return t('suite.claimChecker.photoReadFailed');
  };

  const handleFrontUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateImageUploadFile(file);
    if (!check.ok) {
      setFrontStatus(t(getImageErrorTranslationKey(check.code)));
      return;
    }
    setFrontLoading(true);
    setFrontStatus('');
    try {
      const compressed = await compressImageToJpeg(file, 1400, 0.84);
      setFrontPreview(compressed.previewDataUrl);
      const detection = await detectCameraFrame(compressed.base64, compressed.mimeType, 'capture', category);
      if (detection.qualityIssue === 'blurry') {
        setFrontStatus(t('qaErrors.claimBlurry'));
      } else if (detection.claims && detection.claims.length > 0) {
        setClaimsInput((prev) => {
          const merged = new Set([
            ...prev
              .split(/[\n,]+/)
              .map((s) => s.trim())
              .filter(Boolean),
            ...detection.claims,
          ]);
          return Array.from(merged).join('\n');
        });
        setFrontStatus(t('suite.claimChecker.photoReadOk'));
      } else {
        setFrontStatus(t('qaErrors.claimNoText'));
      }
    } catch (err) {
      setFrontStatus(mapUploadErr(err));
    } finally {
      setFrontLoading(false);
    }
  };

  const handleBackUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateImageUploadFile(file);
    if (!check.ok) {
      setBackStatus(t(getImageErrorTranslationKey(check.code)));
      return;
    }
    setBackLoading(true);
    setBackStatus('');
    try {
      const compressed = await compressImageToJpeg(file, 1400, 0.84);
      setBackPreview(compressed.previewDataUrl);
      const detection = await detectCameraFrame(compressed.base64, compressed.mimeType, 'capture', category);
      if (detection.qualityIssue === 'blurry') {
        setBackStatus(t('qaErrors.claimBlurry'));
      } else if (detection.ingredientsText?.trim()) {
        setIngredientsText(detection.ingredientsText.trim());
        setBackStatus(t('suite.claimChecker.photoReadOk'));
      } else {
        setBackStatus(t('qaErrors.claimNoText'));
      }
    } catch (err) {
      setBackStatus(mapUploadErr(err));
    } finally {
      setBackLoading(false);
    }
  };

  const addQuickClaim = (claim: string) => {
    setClaimsInput((prev) => {
      const list = prev
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.includes(claim)) return prev;
      return [...list, claim].join('\n');
    });
    setCheckedOnce(false);
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <ShieldCheck className="h-5 w-5" />
          <span>{t('suite.menu.claimChecker')}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t('suite.claimChecker.title')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('suite.claimChecker.subtitle')}
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['food', t('categories.food', { defaultValue: 'Food' })],
            ['cosmetics', t('categories.cosmetics', { defaultValue: 'Cosmetics' })],
            ['supplements', t('categories.supplements', { defaultValue: 'Supplements' })],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setCategory(key)}
            className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              category === key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-secondary/50 text-foreground hover:bg-secondary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-4 p-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-foreground">
              {t('suite.claimChecker.frontPhotoTitle')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('suite.claimChecker.frontPhotoHint')}
            </p>
          </div>

          <label className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary/60 bg-primary/5 px-4 py-3 text-base font-semibold text-primary transition-colors hover:bg-primary/10">
            {frontLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Camera className="h-5 w-5" />
            )}
            <span>
              {frontLoading
                ? t('suite.claimChecker.readingPhoto')
                : t('suite.claimChecker.uploadPhoto')}
            </span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFrontUpload}
              className="sr-only"
            />
          </label>

          {frontPreview && (
            <img
              src={frontPreview}
              alt={t('suite.claimChecker.frontPhotoTitle')}
              className="max-h-44 w-full rounded-xl border border-border object-contain bg-muted/30"
            />
          )}
          {frontStatus && (
            <p className="text-sm text-muted-foreground">{frontStatus}</p>
          )}
        </Card>

        <Card className="space-y-4 p-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-foreground">
              {t('suite.claimChecker.backPhotoTitle')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('suite.claimChecker.backPhotoHint')}
            </p>
          </div>

          <label className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary/60 bg-primary/5 px-4 py-3 text-base font-semibold text-primary transition-colors hover:bg-primary/10">
            {backLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Camera className="h-5 w-5" />
            )}
            <span>
              {backLoading
                ? t('suite.claimChecker.readingPhoto')
                : t('suite.claimChecker.uploadPhoto')}
            </span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleBackUpload}
              className="sr-only"
            />
          </label>

          {backPreview && (
            <img
              src={backPreview}
              alt={t('suite.claimChecker.backPhotoTitle')}
              className="max-h-44 w-full rounded-xl border border-border object-contain bg-muted/30"
            />
          )}
          {backStatus && (
            <p className="text-sm text-muted-foreground">{backStatus}</p>
          )}
        </Card>
      </div>

      <Card className="space-y-5 p-6">
        <div className="space-y-2">
          <label htmlFor="claim-input" className="block text-base font-semibold text-foreground">
            {t('suite.claimChecker.claimsLabel')}
          </label>
          <textarea
            id="claim-input"
            rows={3}
            value={claimsInput}
            onChange={(e) => {
              setClaimsInput(e.target.value);
              setCheckedOnce(false);
            }}
            placeholder={t('suite.claimChecker.claimsPlaceholder')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground focus:outline-2 focus:outline-ring"
          />
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-muted-foreground">
              {t('suite.claimChecker.quickClaims')}:
            </span>
            {QUICK_CLAIMS[category].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => addQuickClaim(chip)}
                className="min-h-[38px] rounded-lg border border-border bg-secondary/60 px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                + {chip}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="ingredients-input"
            className="block text-base font-semibold text-foreground"
          >
            {t('suite.claimChecker.ingredientsLabel')}
          </label>
          <textarea
            id="ingredients-input"
            rows={4}
            value={ingredientsText}
            onChange={(e) => {
              setIngredientsText(e.target.value);
              setCheckedOnce(false);
            }}
            placeholder={t('suite.claimChecker.ingredientsPlaceholder')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground focus:outline-2 focus:outline-ring"
          />
        </div>

        <Button
          size="lg"
          className="min-h-[50px] w-full text-base sm:w-auto sm:px-8"
          disabled={parsedClaims.length === 0}
          onClick={() => {
            setCheckedOnce(true);
            const computed = checkClaimsAgainstIngredients(parsedClaims, ingredientsText);
            if (computed.length > 0) {
              void apiSaveClaimCheck({
                category,
                claims: parsedClaims,
                ingredientsText,
                results: computed,
              });
            }
          }}
        >
          <ShieldCheck className="h-5 w-5" />
          {t('suite.claimChecker.checkBtn')}
        </Button>
      </Card>

      {checkedOnce && results.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-foreground">
            {t('suite.claimChecker.resultsTitle')}
          </h2>

          <div className="space-y-3">
            {results.map((res, idx) => (
              <Card
                key={`${res.claim}-${idx}`}
                className={`space-y-2 p-5 ${
                  res.verdict === 'conflict'
                    ? 'border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/20'
                    : res.verdict === 'insufficient_data'
                      ? 'border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20'
                      : 'border-border bg-card'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {res.verdict === 'conflict' ? (
                      <AlertTriangle className="h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
                    ) : res.verdict === 'insufficient_data' ? (
                      <HelpCircle className="h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <CheckCircle2 className="h-6 w-6 shrink-0 text-muted-foreground" />
                    )}
                    <h3 className="font-display text-lg font-bold text-foreground">{res.claim}</h3>
                  </div>
                  <Badge
                    tone={
                      res.verdict === 'conflict'
                        ? 'harmful'
                        : res.verdict === 'insufficient_data'
                          ? 'caution'
                          : 'neutral'
                    }
                    className="text-sm"
                  >
                    {res.verdict === 'conflict'
                      ? t('suite.claimChecker.conflictFound', {
                          items: res.conflictingIngredients.join(', '),
                        })
                      : res.verdict === 'insufficient_data'
                        ? t('suite.common.uncertain')
                        : t('suite.claimChecker.noConflictExact')}
                  </Badge>
                </div>

                {res.verdict === 'insufficient_data' && (
                  <p className="text-base text-muted-foreground">
                    {t('suite.claimChecker.missingList')}
                  </p>
                )}

                {res.verdict === 'no_conflict' && (
                  <p className="text-base text-muted-foreground">
                    {t('suite.claimChecker.noConflictExact')}
                  </p>
                )}
              </Card>
            ))}
          </div>

          <Card className="flex items-start gap-3 border-border bg-muted/40 p-5">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <p className="text-base text-muted-foreground">
              {t('suite.claimChecker.honestyNote')}
            </p>
          </Card>
        </section>
      )}
    </div>
  );
}
