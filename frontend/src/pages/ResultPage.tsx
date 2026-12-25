import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Camera,
  Candy,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Droplets,
  FlaskConical,
  GitCompare,
  HeartPulse,
  ImageUp,
  Leaf,
  Lock,
  MessageSquareText,
  Milk,
  ShieldCheck,
  ShieldQuestion,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Users,
  Utensils,
  Wheat,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AllergenBanner } from '../components/AllergenBanner';
import { CameraCapture } from '../components/CameraCapture';
import { CategoryBadge } from '../components/CategoryTabs';
import { DetectorsPanel } from '../components/DetectorsPanel';
import { HealthScoreGauge } from '../components/HealthScoreGauge';
import { IngredientBadge } from '../components/IngredientBadge';
import { IngredientExplainerDrawer } from '../components/IngredientExplainerDrawer';
import { NutritionBars } from '../components/NutritionBars';
import { PackDatesBlock } from '../components/PackDatesBlock';
import { ProductImage } from '../components/ProductImage';
import { ResultActionsBar } from '../components/ResultActionsBar';
import { ServingPortionSimulator } from '../components/ServingPortionSimulator';
import { SpokenSummaryCard } from '../components/SpokenSummaryCard';
import { Badge, Button, Card, Input, Modal, Skeleton, Toast } from '../components/ui';
import { WhyThisScorePanel } from '../components/WhyThisScorePanel';
import { useAssistantContext } from '../context/AssistantContext';
import { getProductById } from '../services/mockAnalysisService';
import {
  FamilyMemberProfile,
  HealthGoalMode,
  ProductAnalysis,
  ProductIngredient,
  SafetyLevel,
  UserProfilePreferences,
} from '../types/ingredient';
import {
  calculateSafetyBreakdown,
  detectAllergenAlerts,
  evaluateAllergenStatus,
} from '../utils/analysisLogic';
import { detectHiddenSugars, detectMisleadingClaims } from '../utils/detectors';
import {
  computeAnalysisConfidence,
  getHealthierAlternatives,
  getIngredientReferenceTags,
  loadFeedbackMap,
  logProductAsEaten,
  saveProductFeedback,
} from '../utils/productExtras';
import {
  buildCosmeticFlagSummary,
  buildSupplementFacts,
  scoreProductByCategory,
} from '../utils/categoryScoring';
import {
  analyzeProductNutrition,
  evaluateProductForFamilyMembers,
} from '../utils/claimVerification';
import {
  buildPlainLanguageVerdict,
  buildSimulatedProduct,
  simulateNutrientsForPortion,
} from '../utils/portionSimulator';
import { compressImageToJpeg } from '../utils/imageCompression';
import { verifyOpenFoodFactsData } from '../utils/indianVerification';

interface ResultPageProps {
  profile: UserProfilePreferences;
  familyMembers?: FamilyMemberProfile[];
  activeMemberId?: string;
  onSelectFamilyMember?: (memberId: string) => void;
  history: ProductAnalysis[];
  onSetHealthGoal: (goal: HealthGoalMode) => void;
  onUpdateScanImage?: (id: string, imageUrl: string, fallbackProduct?: ProductAnalysis) => void;
  onUpdateScanDates?: (
    id: string,
    dates: { mfgDate?: string; expiryDate?: string; bestBeforeText?: string },
    fallbackProduct?: ProductAnalysis
  ) => void;
  onToggleFavorite?: (id: string) => void;
}

const GOAL_MODES: HealthGoalMode[] = ['balanced', 'weightLoss', 'diabetic', 'kids', 'gym'];

function getIngredientCategoryIcon(ing: ProductIngredient) {
  if (ing.safetyLevel === 'unverified') {
    return { Icon: ShieldQuestion, tint: 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
  }
  const text = `${ing.name} ${ing.role || ''} ${ing.purpose || ''} ${ing.insNumber || ''}`.toLowerCase();
  if (/ins\s*\d|preservative|colour|color|emulsifier|stabilizer|acidity|antioxidant|enhancer|thickener|additive|tbhq|msg/.test(text)) {
    return { Icon: FlaskConical, tint: 'bg-violet-500/12 text-violet-700 dark:text-violet-300' };
  }
  if (/milk|whey|casein|butter|cheese|dairy|lactose|cream|curd/.test(text)) {
    return { Icon: Milk, tint: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' };
  }
  if (/sugar|syrup|glucose|fructose|sucrose|honey|jaggery|dextrose|maltodextrin|sweetener|stevia/.test(text)) {
    return { Icon: Candy, tint: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' };
  }
  if (/oil|fat|palm|ghee|margarine|shorten|butterfat|lipid/.test(text)) {
    return { Icon: Droplets, tint: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' };
  }
  if (/wheat|flour|maida|oat|rice|corn|maize|ragi|millet|barley|grain|cereal|atta|noodle/.test(text)) {
    return { Icon: Wheat, tint: 'bg-orange-500/12 text-orange-700 dark:text-orange-300' };
  }
  if (/spice|herb|turmeric|chilli|pepper|ginger|garlic|almond|nut|seed|fruit|veg|leaf|natural|water/.test(text)) {
    return { Icon: Leaf, tint: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' };
  }
  return { Icon: Sparkles, tint: 'bg-teal-500/12 text-teal-700 dark:text-teal-300' };
}

export function ResultPage({
  profile,
  familyMembers = [],
  activeMemberId,
  onSelectFamilyMember,
  history,
  onSetHealthGoal,
  onUpdateScanImage,
  onUpdateScanDates,
  onToggleFavorite,
}: ResultPageProps) {
  const { t } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const { setPageState, clearPageState } = useAssistantContext();
  const { id } = useParams<{ id?: string }>();
  const location = useLocation();
  const stateResult = (location.state as { result?: ProductAnalysis } | null)?.result;

  const baseProduct =
    history.find((item) => item.id === id) ?? stateResult ?? getProductById(id);

  const [overrideImageUrl, setOverrideImageUrl] = useState<string | null>(null);
  const [overrideDates, setOverrideDates] = useState<{
    mfgDate?: string;
    expiryDate?: string;
    bestBeforeText?: string;
  } | null>(null);
  const [cameraRetakeOpen, setCameraRetakeOpen] = useState(false);
  const [photoToast, setPhotoToast] = useState<string | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [failedAltImgs, setFailedAltImgs] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const product = useMemo(() => {
    if (!baseProduct) return undefined;
    return {
      ...baseProduct,
      ...(overrideImageUrl
        ? { imageUrl: overrideImageUrl, imageSource: 'user-upload' as const }
        : {}),
      ...(overrideDates ?? {}),
    };
  }, [baseProduct, overrideImageUrl, overrideDates]);

  const [activeGoal, setActiveGoal] = useState<HealthGoalMode>(
    profile.healthGoal ?? 'balanced'
  );
  const [selectedIngredient, setSelectedIngredient] = useState<ProductIngredient | null>(null);
  const [safetyFilter, setSafetyFilter] = useState<'all' | SafetyLevel>('all');
  const [expandedIngredients, setExpandedIngredients] = useState<Record<string, boolean>>({});
  const [servings, setServings] = useState<number>(1);
  const [feedbackVote, setFeedbackVote] = useState<'up' | 'down' | null>(null);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSaved, setFeedbackSaved] = useState(false);

  useEffect(() => {
    if (profile.healthGoal) {
      setActiveGoal(profile.healthGoal);
    }
  }, [profile.healthGoal]);

  useEffect(() => {
    setOverrideImageUrl(null);
    setOverrideDates(null);
    setFailedAltImgs({});
    if (!baseProduct) return;
    // Brief smooth skeleton-to-content reveal when switching products
    let timerId: number | undefined;
    if (!prefersReducedMotion) {
      setIsTransitioning(true);
      timerId = window.setTimeout(() => setIsTransitioning(false), 220);
    } else {
      setIsTransitioning(false);
    }
    // Expand caution/harmful items and first two items automatically for quick scannability
    const initialExpanded: Record<string, boolean> = {};
    baseProduct.ingredients.forEach((ing, idx) => {
      if (ing.safetyLevel !== 'safe' || idx < 2) {
        initialExpanded[ing.id] = true;
      }
    });
    setExpandedIngredients(initialExpanded);
    setSafetyFilter('all');
    setServings(1);
    const existingFeedback = loadFeedbackMap()[baseProduct.id];
    setFeedbackVote(existingFeedback?.vote ?? null);
    setFeedbackComment(existingFeedback?.comment ?? '');
    setFeedbackSaved(Boolean(existingFeedback));
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [baseProduct?.id, prefersReducedMotion]);

  const handleApplyReplacementPhoto = async (source: File | string) => {
    if (!baseProduct) return;
    try {
      const compressed = await compressImageToJpeg(source, 640, 0.78);
      setOverrideImageUrl(compressed.previewDataUrl);
      onUpdateScanImage?.(baseProduct.id, compressed.previewDataUrl, baseProduct);
      setCameraRetakeOpen(false);
      setPhotoToast(t('result.photoUpdatedToast'));
    } catch {
      setCameraRetakeOpen(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleApplyReplacementPhoto(file);
    }
    e.target.value = '';
  };

  const activeCategory = product?.productCategory ?? 'food';

  const scoreResult = useMemo(() => {
    if (!product) return null;
    return scoreProductByCategory(product, {
      goal: activeGoal,
      skinType: profile.skinType,
      cosmeticAllergies: profile.cosmeticAllergies,
    });
  }, [product, activeGoal, profile.skinType, profile.cosmeticAllergies]);

  const portionMeta = useMemo(() => {
    if (!product || activeCategory === 'cosmetics') {
      return { hasAnyNutritionData: false, scaledGrams: null as number | null, servingUnit: 'g' as const };
    }
    const sim = simulateNutrientsForPortion(product, servings);
    return {
      hasAnyNutritionData: sim.hasAnyNutritionData,
      scaledGrams: sim.scaledGrams,
      servingUnit: sim.servingUnit,
    };
  }, [product, activeCategory, servings]);

  const liveScoreResult = useMemo(() => {
    if (!product || !scoreResult) return null;
    if (activeCategory === 'cosmetics' || !portionMeta.hasAnyNutritionData || Math.abs(servings - 1) < 0.01) {
      return scoreResult;
    }
    const simulatedProduct = buildSimulatedProduct(product, servings);
    return scoreProductByCategory(simulatedProduct, {
      goal: activeGoal,
      skinType: profile.skinType,
      cosmeticAllergies: profile.cosmeticAllergies,
    });
  }, [product, scoreResult, activeCategory, portionMeta.hasAnyNutritionData, servings, activeGoal, profile.skinType, profile.cosmeticAllergies]);

  const activePortionLabel = useMemo(() => {
    if (activeCategory === 'cosmetics' || !portionMeta.hasAnyNutritionData || Math.abs(servings - 1) < 0.01) {
      return undefined;
    }
    return portionMeta.scaledGrams !== null
      ? `${servings}× (${portionMeta.scaledGrams} ${portionMeta.servingUnit})`
      : `${servings}× serving`;
  }, [activeCategory, portionMeta, servings]);

  const plainVerdict = useMemo(() => {
    if (!liveScoreResult) return '';
    return buildPlainLanguageVerdict(
      liveScoreResult.score,
      liveScoreResult.loweredBy,
      liveScoreResult.raisedBy,
      activeCategory
    );
  }, [liveScoreResult, activeCategory]);

  const cosmeticFlags = useMemo(() => {
    if (!product || activeCategory !== 'cosmetics') return null;
    return buildCosmeticFlagSummary(product.ingredients, {
      skinType: profile.skinType,
      cosmeticAllergies: profile.cosmeticAllergies,
    });
  }, [product, activeCategory, profile.skinType, profile.cosmeticAllergies]);

  const supplementFacts = useMemo(() => {
    if (!product || activeCategory !== 'supplements') return null;
    return (
      product.supplementFacts ||
      buildSupplementFacts({
        ingredients: product.ingredients,
        rawText: product.rawIngredientsText,
        servingSize: product.servingSize,
        nutrition: product.nutrition,
      })
    );
  }, [product, activeCategory]);

  const offVerification = useMemo(
    () =>
      product && activeCategory === 'food'
        ? product.offVerification || verifyOpenFoodFactsData(product)
        : null,
    [product, activeCategory]
  );

  const hiddenSugars = useMemo(() => {
    if (!product || activeCategory !== 'food') return [];
    return detectHiddenSugars(
      product.rawIngredientsText || product.ingredients.map((i) => i.name).join(', '),
      product.ingredients
    );
  }, [product, activeCategory]);

  const claimFlags = useMemo(() => {
    if (!product) return [];
    return detectMisleadingClaims(
      product.claims ?? [],
      product.rawIngredientsText || '',
      product.ingredients,
      product.nutrition
    );
  }, [product]);

  const alerts = useMemo(
    () => (product ? detectAllergenAlerts(product, profile) : []),
    [product, profile]
  );

  const allergenVerification = useMemo(
    () => (product ? product.allergenVerification || evaluateAllergenStatus(product) : undefined),
    [product]
  );

  const unverifiedIngredients = useMemo(
    () => (product ? product.ingredients.filter((i) => i.safetyLevel === 'unverified') : []),
    [product]
  );

  const confidenceInfo = useMemo(
    () => (product ? computeAnalysisConfidence(product) : null),
    [product]
  );

  const alternatives = useMemo(() => {
    if (!product || !scoreResult || scoreResult.score >= 85) return [];
    if (activeCategory !== 'food') {
      return history
        .filter(
          (item) =>
            item.id !== product.id &&
            (item.productCategory ?? 'food') === activeCategory &&
            item.healthScore > scoreResult.score
        )
        .slice(0, 4)
        .map((item) => ({
          id: item.id,
          name: item.name,
          score: item.healthScore,
          reason: item.summary,
          linkedProductId: item.id,
          imageUrl: item.imageUrl,
        }));
    }
    return getHealthierAlternatives(product, history);
  }, [product, scoreResult, history, activeCategory]);

  const handleLogIntake = () => {
    if (!product) return;
    logProductAsEaten(product, servings);
    setPhotoToast(
      t('extras.intakeLoggedToast', { name: product.name, servings })
    );
  };

  const handleSaveFeedback = (e: FormEvent) => {
    e.preventDefault();
    if (!product || !feedbackVote) return;
    saveProductFeedback({
      productId: product.id,
      vote: feedbackVote,
      comment: feedbackComment.trim(),
      updatedAt: new Date().toISOString(),
    });
    setFeedbackSaved(true);
  };

  useEffect(() => {
    if (!product || !scoreResult) {
      clearPageState();
      return;
    }
    setPageState({
      pageType: 'result',
      product,
      scoreResult,
      alerts,
    });
  }, [product, scoreResult, alerts, setPageState, clearPageState]);

  useEffect(() => {
    return () => {
      clearPageState();
    };
  }, [clearPageState]);

  if (!product || !scoreResult) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <h1 className="font-display text-2xl font-bold text-foreground dark:text-slate-100">
          {t('result.emptyTitle')}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('result.emptyDesc')}</p>
        <Link
          to="/scan"
          className="bg-gradient-brand mt-6 inline-flex h-11 items-center rounded-[12px] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_-4px_hsl(160_84%_39%/0.4)] transition-all hover:opacity-95 active:scale-[0.98]"
        >
          {t('result.backToScan')}
        </Link>
      </div>
    );
  }

  const breakdown = calculateSafetyBreakdown(product.ingredients);

  const visibleIngredients =
    safetyFilter === 'all'
      ? product.ingredients
      : product.ingredients.filter((i) => i.safetyLevel === safetyFilter);

  const toggleExpand = (ingId: string) => {
    setExpandedIngredients((prev) => ({
      ...prev,
      [ingId]: !prev[ingId],
    }));
  };

  return (
    <div>
      {/* Sticky Summary Bar on Desktop */}
      <div className="sticky top-[80px] z-30 hidden px-4 sm:block sm:px-6">
        <div className="glass-pill-nav mx-auto flex max-w-[1200px] items-center justify-between gap-4 rounded-full px-5 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="font-display text-sm font-extrabold text-[#D96548] tabular-nums dark:text-[#F6B49F]">
              {(liveScoreResult ?? scoreResult).score}/100
            </span>
            <span className="text-border" aria-hidden="true">
              |
            </span>
            <p className="truncate font-display text-sm font-bold text-foreground">
              {product.name}
            </p>
            <span className="hidden font-mono text-xs text-muted-foreground tabular-nums md:inline">
              ({breakdown.safe} {t('result.safetyCounts.safe')} · {breakdown.caution}{' '}
              {t('result.safetyCounts.caution')} · {breakdown.harmful}{' '}
              {t('result.safetyCounts.harmful')}
              {breakdown.unverified > 0
                ? ` · ${breakdown.unverified} ${t('categories.uncertain', 'Uncertain')}`
                : ''})
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={`/compare?a=${encodeURIComponent(product.id)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <GitCompare className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('result.compareBtn')}</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6 lg:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/scan"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('result.backToScan')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {onToggleFavorite && (
              <Button
                variant={product.isFavorite ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => onToggleFavorite(product.id)}
                className={product.isFavorite ? 'border-primary/40 text-primary' : ''}
              >
                {product.isFavorite ? (
                  <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {product.isFavorite
                    ? t('suite.shelf.savedOnShelf')
                    : t('suite.shelf.saveToShelf')}
                </span>
              </Button>
            )}
            <ResultActionsBar
              product={product}
              scoreResult={scoreResult}
              alerts={alerts}
              affectedFamilyNames={
                familyMembers.length > 0
                  ? evaluateProductForFamilyMembers(product, familyMembers)
                      .filter((m) => m.status === 'affected')
                      .map((m) => m.memberName)
                  : []
              }
            />
            <Link
              to={`/compare?a=${encodeURIComponent(product.id)}`}
              className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-border bg-card px-3.5 text-xs font-semibold text-foreground card-soft-shadow transition-colors hover:bg-muted sm:hidden"
            >
              <GitCompare className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('result.compareBtn')}</span>
            </Link>
          </div>
        </div>

        {/* Health Goal & Family Member Switcher */}
        <Card className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {familyMembers.length > 0 && onSelectFamilyMember && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{t('extras.familyMemberLabel')}:</span>
              </span>
              <div
                role="group"
                aria-label={t('extras.familyMemberLabel')}
                className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900"
              >
                {familyMembers.map((member) => {
                  const selected = member.id === activeMemberId;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onSelectFamilyMember(member.id)}
                      data-testid={`result-family-btn-${member.id}`}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-primary text-primary-foreground shadow-[var(--shadow-soft-sm)]'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {member.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('result.healthGoalLabel')}:
            </span>
            <div
              role="group"
              aria-label={t('result.healthGoalLabel')}
              className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900"
            >
              {GOAL_MODES.map((goal) => (
                <button
                  key={goal}
                  type="button"
                  aria-pressed={activeGoal === goal}
                  onClick={() => {
                    setActiveGoal(goal);
                    onSetHealthGoal(goal);
                  }}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeGoal === goal
                      ? 'bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t(`goals.${goal}`)}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* Front-of-Pack Estimate Warning + One-Tap Scan Back Button */}
        {(product.isEstimatedFromFront || product.analysisSource === 'gemini-estimate') && (
          <div
            role="status"
            data-testid="front-estimate-scan-back-banner"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50/90 px-5 py-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div>
                <p className="font-display text-sm font-bold">{t('smartScan.scanBackPromptTitle')}</p>
                <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                  {t('smartScan.scanBackPromptDesc')}
                </p>
              </div>
            </div>
            <Link
              to="/scan?mode=camera"
              data-testid="result-scan-back-btn"
              className="bg-gradient-brand inline-flex h-10 shrink-0 items-center gap-2 rounded-[12px] px-4 text-xs font-semibold text-white shadow-[0_6px_18px_-4px_hsl(160_84%_39%/0.4)] transition-all hover:opacity-95 active:scale-[0.98]"
            >
              <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('smartScan.scanBackCtaBtn')}</span>
            </Link>
          </div>
        )}

        {/* Allergen & Diet Banner (separate from health score) */}
        <AllergenBanner alerts={alerts} allergenVerification={allergenVerification} />

        {/* Spoken AI Summary with Animated Female Avatar */}
        <SpokenSummaryCard
          mode="result"
          product={product}
          score={scoreResult.score}
          allergens={alerts.map((a) => a.key)}
        />

        {/* Product Overview + Large Animated Circular Health Score Gauge (with brief skeleton transition) */}
        <AnimatePresence mode="wait">
          {isTransitioning ? (
            <motion.div
              key="result-skeleton"
              initial={{ opacity: 0.6 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="grid grid-cols-1 gap-6 lg:grid-cols-3"
              aria-busy="true"
              aria-label="Loading analysis"
            >
              <Card className="flex flex-col items-center justify-center gap-4 p-8">
                <Skeleton className="h-48 w-48 rounded-full" />
                <Skeleton className="h-5 w-32 rounded-lg" />
                <Skeleton className="h-3 w-44 rounded-lg" />
              </Card>
              <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
                <div className="flex flex-col gap-5 sm:flex-row">
                  <Skeleton className="aspect-square w-36 shrink-0 rounded-2xl sm:w-44" />
                  <div className="flex-1 space-y-3">
                    <Skeleton className="h-3 w-48 rounded" />
                    <Skeleton className="h-8 w-3/4 rounded-lg" />
                    <Skeleton className="h-4 w-full rounded" />
                    <Skeleton className="h-4 w-5/6 rounded" />
                    <Skeleton className="h-4 w-2/5 rounded" />
                  </div>
                </div>
                <Skeleton className="h-10 w-full rounded-xl" />
              </Card>
            </motion.div>
          ) : (
            <motion.div
              key={`result-overview-${product.id}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 gap-6 lg:grid-cols-3"
            >
              <Card className="flex items-center justify-center p-6 sm:p-7 lg:col-span-3">
                <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <HealthScoreGauge
                      score={liveScoreResult ? liveScoreResult.score : scoreResult.score}
                      baselineScore={scoreResult.score}
                      verdict={plainVerdict}
                      portionLabel={activePortionLabel}
                      layout="horizontal"
                      size={162}
                    />
                  </div>
                  {activeCategory !== 'cosmetics' && portionMeta.hasAnyNutritionData && (
                    <div className="shrink-0 rounded-2xl border border-[#E5D9CC] bg-[#F9F7F5] px-4 py-3 text-xs dark:border-border dark:bg-secondary/60 lg:w-[230px]">
                      <p className="font-semibold text-foreground">
                        {t('simulator.quickPortionHint', 'Try a different portion')}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {t(
                          'simulator.quickPortionSub',
                          'Slide below to see sugar, calories, daily limits & score update live.'
                        )}
                      </p>
                      <a
                        href="#serving-simulator"
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-[#1F6E68] underline-offset-2 hover:underline dark:text-[#7CD0C8]"
                      >
                        {t('simulator.jumpToSlider', 'Adjust serving size ↓')}
                      </a>
                    </div>
                  )}
                </div>
              </Card>

          <Card className="flex flex-col justify-between gap-5 p-6 lg:col-span-3">
            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="flex shrink-0 flex-col gap-2">
                <ProductImage
                  src={product.imageUrl}
                  alt={product.name}
                  category={product.category}
                  brand={product.brand}
                  quantity={product.quantity || product.servingSize}
                  imageSource={product.imageSource}
                  loading="eager"
                  zoomable
                  className="aspect-square w-36 rounded-2xl border border-slate-200/80 shadow-xs dark:border-border sm:w-44"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                  aria-label={t('result.replacePhotoBtn')}
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ImageUp className="h-3.5 w-3.5 text-primary dark:text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('result.replacePhotoBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraRetakeOpen(true)}
                    aria-label="Retake product photo with camera"
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-slate-700 transition-colors hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Camera className="h-3.5 w-3.5 text-primary dark:text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <CategoryBadge category={activeCategory} />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span>{product.brand}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>{product.category}</span>
                  {product.quantity && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                        {t('result.quantityLabel')}: {product.quantity}
                      </span>
                    </>
                  )}
                  {activeCategory === 'food' && product.fssaiLicense && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums">
                        {t('result.fssaiLicense')} {product.fssaiLicense}
                      </span>
                    </>
                  )}
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-foreground dark:text-slate-100 sm:text-[28px]">
                  {product.name}
                </h1>
                <PackDatesBlock
                  product={product}
                  editable
                  onSaveDates={(dates) => {
                    if (!baseProduct) return;
                    setOverrideDates(dates);
                    onUpdateScanDates?.(baseProduct.id, dates, baseProduct);
                    setPhotoToast(t('packDates.datesUpdatedToast'));
                  }}
                />
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {product.summary}
                </p>

                {confidenceInfo && (
                  <div
                    title={confidenceInfo.reason}
                    className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs"
                  >
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        confidenceInfo.level === 'High'
                          ? 'text-primary dark:text-emerald-400'
                          : confidenceInfo.level === 'Medium'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {t('extras.confidenceLabel')}: {t(`extras.confidence${confidenceInfo.level}`)}
                      </span>
                    </span>
                    {product.imageSource === 'openfoodfacts' && (
                      <>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {t('result.imageSourceOff')}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-border/80 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  {t('result.servingSize')}:{' '}
                  <strong className="text-foreground">
                    {product.servingSize}
                  </strong>
                </span>
                {activeCategory === 'food' && product.isVegetarian && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{t('result.dietTags.veg')}</span>
                  </>
                )}
                {activeCategory === 'food' && product.isVegan && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{t('result.dietTags.vegan')}</span>
                  </>
                )}
                {activeCategory === 'food' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {product.isJainFriendly ? t('result.dietTags.jain') : t('result.dietTags.notJain')}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums">
                  <span className="text-primary dark:text-emerald-400">
                    {breakdown.safe} {t('result.safetyCounts.safe')}
                  </span>
                  <span className="text-amber-700 dark:text-amber-400">
                    {breakdown.caution} {t('result.safetyCounts.caution')}
                  </span>
                  <span className="text-red-700 dark:text-red-400">
                    {breakdown.harmful} {t('result.safetyCounts.harmful')}
                  </span>
                  {breakdown.unverified > 0 && (
                    <span className="text-slate-600 dark:text-slate-300">
                      {breakdown.unverified} {t('categories.uncertain', 'Uncertain')}
                    </span>
                  )}
                </div>

                {activeCategory === 'food' && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={t('extras.intakeServingsLabel')}
                      value={servings}
                      onChange={(e) => setServings(Number(e.target.value))}
                      className="h-8 cursor-pointer rounded-lg border border-border bg-card px-2 font-mono text-[11px] font-semibold text-slate-700 dark:border-border dark:bg-card dark:text-slate-200"
                    >
                      <option value={0.5}>0.5x</option>
                      <option value={1}>1x</option>
                      <option value={2}>2x</option>
                    </select>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleLogIntake}
                      data-testid="log-intake-btn"
                    >
                      <Utensils className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>{t('extras.intakeLogBtn')}</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Serving & Portion Simulator + Live Daily-Limit Bars */}
        {activeCategory !== 'cosmetics' && portionMeta.hasAnyNutritionData && liveScoreResult && (
          <Card id="serving-simulator" className="scroll-mt-24 p-6">
            <ServingPortionSimulator
              product={product}
              multiplier={servings}
              onMultiplierChange={setServings}
              liveScore={liveScoreResult.score}
              baselineScore={scoreResult.score}
            />
          </Card>
        )}

        {/* Transparent Explainable Score Breakdown (Positives vs Concerns) */}
        <WhyThisScorePanel
          scoreResult={liveScoreResult ?? scoreResult}
          category={activeCategory}
          portionLabel={activePortionLabel}
        />

        {/* AI Nutrition Summary (Food & Supplements) + Buying Criteria Link */}
        {(() => {
          const nutritionInsight = analyzeProductNutrition(product);
          return (
            <Card className="space-y-4 p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <HeartPulse className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-foreground">
                    {t('suite.nutrition.title')}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {nutritionInsight.applicable && (
                    <Link to={`/ai-nutrition?id=${encodeURIComponent(product.id)}`}>
                      <Button variant="secondary" size="sm" className="min-h-[40px]">
                        {t('suite.nutrition.openFullPage')}
                      </Button>
                    </Link>
                  )}
                  <Link to={`/recommendations?id=${encodeURIComponent(product.id)}`}>
                    <Button variant="outline" size="sm" className="min-h-[40px]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('suite.recommendations.openPage')}
                    </Button>
                  </Link>
                </div>
              </div>

              {nutritionInsight.applicable ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl bg-emerald-500/10 p-4">
                    <p className="mb-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      {t('suite.nutrition.strengthsTitle')}
                    </p>
                    {nutritionInsight.strengths.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t('suite.nutrition.noStrengths')}
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-sm text-foreground">
                        {nutritionInsight.strengths.slice(0, 4).map((s) => (
                          <li key={s.id} className="flex justify-between gap-2">
                            <span>{t(s.titleKey)}</span>
                            <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                              {s.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-xl bg-amber-500/10 p-4">
                    <p className="mb-2 text-sm font-bold text-amber-800 dark:text-amber-300">
                      {t('suite.nutrition.concernsTitle')}
                    </p>
                    {nutritionInsight.concerns.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t('suite.nutrition.noConcerns')}
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-sm text-foreground">
                        {nutritionInsight.concerns.slice(0, 4).map((c) => (
                          <li key={c.id} className="flex justify-between gap-2">
                            <span>{t(c.titleKey)}</span>
                            <span className="font-mono text-xs font-semibold text-amber-800 dark:text-amber-300">
                              {c.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t(nutritionInsight.disclaimerKey)}
                </p>
              )}
              <p className="text-xs text-muted-foreground">{t(nutritionInsight.disclaimerKey)}</p>
            </Card>
          );
        })()}

        {/* Family Impact Panel (shows who is affected) */}
        {familyMembers.length > 0 && (
          <Card className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-primary" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('suite.family.impactPreviewTitle')}
                </h2>
              </div>
              <Link to="/family">
                <Button variant="outline" size="sm" className="min-h-[40px]">
                  {t('suite.menu.familyProfiles')}
                </Button>
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {evaluateProductForFamilyMembers(product, familyMembers).map((imp) => (
                <div
                  key={imp.memberId}
                  className={`rounded-xl border p-3.5 ${
                    imp.status === 'affected'
                      ? 'border-rose-500/40 bg-rose-500/10'
                      : imp.status === 'caution'
                        ? 'border-amber-500/40 bg-amber-500/10'
                        : 'border-emerald-500/30 bg-emerald-500/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-foreground">
                      {imp.memberName}
                    </span>
                    <Badge
                      tone={
                        imp.status === 'affected'
                          ? 'harmful'
                          : imp.status === 'caution'
                            ? 'caution'
                            : 'safe'
                      }
                      className="text-[11px]"
                    >
                      {imp.status === 'affected'
                        ? t('suite.family.statusAffected')
                        : imp.status === 'caution'
                          ? t('suite.family.statusCaution')
                          : t('suite.family.statusClear')}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {imp.reasons.length > 0 ? imp.reasons[0] : t('suite.family.noReasons')}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Indian Food & Open Food Facts Verification Card */}
        {offVerification && (
          <Card data-testid="indian-verification-card" className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-foreground dark:text-slate-100">
                  {t('result.verificationTitle', 'Indian Food & Open Food Facts Verification')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {offVerification.note}
                </p>
              </div>
              <span
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                  offVerification.overallStatus === 'Verified'
                    ? 'border-emerald-300 bg-emerald-50 text-primary-text dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                }`}
              >
                {offVerification.overallStatus === 'Verified'
                  ? t('result.verifiedBadge', 'Verified')
                  : t('result.notVerifiedBadge', 'Not verified')}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {offVerification.checks.map((chk) => (
                <div
                  key={chk.key}
                  className="rounded-xl border border-slate-200 bg-muted/50 p-3.5 dark:border-border dark:bg-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {chk.label}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        chk.status === 'Verified'
                          ? 'bg-emerald-100 text-primary-text dark:bg-emerald-950/70 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                      }`}
                    >
                      {chk.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {chk.detail}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Cosmetics: Safety Flags & Skin Profile Card */}
        {cosmeticFlags && (
          <Card data-testid="cosmetic-flags-card" className="space-y-4 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('categories.cosmeticFlags.title', 'Cosmetic Safety Flags')}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('categories.cosmeticFlags.subtitle')}
                </p>
              </div>
              <Badge tone="neutral">
                {t('categories.skinProfile.skinTypeLabel', 'Skin type')}:{' '}
                {t(`categories.skinProfile.skinTypes.${profile.skinType || 'normal'}`)}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  key: 'parabens',
                  label: t('categories.cosmeticFlags.parabens', 'Parabens'),
                  items: cosmeticFlags.parabens,
                },
                {
                  key: 'sulfates',
                  label: t('categories.cosmeticFlags.sulfates', 'Sulfates'),
                  items: cosmeticFlags.sulfates,
                },
                {
                  key: 'fragrance',
                  label: t('categories.cosmeticFlags.fragrance', 'Fragrance / Parfum'),
                  items: cosmeticFlags.fragranceTerms,
                },
                {
                  key: 'allergens',
                  label: t('categories.cosmeticFlags.commonAllergens', 'Common Allergens'),
                  items: cosmeticFlags.commonAllergens,
                },
              ].map((flag) => {
                const found = flag.items.length > 0;
                return (
                  <div
                    key={flag.key}
                    className={`rounded-2xl border p-4 ${
                      found
                        ? 'border-amber-500/35 bg-amber-500/10'
                        : 'border-emerald-500/25 bg-emerald-500/8'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground">{flag.label}</span>
                      <Badge tone={found ? 'caution' : 'safe'} className="px-2 py-0.5 text-[10px]">
                        {found
                          ? t('categories.cosmeticFlags.detected', 'Detected')
                          : t('categories.cosmeticFlags.noneFound', 'None detected')}
                      </Badge>
                    </div>
                    {found && (
                      <p className="mt-2 text-[11px] leading-relaxed text-foreground/85">
                        {flag.items.join(', ')}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {cosmeticFlags.allergyConflicts.length > 0 && (
              <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-900 dark:text-red-200">
                <p className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t('categories.cosmeticFlags.allergyConflict')}</span>
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {cosmeticFlags.allergyConflicts.map((c) => (
                    <li key={c.allergy}>
                      <strong>{t(`categories.skinProfile.allergies.${c.allergy}`, c.allergy)}:</strong>{' '}
                      {c.matchedIngredients.join(', ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {cosmeticFlags.skinTypeWarnings.length > 0 ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-950 dark:text-amber-100">
                <p className="font-bold">
                  {t('categories.cosmeticFlags.skinTypeWarning')} (
                  {t(`categories.skinProfile.skinTypes.${profile.skinType || 'normal'}`)})
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {cosmeticFlags.skinTypeWarnings.map((w, i) => (
                    <li key={`${w.ingredient}-${i}`}>
                      <strong>{w.ingredient}:</strong> {w.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : cosmeticFlags.allergyConflicts.length === 0 ? (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {t('categories.cosmeticFlags.noPersonalConflicts')}
              </p>
            ) : null}

            <p className="rounded-xl border border-border bg-muted/45 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
              {t('categories.cosmeticFlags.disclaimer')}
            </p>
          </Card>
        )}

        {/* Supplements: Per-Serving Facts & Strict No-Medical/No-Dosage Disclaimer */}
        {supplementFacts && (
          <Card data-testid="supplement-facts-card" className="space-y-4 p-6">
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">
                {t('categories.supplementFacts.title', 'Per-Serving Supplement Facts')}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('categories.supplementFacts.subtitle')}
              </p>
            </div>

            <div className="rounded-2xl border border-sky-500/35 bg-sky-500/10 p-4 text-xs text-sky-950 dark:text-sky-100">
              <p className="font-bold">{t('categories.supplementFacts.disclaimerTitle')}</p>
              <p className="mt-1 leading-relaxed">{t('categories.supplementFacts.disclaimer')}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {[
                {
                  key: 'serving',
                  label: t('categories.supplementFacts.servingSize', 'Serving size'),
                  val: supplementFacts.servingSize || null,
                },
                {
                  key: 'caffeine',
                  label: t('categories.supplementFacts.caffeine', 'Caffeine'),
                  val:
                    typeof supplementFacts.caffeineMgPerServing === 'number'
                      ? `${supplementFacts.caffeineMgPerServing} mg`
                      : null,
                },
                {
                  key: 'addedSugar',
                  label: t('categories.supplementFacts.addedSugar', 'Added sugar'),
                  val:
                    typeof supplementFacts.addedSugarGPerServing === 'number'
                      ? `${supplementFacts.addedSugarGPerServing} g`
                      : null,
                },
                {
                  key: 'totalSugar',
                  label: t('categories.supplementFacts.totalSugar', 'Total sugar'),
                  val:
                    typeof supplementFacts.totalSugarGPerServing === 'number'
                      ? `${supplementFacts.totalSugarGPerServing} g`
                      : null,
                },
                {
                  key: 'protein',
                  label: t('categories.supplementFacts.protein', 'Protein'),
                  val:
                    typeof supplementFacts.proteinGPerServing === 'number'
                      ? `${supplementFacts.proteinGPerServing} g`
                      : null,
                },
                {
                  key: 'calories',
                  label: t('categories.supplementFacts.calories', 'Calories'),
                  val:
                    typeof supplementFacts.caloriesPerServing === 'number'
                      ? `${supplementFacts.caloriesPerServing} kcal`
                      : null,
                },
                {
                  key: 'sodium',
                  label: t('categories.supplementFacts.sodium', 'Sodium'),
                  val:
                    typeof supplementFacts.sodiumMgPerServing === 'number'
                      ? `${supplementFacts.sodiumMgPerServing} mg`
                      : null,
                },
              ].map((row) => (
                <div key={row.key} className="rounded-2xl border border-border bg-muted/40 p-3.5">
                  <p className="text-[11px] font-semibold text-muted-foreground">{row.label}</p>
                  <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums">
                    {row.val ?? (
                      <span className="font-sans text-xs font-medium italic text-muted-foreground">
                        {t('categories.notAvailableOnPack', 'Not available on the pack')}
                      </span>
                    )}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-border bg-muted/35 p-4 text-xs">
              <p className="font-bold text-foreground">
                {t('categories.supplementFacts.sweeteners', 'Sweeteners')}
              </p>
              {supplementFacts.sweetenersDetected.length === 0 ? (
                <p className="mt-1 text-muted-foreground">
                  {t('categories.supplementFacts.noneDetected', 'None detected')}
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {supplementFacts.artificialSweeteners.length > 0 && (
                    <p className="text-amber-800 dark:text-amber-300">
                      <span className="font-semibold">
                        {t('categories.supplementFacts.artificialSweeteners')}:{' '}
                      </span>
                      {supplementFacts.artificialSweeteners.join(', ')}
                    </p>
                  )}
                  {supplementFacts.naturalSweeteners.length > 0 && (
                    <p className="text-emerald-700 dark:text-emerald-300">
                      <span className="font-semibold">
                        {t('categories.supplementFacts.naturalSweeteners')}:{' '}
                      </span>
                      {supplementFacts.naturalSweeteners.join(', ')}
                    </p>
                  )}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Hidden Sugars & Misleading Claims Detectors (Food only) */}
        {activeCategory === 'food' && (
          <DetectorsPanel hiddenSugars={hiddenSugars} claimFlags={claimFlags} />
        )}

        {/* Dedicated Section: Uncertain Ingredients */}
        {unverifiedIngredients.length > 0 && (
          <Card
            data-testid="needs-checking-section"
            className="border-slate-300/90 bg-slate-50/75 p-6 dark:border-border dark:bg-slate-900/50"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('result.needsCheckingTitle', 'Ingredients that need further checking')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {t(
                    'categories.uncertainHint',
                    'Not matched in our database yet — marked uncertain, not dangerous.'
                  )}
                </p>
              </div>
              <span className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 tabular-nums dark:border-border dark:bg-secondary dark:text-slate-200">
                {unverifiedIngredients.length} {t('categories.uncertain', 'Uncertain')}
              </span>
            </div>

            <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {unverifiedIngredients.map((item) => (
                <li
                  key={`needs-check-${item.id}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 dark:border-border dark:bg-card"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-foreground">
                        {item.name}
                        {item.insNumber ? ` (${item.insNumber})` : ''}
                      </span>
                      <IngredientBadge level="unverified" />
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {t('result.reasonLabel', 'Reason')}:{' '}
                      </span>
                      {item.unverifiedReason ||
                        t(
                          'result.unverifiedDefaultReason',
                          'No confident match found in FSSAI database; inspect the physical pack.'
                        )}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] dark:border-border">
                    {typeof item.matchConfidence === 'number' && (
                      <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                        {t('result.matchConfidenceLabel', { pct: item.matchConfidence })}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedIngredient(item)}
                      className="inline-flex cursor-pointer items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('result.askAiBtn')}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {/* Ingredients List (Filter Chips + Expandable Cards + AI Explainer) & Nutrition Bars */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className={activeCategory === 'cosmetics' ? 'p-6 lg:col-span-12' : 'p-6 lg:col-span-7'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-lg font-bold text-foreground dark:text-slate-100">
                    {t('result.ingredientsTitle')}
                  </h2>
                  <span
                    data-testid="ingredients-completeness-counter"
                    className="rounded-md border border-safe/25 bg-safe-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-safe-foreground tabular-nums"
                  >
                    {t('smartScan.batchProgress', {
                      analyzed: product.ingredientStats?.analyzed ?? product.ingredients.length,
                      total: product.ingredientStats?.total ?? product.ingredients.length,
                    })}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('result.tapIngredientHint')}
                </p>
              </div>

              {/* Interactive Safety Filter Tabs */}
              <div
                role="tablist"
                aria-label="Filter ingredients by safety"
                className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900"
              >
                {(
                  [
                    { key: 'all', label: t('result.filterAllChip'), count: product.ingredients.length },
                    { key: 'safe', label: t('result.safetyCounts.safe'), count: breakdown.safe },
                    { key: 'caution', label: t('result.safetyCounts.caution'), count: breakdown.caution },
                    { key: 'harmful', label: t('result.safetyCounts.harmful'), count: breakdown.harmful },
                    ...(breakdown.unverified > 0
                      ? [
                          {
                            key: 'unverified' as const,
                            label: t('categories.uncertain', 'Uncertain'),
                            count: breakdown.unverified,
                          },
                        ]
                      : []),
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    role="tab"
                    aria-selected={safetyFilter === chip.key}
                    onClick={() => setSafetyFilter(chip.key)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                      safetyFilter === chip.key
                        ? 'bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {chip.label} ({chip.count})
                  </button>
                ))}
              </div>
            </div>

            {/* Color-Coded Ingredient Timeline (click segment to jump & expand) */}
            {product.ingredients.length > 0 && (
              <div className="mt-5 rounded-2xl border border-border bg-muted/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-foreground">
                    {t('elevation.timelineTitle', 'Ingredient order & safety timeline')}
                  </p>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    1st → {product.ingredients.length}th
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {t(
                    'elevation.timelineDesc',
                    'First listed ingredients make up the largest share of the pack. Tap any segment to jump to it.'
                  )}
                </p>
                <div
                  className="mt-3 flex h-5 w-full gap-1 overflow-hidden rounded-full bg-card p-1 ring-1 ring-border"
                  role="group"
                  aria-label={t('elevation.timelineTitle', 'Ingredient order & safety timeline')}
                >
                  {product.ingredients.map((ing, idx) => {
                    const segClass =
                      ing.safetyLevel === 'harmful'
                        ? 'bg-harmful hover:brightness-110'
                        : ing.safetyLevel === 'caution'
                          ? 'bg-caution hover:brightness-110'
                          : ing.safetyLevel === 'unverified'
                            ? 'bg-unverified hover:brightness-110'
                            : 'bg-safe hover:brightness-110';
                    const titleText = `${idx + 1}. ${ing.name} (${ing.safetyLevel})`;
                    return (
                      <button
                        key={`tl-${ing.id}`}
                        type="button"
                        title={titleText}
                        aria-label={t('elevation.timelineSegmentLabel', {
                          index: idx + 1,
                          name: ing.name,
                          level: ing.safetyLevel,
                        })}
                        onClick={() => {
                          setSafetyFilter('all');
                          setExpandedIngredients((prev) => ({ ...prev, [ing.id]: true }));
                          window.setTimeout(() => {
                            document
                              .getElementById(`ing-row-${ing.id}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }, 40);
                        }}
                        className={`h-full flex-1 cursor-pointer rounded-full transition-transform hover:scale-y-110 focus-visible:outline-2 focus-visible:outline-ring ${segClass}`}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            <ul className="mt-5 space-y-3">
              {visibleIngredients.map((ing) => {
                const isExpanded = Boolean(expandedIngredients[ing.id]);
                const { Icon: CatIcon, tint: catTint } = getIngredientCategoryIcon(ing);
                const sourceTags = ing.sourceTag
                  ? ing.sourceTag.split(/[·,/]+/).map((s) => s.trim()).filter(Boolean)
                  : getIngredientReferenceTags(ing);
                return (
                  <li
                    key={ing.id}
                    id={`ing-row-${ing.id}`}
                    className="overflow-hidden rounded-xl border border-slate-200/85 bg-muted/50 transition-colors dark:border-border dark:bg-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleExpand(ing.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                            isExpanded ? 'rotate-180 text-primary dark:text-emerald-400' : ''
                          }`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${catTint}`}
                          aria-hidden="true"
                        >
                          <CatIcon className="h-4 w-4" strokeWidth={1.9} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-foreground dark:text-slate-100">
                              {ing.originalName &&
                              ing.englishName &&
                              !ing.name.toLowerCase().includes(ing.englishName.toLowerCase())
                                ? `${ing.originalName} (${ing.englishName})`
                                : ing.name}
                            </h3>
                            {ing.insNumber && (
                              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                                ({ing.insNumber})
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {ing.role}
                            {ing.fssaiMatched ? ` · FSSAI Verified` : ''}
                            {typeof ing.matchConfidence === 'number'
                              ? ` · ${ing.matchConfidence}% match`
                              : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {sourceTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md border border-slate-200/90 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-border dark:bg-secondary dark:text-slate-300"
                          >
                            {tag}
                          </span>
                        ))}
                        <IngredientBadge level={ing.safetyLevel} />
                        <button
                          type="button"
                          onClick={() => setSelectedIngredient(ing)}
                          aria-label={`Explain ${ing.name}`}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-safe-soft hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>{t('result.askAiBtn')}</span>
                        </button>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18 }}
                          className="space-y-1.5 overflow-hidden border-t border-slate-200/65 bg-white/80 px-4 py-3 dark:border-border/80 dark:bg-secondary/60"
                        >
                          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {ing.explanation}
                          </p>
                          {ing.unverifiedReason && (
                            <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                              <span className="font-semibold">{t('result.reasonLabel', 'Reason')}: </span>
                              {ing.unverifiedReason}
                            </p>
                          )}
                          {ing.purpose && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {t('result.purposeLabel', 'Purpose')}:{' '}
                              </span>
                              {ing.purpose}
                            </p>
                          )}
                          {(ing.sourceReference || ing.lastReviewed) && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {t('result.sourceLabel', 'Source')}:{' '}
                              </span>
                              {ing.sourceReference || sourceTags.join(' · ')}
                              {ing.lastReviewed ? ` · Reviewed ${ing.lastReviewed}` : ''}
                            </p>
                          )}
                          {ing.whoShouldAvoid && ing.whoShouldAvoid.length > 0 && (
                            <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                              <span className="font-semibold">{t('smartScan.whoShouldAvoidLabel')} </span>
                              {ing.whoShouldAvoid.join(', ')}
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          </Card>

          {activeCategory !== 'cosmetics' && (
            <Card className="p-6 lg:col-span-5">
              <h2 className="font-display text-lg font-bold text-foreground dark:text-slate-100">
                {t('result.nutritionTitle')}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t('result.servingSize')}: {product.servingSize}
              </p>
              <div className="mt-5">
                <NutritionBars
                  metrics={product.nutrition}
                  servingSize={product.servingSize}
                  nutritionBasis={product.nutritionBasis}
                  analysisSource={product.analysisSource}
                />
              </div>
            </Card>
          )}
        </div>

        {/* Healthier Alternatives Carousel with Product Images */}
        {alternatives.length > 0 && (
          <Card className="p-6" data-testid="healthier-alternatives-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/12 text-primary">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-foreground">
                    {t('extras.alternativesTitle')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t('extras.alternativesDesc')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={t('elevation.carouselPrev', 'Previous alternatives')}
                  onClick={() => carouselRef.current?.scrollBy({ left: -290, behavior: 'smooth' })}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={t('elevation.carouselNext', 'Next alternatives')}
                  onClick={() => carouselRef.current?.scrollBy({ left: 290, behavior: 'smooth' })}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              ref={carouselRef}
              className="no-scrollbar mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
            >
              {alternatives.map((alt) => {
                const showImg = Boolean(alt.imageUrl) && !failedAltImgs[alt.id];
                return (
                  <div
                    key={alt.id}
                    className="flex w-[264px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[20px] border border-border bg-muted/35 transition-shadow hover:shadow-[var(--shadow-soft)] sm:w-[280px]"
                  >
                    <div>
                      <div className="relative h-36 w-full overflow-hidden bg-muted">
                        {showImg ? (
                          <img
                            src={alt.imageUrl}
                            alt={alt.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedAltImgs((prev) => ({ ...prev, [alt.id]: true }))
                            }
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#FCEEE3] to-[#F7D7C2]/70 text-primary dark:from-[#3A241C] dark:to-[#2B1D17]">
                            <Leaf className="h-8 w-8" strokeWidth={1.6} aria-hidden="true" />
                          </div>
                        )}
                        <div className="absolute right-2.5 top-2.5">
                          <Badge tone="safe" className="shadow-sm tabular-nums">
                            {alt.score}/100
                          </Badge>
                        </div>
                      </div>

                      <div className="p-4 pb-2">
                        <h3 className="font-display text-sm font-bold text-foreground">
                          {alt.name}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                          {alt.reason}
                        </p>
                      </div>
                    </div>

                    {alt.linkedProductId && (
                      <div className="flex items-center gap-2 px-4 pb-4 pt-2">
                        <Link
                          to={`/compare?a=${encodeURIComponent(product.id)}`}
                          className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-muted"
                        >
                          {t('extras.compareAlternativeBtn')}
                        </Link>
                        <Link
                          to={`/result/${encodeURIComponent(alt.linkedProductId)}`}
                          className="bg-gradient-brand inline-flex h-8 flex-1 items-center justify-center rounded-lg px-2.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-95"
                        >
                          {t('extras.viewAlternativeBtn')}
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* User Feedback Widget */}
        <Card className="p-6" data-testid="result-feedback-card">
          <form onSubmit={handleSaveFeedback} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-foreground dark:text-slate-100">
                {t('extras.feedbackTitle')}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={feedbackVote === 'up'}
                  onClick={() => {
                    setFeedbackVote('up');
                    setFeedbackSaved(false);
                  }}
                  data-testid="feedback-up-btn"
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    feedbackVote === 'up'
                      ? 'border-primary bg-safe-soft text-safe-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('extras.feedbackUp')}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={feedbackVote === 'down'}
                  onClick={() => {
                    setFeedbackVote('down');
                    setFeedbackSaved(false);
                  }}
                  data-testid="feedback-down-btn"
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    feedbackVote === 'down'
                      ? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-border bg-card text-slate-700 hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-300'
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('extras.feedbackDown')}</span>
                </button>
              </div>
            </div>

            {feedbackVote && (
              <div className="flex flex-wrap items-center gap-2.5">
                <Input
                  type="text"
                  value={feedbackComment}
                  onChange={(e) => {
                    setFeedbackComment(e.target.value);
                    setFeedbackSaved(false);
                  }}
                  placeholder={t('extras.feedbackCommentPlaceholder')}
                  aria-label={t('extras.feedbackCommentPlaceholder')}
                  className="h-9 flex-1 text-xs"
                />
                <Button type="submit" variant="primary" size="sm" data-testid="feedback-submit-btn">
                  {t('extras.feedbackSaveBtn')}
                </Button>
              </div>
            )}

            {feedbackSaved && (
              <p className="text-xs font-medium text-primary dark:text-emerald-400">
                {t('extras.feedbackSaved')}
              </p>
            )}
          </form>
        </Card>

        {/* Quiet Trust, Privacy & Disclaimer Strip */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-muted/35 px-5 py-3.5 text-center text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-primary" strokeWidth={2} aria-hidden="true" />
            <span>{t('elevation.trustPrivacyNote')}</span>
          </span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span>{t('elevation.trustDisclaimerShort')}</span>
        </div>

        {/* AI Ingredient Explainer & Chat Drawer */}
        <IngredientExplainerDrawer
          ingredient={selectedIngredient}
          productName={product.name}
          unverifiedIngredients={unverifiedIngredients.map((i) => ({
            name: i.name,
            reason: i.unverifiedReason,
          }))}
          onClose={() => setSelectedIngredient(null)}
        />

        {/* Camera Retake Modal */}
        <Modal
          open={cameraRetakeOpen}
          onClose={() => setCameraRetakeOpen(false)}
          title={t('result.replacePhotoBtn')}
          titleId="retake-photo-title"
          maxWidthClass="max-w-lg"
        >
          <CameraCapture
            onCapture={(dataUrl) => {
              void handleApplyReplacementPhoto(dataUrl);
            }}
          />
        </Modal>

        <Toast
          message={photoToast}
          tone="success"
          onDismiss={() => setPhotoToast(null)}
        />
      </div>

      {/* Bottom Action Bar (mobile only — desktop already shows top sticky pill) */}
      <div className="mt-6 px-1 sm:hidden">
        <div className="glass-pill-nav mx-auto flex max-w-[1200px] items-center justify-between gap-3 rounded-full px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Badge
              tone={
                (liveScoreResult ?? scoreResult).score >= 65
                  ? 'safe'
                  : (liveScoreResult ?? scoreResult).score >= 45
                    ? 'caution'
                    : 'harmful'
              }
              className="tabular-nums"
            >
              {(liveScoreResult ?? scoreResult).score}/100
            </Badge>
            <p className="truncate font-display text-xs font-bold text-foreground">
              {product.name}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={`/compare?a=${encodeURIComponent(product.id)}`}
              aria-label={t('result.compareBtn')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted"
            >
              <GitCompare className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
            </Link>
            <Link
              to="/scan"
              className="bg-gradient-brand inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white shadow-[0_6px_18px_-4px_rgba(217,101,72,0.45)] transition-all active:scale-[0.97]"
            >
              <Camera className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              <span>{t('nav.scan')}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
