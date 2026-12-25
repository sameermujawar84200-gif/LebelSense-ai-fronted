import {
  AlertTriangle,
  Barcode,
  Camera,
  Check,
  CheckCircle2,
  ClipboardEdit,
  ImageUp,
  Loader2,
  Play,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { CameraCapture } from '../components/CameraCapture';
import { CategoryBadge, CategoryTabs } from '../components/CategoryTabs';
import { ErrorBanner } from '../components/ErrorBanner';
import { ImageDropzone } from '../components/ImageDropzone';
import { ProductImage } from '../components/ProductImage';
import { ResultSkeleton } from '../components/Skeletons';
import { Badge, Button, Card, Input, Modal, Textarea } from '../components/ui';
import { VoiceMicButton, VoiceStatusBanner } from '../components/VoiceMicControl';
import { getDemoProductsByCategory } from '../data/categoryMockProducts';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { useVoiceInput } from '../hooks/useVoiceInput';
import {
  analyzeIngredients,
  detectCameraFrame,
  GeminiErrorCode,
  GeminiServiceError,
  lookupBarcode,
  resolveFrontOfPackProduct,
  searchProductsByName,
} from '../services/apiClient';
import {
  CaptureFrameItem,
  CosmeticAllergyKey,
  ExtractedLabelData,
  FrontResolveResult,
  HealthGoalMode,
  ImageSourceType,
  OffSearchCandidate,
  PackSide,
  ProductAnalysis,
  ProductCategory,
  SkinTypeKey,
  SupportedLanguage,
  VisionFrameDetection,
} from '../types/ingredient';
import {
  CompressedImageResult,
  compressImageToJpeg,
  getImageErrorTranslationKey,
  ImageUploadError,
} from '../utils/imageCompression';
import { preprocessLabelImage } from '../utils/imagePreprocessing';
import { mergeCapturedFrames } from '../utils/scanSession';
import { extractBarcodeDigits, filterScanQuickSearch } from '../utils/voiceLogic';

interface ScanPageProps {
  onScanComplete: (result: ProductAnalysis) => void;
  defaultHealthGoal: HealthGoalMode;
  skinType?: SkinTypeKey;
  cosmeticAllergies?: CosmeticAllergyKey[];
  onLoadDemoSuite?: () => void;
}

type ProcessingStep = 'detecting' | 'reading' | 'fssai' | 'scoring';

export function ScanPage({
  onScanComplete,
  defaultHealthGoal,
  skinType,
  cosmeticAllergies,
  onLoadDemoSuite,
}: ScanPageProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const lang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  const initialCategoryParam = searchParams.get('category');
  const [productCategory, setProductCategory] = useState<ProductCategory>(
    initialCategoryParam === 'cosmetics' || initialCategoryParam === 'supplements'
      ? initialCategoryParam
      : 'food'
  );
  const initialModeParam = searchParams.get('mode');
  const [mode, setMode] = useState<'upload' | 'camera' | 'barcode'>(
    initialModeParam === 'camera' || initialModeParam === 'barcode' ? initialModeParam : 'upload'
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewImageSource, setPreviewImageSource] = useState<ImageSourceType>('placeholder');
  const [fileName, setFileName] = useState<string | null>(null);
  const [compressedInfo, setCompressedInfo] = useState<string | null>(null);
  const [reviewCameraOpen, setReviewCameraOpen] = useState(false);
  const reviewFileRef = useRef<HTMLInputElement | null>(null);

  const [stage, setStage] = useState<'input' | 'extracting' | 'confirmFront' | 'review' | 'analyzing'>('input');
  const [processingStep, setProcessingStep] = useState<ProcessingStep>('detecting');
  const [batchProgress, setBatchProgress] = useState<{ analyzed: number; total: number } | null>(null);

  const [extracted, setExtracted] = useState<ExtractedLabelData | null>(null);
  const [claimsInput, setClaimsInput] = useState('');
  const [activeBarcode, setActiveBarcode] = useState<string | undefined>(undefined);
  const [activeFssaiLicense, setActiveFssaiLicense] = useState<string | undefined>(undefined);
  const [activeAnalysisSource, setActiveAnalysisSource] = useState<ProductAnalysis['analysisSource']>('gemini-ai');
  const [isEstimatedFromFront, setIsEstimatedFromFront] = useState(false);

  // Multi-capture session & front confirmation state
  const [capturedFrames, setCapturedFrames] = useState<CaptureFrameItem[]>([]);
  const [partialHint, setPartialHint] = useState<string | null>(null);
  const [frontResolution, setFrontResolution] = useState<FrontResolveResult | null>(null);
  const [capturedSides, setCapturedSides] = useState<PackSide[]>([]);
  const [grayscalePreprocess, setGrayscalePreprocess] = useState(false);
  const [ocrRetryUsed, setOcrRetryUsed] = useState(false);
  const [labelQualityIssue, setLabelQualityIssue] = useState<ProductAnalysis['labelQualityIssue']>('ok');

  // Barcode & name/manual fallbacks
  const [barcodeNotFound, setBarcodeNotFound] = useState<string | null>(null);
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);

  const [nameSearchQuery, setNameSearchQuery] = useState('');
  const [nameSearchResults, setNameSearchResults] = useState<OffSearchCandidate[]>([]);
  const [nameSearchEmpty, setNameSearchEmpty] = useState(false);
  const [isSearchingByName, setIsSearchingByName] = useState(false);
  const nameSearchInputRef = useRef<HTMLInputElement | null>(null);

  const [manualProductName, setManualProductName] = useState('');
  const [manualIngredientsText, setManualIngredientsText] = useState('');

  const [quickSearch, setQuickSearch] = useState('');
  const quickSearchRef = useRef<HTMLInputElement | null>(null);
  const quickSearchVoice = useVoiceInput({
    lang,
    onTranscriptChange: (spoken) => {
      setQuickSearch(spoken);
    },
    onFinalTranscript: (spoken) => {
      setQuickSearch(spoken);
    },
  });

  const categoryDemoProducts = useMemo(
    () => getDemoProductsByCategory(productCategory, MOCK_PRODUCTS),
    [productCategory]
  );

  const filteredDemoProducts = useMemo(
    () => filterScanQuickSearch(categoryDemoProducts, quickSearch),
    [categoryDemoProducts, quickSearch]
  );
  const quickSearchBarcodeDigits = useMemo(
    () => extractBarcodeDigits(quickSearch),
    [quickSearch]
  );

  const [errorState, setErrorState] = useState<{
    code?: GeminiErrorCode;
    message: string;
    retryAction?: () => void;
  } | null>(null);

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'camera' || paramMode === 'barcode' || paramMode === 'upload') {
      setMode(paramMode);
      setStage('input');
    }
  }, [searchParams]);

  const sideBadgeLabel = (side: PackSide) => {
    if (side === 'front') return t('smartScan.sideFront');
    if (side === 'back') return t('smartScan.sideBack');
    if (side === 'nutrition_table') return t('smartScan.sideNutrition');
    if (side === 'barcode_only') return t('smartScan.sideBarcode');
    return t('smartScan.sideUnclear');
  };

  const applyResolvedFront = (res: FrontResolveResult, fallbackPreview?: string | null) => {
    if (!res.extracted || res.resolvedBy === 'none') {
      setStage('input');
      setErrorState({
        code: 'PRODUCT_NOT_FOUND',
        message: t('qaErrors.frontNotRecognized'),
      });
      return;
    }

    setFrontResolution(res);
    setExtracted(res.extracted);
    setClaimsInput((res.extracted.claims || []).join(', '));
    setActiveBarcode(res.barcode);
    setActiveFssaiLicense(res.fssaiLicense);

    const bestImg = res.matchedImageUrl || fallbackPreview || null;
    setPreviewUrl(bestImg);
    setPreviewImageSource(
      res.matchedImageUrl ? res.imageSource || 'openfoodfacts' : fallbackPreview ? 'user-upload' : 'placeholder'
    );

    if (res.resolvedBy === 'barcode') {
      setActiveAnalysisSource('barcode-db');
      setIsEstimatedFromFront(false);
    } else if (res.resolvedBy === 'off-search') {
      setActiveAnalysisSource('off-search');
      setIsEstimatedFromFront(false);
    } else {
      setActiveAnalysisSource('gemini-estimate');
      setIsEstimatedFromFront(true);
    }
    setStage('confirmFront');
  };

  const detectWithOcrFallback = async (
    bundle: Awaited<ReturnType<typeof preprocessLabelImage>>
  ): Promise<{
    detection: VisionFrameDetection;
    chosenImage: CompressedImageResult;
    retriedWithOriginal: boolean;
  }> => {
    const needsRetry = (d: VisionFrameDetection): boolean => {
      if (d.qualityIssue === 'blurry' || d.qualityIssue === 'no_label' || d.side === 'unclear') {
        return true;
      }
      if (d.side === 'back' && d.ingredientsText.trim().length < 20) {
        return true;
      }
      if ((d.side === 'nutrition_table' || d.side === 'back') && d.confidence < 55) {
        return true;
      }
      return false;
    };

    try {
      const enhancedDet = await detectCameraFrame(
        bundle.enhanced.base64,
        bundle.enhanced.mimeType,
        'capture',
        productCategory
      );
      if (!needsRetry(enhancedDet)) {
        return {
          detection: enhancedDet,
          chosenImage: bundle.enhanced,
          retriedWithOriginal: false,
        };
      }

      // Retry OCR once using the unenhanced upright 1600px original
      try {
        const origDet = await detectCameraFrame(
          bundle.originalResized.base64,
          bundle.originalResized.mimeType,
          'capture',
          productCategory
        );
        const origBetter =
          origDet.ingredientsText.trim().length > enhancedDet.ingredientsText.trim().length ||
          (origDet.qualityIssue === 'ok' && enhancedDet.qualityIssue !== 'ok') ||
          origDet.confidence > enhancedDet.confidence;
        return {
          detection: origBetter ? origDet : enhancedDet,
          chosenImage: origBetter ? bundle.originalResized : bundle.enhanced,
          retriedWithOriginal: true,
        };
      } catch {
        return {
          detection: enhancedDet,
          chosenImage: bundle.enhanced,
          retriedWithOriginal: true,
        };
      }
    } catch (enhancedErr) {
      // Enhanced attempt errored (e.g., blurry/no text); retry with original 1600px image
      try {
        const origDet = await detectCameraFrame(
          bundle.originalResized.base64,
          bundle.originalResized.mimeType,
          'capture',
          productCategory
        );
        return {
          detection: origDet,
          chosenImage: bundle.originalResized,
          retriedWithOriginal: true,
        };
      } catch {
        throw enhancedErr;
      }
    }
  };

  const processCapturedImages = async (sources: string[]) => {
    if (sources.length === 0) return;
    setErrorState(null);
    setPartialHint(null);
    setOcrRetryUsed(false);
    setLabelQualityIssue('ok');
    setProcessingStep('detecting');
    setBatchProgress(null);
    setStage('extracting');

    try {
      const nextFrames: CaptureFrameItem[] = [];
      let anyRetried = false;
      let detectedQualityIssue: ProductAnalysis['labelQualityIssue'] = 'ok';

      for (const src of sources) {
        const bundle = await preprocessLabelImage(src, {
          grayscale: grayscalePreprocess,
          contrastStretch: true,
          sharpen: true,
          maxDimension: 1600,
          quality: 0.86,
        });
        const origKB = Math.max(1, Math.round(bundle.enhanced.originalBytes / 1024));
        const compKB = Math.max(1, Math.round(bundle.enhanced.compressedBytes / 1024));
        setCompressedInfo(`${origKB} KB → ${compKB} KB (${bundle.width}×${bundle.height}px)`);
        setPreviewUrl(bundle.enhanced.previewDataUrl);
        setPreviewImageSource('user-upload');

        setProcessingStep('reading');
        const { detection, chosenImage, retriedWithOriginal } = await detectWithOcrFallback(bundle);
        if (retriedWithOriginal) {
          anyRetried = true;
        }
        if (detection.qualityIssue !== 'ok') {
          detectedQualityIssue = detection.qualityIssue === 'no_label' ? 'no_text' : detection.qualityIssue;
        }

        if (detection.qualityIssue === 'blurry') {
          console.error('[LabelSense Scan] Frame rejected as blurry:', detection);
          throw new GeminiServiceError(
            'BLURRY_IMAGE',
            'Image too blurry to read ingredients or branding reliably.'
          );
        }
        const hasPrintedDate = Boolean(
          detection.mfgDate || detection.expiryDate || detection.bestBeforeText
        );
        if ((detection.qualityIssue === 'no_label' || detection.side === 'unclear') && !hasPrintedDate) {
          console.error('[LabelSense Scan] Frame rejected as unclear/no label:', detection);
          throw new GeminiServiceError(
            'NO_TEXT_FOUND',
            'No packaged food label or logo was clearly visible.'
          );
        }

        nextFrames.push({
          id: `frame-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          previewUrl: chosenImage.previewDataUrl,
          base64: chosenImage.base64,
          mimeType: chosenImage.mimeType,
          detection,
          capturedAt: new Date().toISOString(),
        });
      }

      setOcrRetryUsed(anyRetried);
      setLabelQualityIssue(detectedQualityIssue);

      const combinedFrames = [...capturedFrames, ...nextFrames];
      setCapturedFrames(combinedFrames);

      const merged = mergeCapturedFrames(combinedFrames);
      setCapturedSides(merged.capturedSides);

      if (merged.partialHints.length > 0) {
        setPartialHint(merged.partialHints[merged.partialHints.length - 1]);
        setLabelQualityIssue('partial');
      }

      // If back ingredients exist (back wins over estimates), take straight to review
      if (merged.hasBackIngredients && merged.extracted.ingredientsText.trim().length >= 3) {
        setExtracted({ ...merged.extracted, ocrRetryUsed: anyRetried });
        setClaimsInput(merged.extracted.claims.join(', '));
        setPreviewUrl(merged.preferredPreviewUrl || previewUrl);
        setPreviewImageSource('user-upload');
        setActiveBarcode(merged.bestBarcode);
        setActiveFssaiLicense(undefined);
        setActiveAnalysisSource('gemini-ai');
        setIsEstimatedFromFront(false);
        setStage('review');
        return;
      }

      // Front-of-pack or barcode-only flow
      const primaryDetection =
        merged.frontDetection || nextFrames[nextFrames.length - 1].detection;
      setProcessingStep('fssai');
      const resolved = await resolveFrontOfPackProduct({
        ...primaryDetection,
        mfgDate: primaryDetection.mfgDate || merged.extracted.mfgDate,
        expiryDate: primaryDetection.expiryDate || merged.extracted.expiryDate,
        bestBeforeText: primaryDetection.bestBeforeText || merged.extracted.bestBeforeText,
      });
      applyResolvedFront(resolved, merged.preferredPreviewUrl);
    } catch (err) {
      console.error('[LabelSense Scan] processCapturedImages error:', err);
      setStage('input');
      if (err instanceof GeminiServiceError) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryAction: () => void processCapturedImages(sources),
        });
      } else if (err instanceof ImageUploadError) {
        setErrorState({
          code: 'NO_TEXT_FOUND',
          message: t(getImageErrorTranslationKey(err.code)),
        });
      } else {
        setErrorState({
          code: 'API_ERROR',
          message: t('qaErrors.processFailed'),
          retryAction: () => void processCapturedImages(sources),
        });
      }
    }
  };

  const handleCameraFrameCaptured = async (dataUrl: string, cachedDetection?: VisionFrameDetection) => {
    setErrorState(null);
    setPartialHint(null);
    try {
      const bundle = await preprocessLabelImage(dataUrl, {
        grayscale: grayscalePreprocess,
        contrastStretch: true,
        sharpen: true,
        maxDimension: 1600,
        quality: 0.86,
      });
      const origKB = Math.max(1, Math.round(bundle.enhanced.originalBytes / 1024));
      const compKB = Math.max(1, Math.round(bundle.enhanced.compressedBytes / 1024));
      setCompressedInfo(`${origKB} KB → ${compKB} KB (${bundle.width}×${bundle.height}px)`);

      let detection: VisionFrameDetection;
      let chosenImage = bundle.enhanced;
      if (
        cachedDetection &&
        cachedDetection.confidence >= 85 &&
        cachedDetection.qualityIssue === 'ok' &&
        (cachedDetection.side === 'back' ? cachedDetection.ingredientsText.trim().length >= 20 : true)
      ) {
        detection = cachedDetection;
      } else {
        const res = await detectWithOcrFallback(bundle);
        detection = res.detection;
        chosenImage = res.chosenImage;
        if (res.retriedWithOriginal) setOcrRetryUsed(true);
      }

      if (detection.qualityIssue === 'blurry') {
        console.error('[LabelSense Camera] Captured frame blurry:', detection);
        setLabelQualityIssue('blurry');
        setErrorState({
          code: 'BLURRY_IMAGE',
          message: 'Captured frame is blurry.',
        });
        return;
      }

      const hasPrintedDate = Boolean(
        detection.mfgDate || detection.expiryDate || detection.bestBeforeText
      );
      if ((detection.qualityIssue === 'no_label' || detection.side === 'unclear') && !hasPrintedDate) {
        console.error('[LabelSense Camera] No label detected in frame:', detection);
        setErrorState({
          code: 'NO_TEXT_FOUND',
          message: 'No food label or brand logo found in frame.',
        });
        return;
      }

      if (detection.qualityIssue === 'partial' && detection.missingPartHint) {
        setPartialHint(detection.missingPartHint);
        setLabelQualityIssue('partial');
      }

      const item: CaptureFrameItem = {
        id: `cam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        previewUrl: chosenImage.previewDataUrl,
        base64: chosenImage.base64,
        mimeType: chosenImage.mimeType,
        detection,
        capturedAt: new Date().toISOString(),
      };

      setCapturedFrames((prev) => [...prev, item]);
      setPreviewUrl(chosenImage.previewDataUrl);
      setPreviewImageSource('user-upload');
    } catch (err) {
      console.error('[LabelSense Camera] Frame capture failed:', err);
      if (err instanceof GeminiServiceError) {
        setErrorState({ code: err.code, message: err.message });
      } else if (err instanceof ImageUploadError) {
        setErrorState({
          code: 'NO_TEXT_FOUND',
          message: t(getImageErrorTranslationKey(err.code)),
        });
      } else {
        setErrorState({
          code: 'API_ERROR',
          message: t('qaErrors.processFailed'),
        });
      }
    }
  };

  const handleDoneAnalyzeSession = async () => {
    if (capturedFrames.length === 0) return;
    setErrorState(null);
    const merged = mergeCapturedFrames(capturedFrames);
    setCapturedSides(merged.capturedSides);

    if (merged.hasBackIngredients && merged.extracted.ingredientsText.trim().length >= 3) {
      setExtracted(merged.extracted);
      setClaimsInput(merged.extracted.claims.join(', '));
      setPreviewUrl(merged.preferredPreviewUrl || null);
      setPreviewImageSource('user-upload');
      setActiveBarcode(merged.bestBarcode);
      setActiveFssaiLicense(undefined);
      setActiveAnalysisSource('gemini-ai');
      setIsEstimatedFromFront(false);
      setStage('review');
      return;
    }

    const frontTarget =
      merged.frontDetection || capturedFrames[capturedFrames.length - 1].detection;
    setProcessingStep('detecting');
    setStage('extracting');
    try {
      const resolved = await resolveFrontOfPackProduct({
        ...frontTarget,
        mfgDate: frontTarget.mfgDate || merged.extracted.mfgDate,
        expiryDate: frontTarget.expiryDate || merged.extracted.expiryDate,
        bestBeforeText: frontTarget.bestBeforeText || merged.extracted.bestBeforeText,
      });
      applyResolvedFront(resolved, merged.preferredPreviewUrl);
    } catch (err) {
      console.error('[LabelSense Session] Front resolution failed:', err);
      setStage('input');
      if (err instanceof GeminiServiceError) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryAction: () => void handleDoneAnalyzeSession(),
        });
      } else {
        setErrorState({
          code: 'PRODUCT_NOT_FOUND',
          message: t('qaErrors.frontNotRecognized'),
          retryAction: () => void handleDoneAnalyzeSession(),
        });
      }
    }
  };

  const handleBarcodeDetected = async (code: string) => {
    setErrorState(null);
    setBarcodeNotFound(null);
    setIsLookingUpBarcode(true);
    try {
      const res = await lookupBarcode(code);
      if (!res.found || !res.extracted) {
        setBarcodeNotFound(code);
        return;
      }
      setExtracted(res.extracted);
      setClaimsInput(res.extracted.claims.join(', '));
      setPreviewUrl(res.imageUrl || null);
      setPreviewImageSource(
        res.imageSource ||
          (res.imageUrl
            ? res.source === 'openfoodfacts'
              ? 'openfoodfacts'
              : 'demo'
            : 'placeholder')
      );
      setActiveBarcode(code);
      setActiveFssaiLicense(res.fssaiLicense);
      setActiveAnalysisSource('barcode-db');
      setIsEstimatedFromFront(false);
      setStage('review');
    } catch (err) {
      console.error('[LabelSense Barcode] Lookup failed:', err);
      if (err instanceof GeminiServiceError) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryAction: () => void handleBarcodeDetected(code),
        });
      } else {
        setErrorState({
          code: 'API_ERROR',
          message: t('qaErrors.barcodeLookupFailed'),
          retryAction: () => void handleBarcodeDetected(code),
        });
      }
    } finally {
      setIsLookingUpBarcode(false);
    }
  };

  const handleSearchByName = async (e: FormEvent) => {
    e.preventDefault();
    const q = nameSearchQuery.trim();
    if (!q) return;
    setErrorState(null);
    setNameSearchEmpty(false);
    setIsSearchingByName(true);
    try {
      const results = await searchProductsByName(q);
      setNameSearchResults(results);
      if (results.length === 0) {
        setNameSearchEmpty(true);
      }
    } catch (err) {
      console.error('[LabelSense Search] Name search failed:', err);
      if (err instanceof GeminiServiceError) {
        setErrorState({
          code: err.code,
          message: err.code === 'OFFLINE' ? t('qaErrors.searchOfflineFailed') : err.message,
        });
      } else {
        setErrorState({
          code: 'API_ERROR',
          message: t('qaErrors.searchFailed'),
        });
      }
    } finally {
      setIsSearchingByName(false);
    }
  };

  const handleSelectNameCandidate = (c: OffSearchCandidate) => {
    setFrontResolution({
      resolvedBy: 'off-search',
      confidenceLevel: 'Medium',
      matchedImageUrl: c.imageUrl,
      imageSource: c.imageUrl ? 'openfoodfacts' : 'placeholder',
      barcode: c.barcode,
      extracted: {
        productName: c.productName,
        brand: c.brand,
        category: c.category,
        servingSize: c.servingSize,
        quantity: c.quantity,
        claims: c.claims,
        ingredientsText: c.ingredientsText,
        nutrition: c.nutrition,
        qualityIssue: 'ok',
      },
    });
    setExtracted({
      productName: c.productName,
      brand: c.brand,
      category: c.category,
      servingSize: c.servingSize,
      quantity: c.quantity,
      claims: c.claims,
      ingredientsText: c.ingredientsText,
      nutrition: c.nutrition,
      qualityIssue: 'ok',
    });
    setClaimsInput(c.claims.join(', '));
    setPreviewUrl(c.imageUrl || null);
    setPreviewImageSource(c.imageUrl ? 'openfoodfacts' : 'placeholder');
    setActiveBarcode(c.barcode);
    setActiveAnalysisSource('off-search');
    setIsEstimatedFromFront(false);
    setStage('confirmFront');
  };

  const handleManualEntrySubmit = (e: FormEvent) => {
    e.preventDefault();
    const ing = manualIngredientsText.trim();
    if (!ing) return;
    setErrorState(null);
    const manualExtracted: ExtractedLabelData = {
      productName:
        manualProductName.trim() ||
        (productCategory === 'cosmetics'
          ? 'Manual Cosmetic Product'
          : productCategory === 'supplements'
            ? 'Manual Supplement Product'
            : 'Manual Food Product'),
      brand: 'Custom Entry',
      category:
        productCategory === 'cosmetics'
          ? 'Skincare & Personal Care'
          : productCategory === 'supplements'
            ? 'Dietary Supplement'
            : 'Packaged Food',
      productCategory,
      servingSize: productCategory === 'supplements' ? '1 serving' : '100 g',
      claims: [],
      ingredientsText: ing,
      qualityIssue: 'ok',
      nutrition: {
        energyKcal: 0,
        proteinG: 0,
        carbsG: 0,
        sugarG: 0,
        fatG: 0,
        saturatedFatG: 0,
        fiberG: 0,
        sodiumMg: 0,
      },
    };
    setExtracted(manualExtracted);
    setClaimsInput('');
    setPreviewUrl(null);
    setPreviewImageSource('placeholder');
    setActiveBarcode(undefined);
    setActiveFssaiLicense(undefined);
    setActiveAnalysisSource('gemini-ai');
    setIsEstimatedFromFront(false);
    setStage('review');
  };

  const handleReplaceReviewPhoto = async (source: File | string) => {
    try {
      const compressed = await compressImageToJpeg(source, 640, 0.8);
      setPreviewUrl(compressed.previewDataUrl);
      setPreviewImageSource('user-upload');
      setErrorState(null);
      setReviewCameraOpen(false);
    } catch (err) {
      setReviewCameraOpen(false);
      setErrorState({
        code: 'NO_TEXT_FOUND',
        message:
          err instanceof ImageUploadError
            ? t(getImageErrorTranslationKey(err.code))
            : t('qaErrors.replacePhotoFailed'),
      });
    }
  };

  const handleReviewFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleReplaceReviewPhoto(file);
    }
    e.target.value = '';
  };

  const handleRunAnalysis = async (overrideData?: ExtractedLabelData) => {
    const target = overrideData || extracted;
    if (!target) return;
    setErrorState(null);
    setProcessingStep('fssai');
    setBatchProgress(null);
    setStage('analyzing');

    const claims = claimsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const result = await analyzeIngredients({
        productName: target.productName,
        brand: target.brand,
        variant: target.variant,
        category: target.category,
        productCategory: target.productCategory ?? productCategory,
        servingSize: target.servingSize,
        quantity: target.quantity,
        claims,
        ingredientsText: target.ingredientsText,
        nutrition: target.nutrition,
        language: lang,
        healthGoal: defaultHealthGoal,
        skinType,
        cosmeticAllergies,
        supplementCaffeineMg: target.supplementCaffeineMg,
        supplementAddedSugarG: target.supplementAddedSugarG,
        previewImageUrl: previewUrl ?? undefined,
        imageSource: previewImageSource,
        barcode: activeBarcode,
        fssaiLicense: activeFssaiLicense,
        analysisSource: activeAnalysisSource,
        isEstimatedFromFront,
        capturedSides: capturedSides.length > 0 ? capturedSides : undefined,
        mfgDate: target.mfgDate,
        expiryDate: target.expiryDate,
        bestBeforeText: target.bestBeforeText,
        labelQualityIssue: labelQualityIssue || (target.qualityIssue === 'no_text' ? 'no_text' : target.qualityIssue),
        ocrRetryUsed: ocrRetryUsed || target.ocrRetryUsed,
        isIndianProduct: target.isIndianProduct,
        countriesTags: target.countriesTags,
        offIngredientsText: target.offIngredientsText,
        preprocessingApplied:
          mode === 'upload' || mode === 'camera'
            ? {
                grayscale: grayscalePreprocess,
                contrastStretch: true,
                sharpen: true,
                maxDimension: 1600,
                retriedWithOriginal: ocrRetryUsed,
              }
            : undefined,
        onProgress: (info) => {
          setProcessingStep(info.step);
          setBatchProgress({ analyzed: info.analyzed, total: info.total });
        },
      });
      onScanComplete(result);
      navigate(`/result/${result.id}`, { state: { result } });
    } catch (err) {
      console.error('[LabelSense Scan] handleRunAnalysis failed:', err);
      setStage('review');
      if (err instanceof GeminiServiceError) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryAction: () => void handleRunAnalysis(target),
        });
      } else {
        setErrorState({
          code: 'API_ERROR',
          message: t('qaErrors.analyzeFailed'),
          retryAction: () => void handleRunAnalysis(target),
        });
      }
    }
  };

  const handleLoadSampleForEdit = (product: ProductAnalysis) => {
    setErrorState(null);
    setPreviewUrl(product.imageUrl);
    setPreviewImageSource(product.imageSource || 'demo');
    setFileName(`${product.id}.jpg`);
    setActiveBarcode(product.barcode);
    setActiveFssaiLicense(product.fssaiLicense);
    setActiveAnalysisSource('sample-demo');
    setIsEstimatedFromFront(false);
    const nextCategory = product.productCategory ?? productCategory;
    setProductCategory(nextCategory);
    setExtracted({
      productName: product.name,
      brand: product.brand,
      category: product.category,
      productCategory: nextCategory,
      servingSize: product.servingSize,
      quantity: product.quantity,
      claims: product.claims || [],
      ingredientsText:
        product.rawIngredientsText ||
        product.ingredients
          .map((i) => (i.insNumber ? `${i.name} (${i.insNumber})` : i.name))
          .join(', '),
      qualityIssue: 'ok',
      mfgDate: product.mfgDate,
      expiryDate: product.expiryDate,
      bestBeforeText: product.bestBeforeText,
      supplementCaffeineMg: product.supplementFacts?.caffeineMgPerServing ?? null,
      supplementAddedSugarG: product.supplementFacts?.addedSugarGPerServing ?? null,
      nutrition: {
        energyKcal: product.nutrition.find((n) => n.key === 'energy')?.value ?? 0,
        proteinG: product.nutrition.find((n) => n.key === 'protein')?.value ?? 0,
        carbsG: product.nutrition.find((n) => n.key === 'carbs')?.value ?? 0,
        sugarG: product.nutrition.find((n) => n.key === 'sugar')?.value ?? 0,
        fatG: product.nutrition.find((n) => n.key === 'fat')?.value ?? 0,
        saturatedFatG: product.nutrition.find((n) => n.key === 'saturatedFat')?.value ?? 0,
        fiberG: product.nutrition.find((n) => n.key === 'fiber')?.value ?? 0,
        sodiumMg: product.nutrition.find((n) => n.key === 'sodium')?.value ?? 0,
      },
    });
    setClaimsInput((product.claims || []).join(', '));
    setStage('review');
  };

  const handleOpenSampleResultDirect = (product: ProductAnalysis) => {
    onScanComplete(product);
    navigate(`/result/${product.id}`, { state: { result: product } });
  };

  const stepOrder: ProcessingStep[] = ['detecting', 'reading', 'fssai', 'scoring'];
  const currentStepIdx = stepOrder.indexOf(processingStep);

  if (stage === 'extracting' || stage === 'analyzing') {
    return (
      <div className="pb-12">
        <div className="mx-auto max-w-[1080px] px-4 pt-10 sm:px-6">
          <Card tone="emerald" className="overflow-hidden p-6 sm:p-8">
            <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
              <div className="relative h-36 w-full shrink-0 overflow-hidden rounded-[18px] border border-primary/30 bg-slate-950 sm:w-56">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Scanning label preview"
                    className="h-full w-full object-cover opacity-80"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-emerald-400">
                    <ScanLine className="h-10 w-10" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div className="animate-laser-sweep h-1 w-full bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_16px_2px_hsl(160_84%_39%/0.9)]" />
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <CategoryBadge category={productCategory} />
                  </div>
                  <p className="font-display text-lg font-bold text-foreground">
                    {stage === 'extracting' ? t('scan.extractingTitle') : t('scan.analyzingTitle')}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {stage === 'extracting' ? t('scan.extractingDesc') : t('scan.analyzingDesc')}
                  </p>
                </div>

                {/* 4-Step Real-Time Scanning Progress */}
                <ol
                  aria-live="polite"
                  data-testid="scan-progress-steps"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {(
                    [
                      { key: 'detecting', label: t('smartScan.stepDetecting') },
                      { key: 'reading', label: t('smartScan.stepReading') },
                      {
                        key: 'fssai',
                        label: t(
                          `categories.scoringRules.${productCategory}.stepDb`,
                          t('smartScan.stepFssai')
                        ),
                      },
                      { key: 'scoring', label: t('smartScan.stepScoring') },
                    ] as const
                  ).map((step, idx) => {
                    const isDone = idx < currentStepIdx;
                    const isActive = idx === currentStepIdx;
                    return (
                      <li
                        key={step.key}
                        className={`flex items-center gap-2 rounded-[12px] border px-3 py-2 text-xs font-semibold transition-colors ${
                          isDone
                            ? 'border-primary/30 bg-card text-primary'
                            : isActive
                              ? 'border-primary bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                              : 'border-border bg-muted/60 text-muted-foreground'
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        ) : isActive ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
                        ) : (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
                        )}
                        <span className="truncate">{step.label}</span>
                      </li>
                    );
                  })}
                </ol>

                {batchProgress && batchProgress.total > 0 && (
                  <div className="space-y-1.5" data-testid="batch-progress-counter">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>
                        {t('smartScan.batchProgress', {
                          analyzed: batchProgress.analyzed,
                          total: batchProgress.total,
                        })}
                      </span>
                      <span className="font-mono tabular-nums">
                        {Math.min(100, Math.round((batchProgress.analyzed / batchProgress.total) * 100))}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="bg-gradient-brand h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((batchProgress.analyzed / batchProgress.total) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
        <ResultSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1080px] space-y-8 px-4 py-10 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[42px]">
          {t('scan.title')}
        </h1>
        <p className="mt-2.5 text-base leading-relaxed text-muted-foreground">
          {t('scan.subtitle')}
        </p>
        <div className="mt-5 flex justify-center">
          <CategoryTabs
            value={productCategory}
            onChange={(val) => {
              if (val === 'all') return;
              setProductCategory(val);
              setQuickSearch('');
            }}
          />
        </div>
        <div
          data-testid="scan-scoring-rules-preview"
          className="mt-4 rounded-2xl border border-border bg-card/75 px-4 py-3 text-left"
        >
          <p className="text-[11px] font-semibold text-foreground">
            {t(`categories.scoringRules.${productCategory}.formula`)}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(
              (t(`categories.scoringRules.${productCategory}.rules`, {
                returnObjects: true,
                defaultValue: [],
              }) as string[]) || []
            ).map((rule) => (
              <span
                key={rule}
                className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
              >
                {rule}
              </span>
            ))}
          </div>
        </div>
      </div>

      {errorState && (
        <ErrorBanner
          code={errorState.code}
          message={errorState.message}
          onRetry={errorState.retryAction}
        />
      )}

      {partialHint && (
        <div
          role="status"
          data-testid="partial-label-hint"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>{partialHint}</span>
          </div>
          {stage !== 'input' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setMode('camera');
                setStage('input');
              }}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('smartScan.addAnotherPhotoBtn')}</span>
            </Button>
          )}
        </div>
      )}

      {/* Front-of-Pack Product Confirmation Card */}
      {stage === 'confirmFront' && extracted && frontResolution && (
        <Card
          data-testid="front-confirm-card"
          className="space-y-5 border-[#F2DFCE] p-6 dark:border-border"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-border">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground dark:text-slate-100">
                {t('smartScan.confirmTitle')}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {frontResolution.resolvedBy === 'barcode'
                  ? t('smartScan.confirmSourceBarcode')
                  : frontResolution.resolvedBy === 'off-search'
                    ? t('smartScan.confirmSourceOff')
                    : t('smartScan.confirmSourceEstimate')}
              </p>
            </div>
            <Badge
              tone={
                frontResolution.confidenceLevel === 'High'
                  ? 'safe'
                  : frontResolution.confidenceLevel === 'Medium'
                    ? 'caution'
                    : 'neutral'
              }
            >
              {t('extras.confidenceLabel')}: {t(`extras.confidence${frontResolution.confidenceLevel}`)}
            </Badge>
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <ProductImage
              src={previewUrl || ''}
              alt={extracted.productName}
              category={extracted.category}
              brand={extracted.brand}
              quantity={extracted.quantity || extracted.servingSize}
              imageSource={previewImageSource}
              loading="eager"
              zoomable
              className="h-28 w-28 shrink-0 rounded-2xl border border-slate-200 dark:border-border sm:h-32 sm:w-32"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {extracted.brand}
                {extracted.quantity ? ` · ${extracted.quantity}` : ''}
                {activeBarcode ? ` · ${activeBarcode}` : ''}
              </p>
              <h3 className="font-display text-lg font-bold text-foreground dark:text-slate-100">
                {extracted.productName}
                {extracted.variant ? ` — ${extracted.variant}` : ''}
              </h3>
              <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {extracted.ingredientsText}
              </p>
            </div>
          </div>

          {frontResolution.resolvedBy === 'gemini-estimate' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900/60 dark:bg-amber-950/35">
              <div className="flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{t('smartScan.scanBackPromptTitle')}</p>
                  <p className="mt-0.5 opacity-90">{t('smartScan.scanBackPromptDesc')}</p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMode('camera');
                  setStage('input');
                }}
                data-testid="confirm-scan-back-btn"
              >
                <Camera className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{t('smartScan.scanBackCtaBtn')}</span>
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setNameSearchQuery(`${extracted.brand} ${extracted.productName}`.trim());
                setStage('input');
                setTimeout(() => nameSearchInputRef.current?.focus(), 60);
              }}
              data-testid="front-confirm-no-btn"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{t('smartScan.confirmNoSearchBtn')}</span>
            </Button>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setStage('review')}
              >
                {t('scan.editAndAnalyzeBtn')}
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => void handleRunAnalysis(extracted)}
                data-testid="front-confirm-yes-btn"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{t('smartScan.confirmYesBtn')}</span>
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Review & Edit Extracted Text Before Analysis */}
      {stage === 'review' && extracted && (
        <Card className="space-y-5 border-[#F2DFCE] p-6 dark:border-border">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-border">
            <div>
              <h2 className="font-display text-xl font-bold text-foreground dark:text-slate-100">
                {t('scan.reviewTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t('scan.reviewDesc')}
                {compressedInfo ? ` · Compressed ${compressedInfo}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMode('camera');
                  setStage('input');
                }}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('smartScan.addAnotherPhotoBtn')}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setStage('input');
                  setExtracted(null);
                  setCapturedFrames([]);
                  setPartialHint(null);
                }}
              >
                {t('scan.startOverBtn')}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200/80 bg-muted/50 p-3.5 dark:border-border dark:bg-card">
            <ProductImage
              src={previewUrl || ''}
              alt={extracted.productName}
              category={extracted.category}
              brand={extracted.brand}
              quantity={extracted.quantity || extracted.servingSize}
              imageSource={previewImageSource}
              loading="eager"
              zoomable
              className="h-20 w-20 shrink-0 rounded-xl border border-slate-200/80 dark:border-border"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-bold text-foreground dark:text-slate-100">
                {extracted.productName}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {extracted.brand}
                {extracted.quantity ? ` · ${extracted.quantity}` : ''}
                {activeBarcode ? ` · ${activeBarcode}` : ''}
              </p>
              {previewImageSource === 'openfoodfacts' && (
                <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t('result.imageSourceOff')}
                </p>
              )}
            </div>
            <input
              ref={reviewFileRef}
              type="file"
              accept="image/*"
              onChange={handleReviewFileSelected}
              className="sr-only"
              aria-label={t('scan.replacePhotoBtn')}
            />
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => reviewFileRef.current?.click()}
              >
                <ImageUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t('scan.replacePhotoBtn')}</span>
              </Button>
              <button
                type="button"
                aria-label="Retake product photo with camera"
                onClick={() => setReviewCameraOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-ring dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Camera className="h-4 w-4 text-primary dark:text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="review-product-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('scan.productNameLabel')}
              </label>
              <Input
                id="review-product-name"
                type="text"
                value={extracted.productName}
                onChange={(e) => setExtracted({ ...extracted, productName: e.target.value })}
                className="mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="review-claims"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('scan.claimsLabel')}
              </label>
              <Input
                id="review-claims"
                type="text"
                value={claimsInput}
                onChange={(e) => setClaimsInput(e.target.value)}
                placeholder="No Added Sugar, Natural, High Fibre"
                className="mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="review-mfg-date"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('packDates.manufacturedOn')}
              </label>
              <Input
                id="review-mfg-date"
                type="text"
                value={extracted.mfgDate || ''}
                onChange={(e) => setExtracted({ ...extracted, mfgDate: e.target.value })}
                placeholder={t('packDates.mfgPlaceholder')}
                className="mt-1.5 font-mono text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="review-expiry-date"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('packDates.expiryDate')}
              </label>
              <Input
                id="review-expiry-date"
                type="text"
                value={extracted.expiryDate || ''}
                onChange={(e) => setExtracted({ ...extracted, expiryDate: e.target.value })}
                placeholder={t('packDates.expiryPlaceholder')}
                className="mt-1.5 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="review-ingredients-text"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('scan.extractedIngredientsLabel')}
            </label>
            <Textarea
              id="review-ingredients-text"
              rows={4}
              value={extracted.ingredientsText}
              onChange={(e) => setExtracted({ ...extracted, ingredientsText: e.target.value })}
              className="mt-1.5 font-mono text-xs leading-relaxed"
            />
          </div>

          <div className="space-y-2 rounded-2xl border border-border bg-muted/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {t('categories.review.categoryLabel', 'Product category')}
              </span>
              <CategoryTabs
                size="sm"
                value={extracted.productCategory ?? productCategory}
                onChange={(val) => {
                  if (val === 'all') return;
                  setProductCategory(val);
                  setExtracted({ ...extracted, productCategory: val });
                }}
              />
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {t(`categories.scoringRules.${extracted.productCategory ?? productCategory}.formula`)}
            </p>
          </div>

          {(extracted.productCategory ?? productCategory) === 'cosmetics' ? (
            <div
              data-testid="review-cosmetic-hint"
              className="rounded-2xl border border-fuchsia-500/25 bg-fuchsia-500/8 px-4 py-3 text-xs leading-relaxed text-foreground/85"
            >
              {t('categories.review.cosmeticHint')}
            </div>
          ) : (extracted.productCategory ?? productCategory) === 'supplements' ? (
            <div className="space-y-3" data-testid="review-supplement-fields">
              <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs leading-relaxed text-sky-950 dark:text-sky-100">
                {t('categories.review.supplementHint')}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="sup-serving-size"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    {t('categories.review.servingSizeLabel', 'Serving size')}
                  </label>
                  <Input
                    id="sup-serving-size"
                    type="text"
                    value={extracted.servingSize || ''}
                    onChange={(e) => setExtracted({ ...extracted, servingSize: e.target.value })}
                    placeholder="e.g. 1 scoop (10 g)"
                    className="mt-1 h-9 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sup-caffeine-mg"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    {t('categories.review.caffeineLabel', 'Caffeine (mg / serving)')}
                  </label>
                  <Input
                    id="sup-caffeine-mg"
                    type="number"
                    step="1"
                    min="0"
                    value={extracted.supplementCaffeineMg ?? ''}
                    placeholder={t('categories.review.optionalPlaceholder', 'Leave blank if not on pack')}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        supplementCaffeineMg:
                          e.target.value.trim() === '' ? null : Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 h-9 px-2.5 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sup-added-sugar-g"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    {t('categories.review.addedSugarLabel', 'Added sugar (g / serving)')}
                  </label>
                  <Input
                    id="sup-added-sugar-g"
                    type="number"
                    step="0.1"
                    min="0"
                    value={extracted.supplementAddedSugarG ?? ''}
                    placeholder={t('categories.review.optionalPlaceholder', 'Leave blank if not on pack')}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        supplementAddedSugarG:
                          e.target.value.trim() === '' ? null : Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 h-9 px-2.5 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    { key: 'energyKcal', label: 'Calories (kcal)' },
                    { key: 'sugarG', label: 'Total Sugar (g)' },
                    { key: 'proteinG', label: 'Protein (g)' },
                    { key: 'sodiumMg', label: 'Sodium (mg)' },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`nut-${field.key}`}
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                    >
                      {field.label}
                    </label>
                    <Input
                      id={`nut-${field.key}`}
                      type="number"
                      step="0.1"
                      min="0"
                      value={extracted.nutrition[field.key]}
                      onChange={(e) =>
                        setExtracted({
                          ...extracted,
                          nutrition: {
                            ...extracted.nutrition,
                            [field.key]: Math.max(0, Number(e.target.value) || 0),
                          },
                        })
                      }
                      className="mt-1 h-9 px-2.5 font-mono text-xs tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  { key: 'energyKcal', label: 'Calories (kcal)' },
                  { key: 'sugarG', label: 'Sugar (g)' },
                  { key: 'sodiumMg', label: 'Sodium (mg)' },
                  { key: 'fatG', label: 'Total Fat (g)' },
                  { key: 'saturatedFatG', label: 'Sat. Fat (g)' },
                  { key: 'proteinG', label: 'Protein (g)' },
                  { key: 'fiberG', label: 'Fibre (g)' },
                  { key: 'carbsG', label: 'Carbs (g)' },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`nut-${field.key}`}
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                  >
                    {field.label}
                  </label>
                  <Input
                    id={`nut-${field.key}`}
                    type="number"
                    step="0.1"
                    min="0"
                    value={extracted.nutrition[field.key]}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        nutrition: {
                          ...extracted.nutrition,
                          [field.key]: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="mt-1 h-9 px-2.5 font-mono text-xs tabular-nums"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <Button variant="primary" size="md" onClick={() => void handleRunAnalysis()}>
              <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('scan.runAiAnalysisBtn')}</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Input Capture Workspace */}
      {stage === 'input' && (
        <div className="space-y-6">
          <Card className="space-y-6 p-5 sm:p-8">
            <div className="flex justify-center">
              <div
                role="tablist"
                aria-label="Scan input method"
                className="grid w-full max-w-md grid-cols-3 gap-1 rounded-[16px] border border-border bg-muted/75 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'upload'}
                  onClick={() => setMode('upload')}
                  className={`inline-flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[12px] px-1.5 py-2 text-[11px] font-semibold leading-tight transition-all sm:min-h-[40px] sm:flex-row sm:gap-2 sm:px-4 sm:text-xs ${
                    mode === 'upload'
                      ? 'bg-card text-foreground shadow-[var(--shadow-soft)]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ImageUp className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="text-center">{t('scan.tabUpload')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'camera'}
                  onClick={() => setMode('camera')}
                  className={`inline-flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[12px] px-1.5 py-2 text-[11px] font-semibold leading-tight transition-all sm:min-h-[40px] sm:flex-row sm:gap-2 sm:px-4 sm:text-xs ${
                    mode === 'camera'
                      ? 'bg-card text-foreground shadow-[var(--shadow-soft)]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Camera className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="text-center">{t('scan.tabCamera')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'barcode'}
                  onClick={() => setMode('barcode')}
                  className={`inline-flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[12px] px-1.5 py-2 text-[11px] font-semibold leading-tight transition-all sm:min-h-[40px] sm:flex-row sm:gap-2 sm:px-4 sm:text-xs ${
                    mode === 'barcode'
                      ? 'bg-card text-foreground shadow-[var(--shadow-soft)]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Barcode className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="text-center">{t('scan.tabBarcode')}</span>
                </button>
              </div>
            </div>

            {(mode === 'upload' || mode === 'camera') && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-muted/50 px-3.5 py-2.5 text-xs dark:border-border dark:bg-card">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={grayscalePreprocess}
                    onChange={(e) => setGrayscalePreprocess(e.target.checked)}
                    data-testid="grayscale-preprocess-toggle"
                    className="h-4 w-4 rounded border-border text-primary accent-primary focus:ring-ring"
                  />
                  <span>{t('smartScan.grayscalePreprocessLabel', 'Grayscale boost for glossy or tiny print')}</span>
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('smartScan.preprocessSpecHint', 'Auto-rotates EXIF, sharpens, stretches contrast & resizes (1600px) with original fallback')}
                </span>
              </div>
            )}

            <div>
              {mode === 'upload' && (
                <ImageDropzone
                  previewUrl={previewUrl}
                  fileName={fileName}
                  onFileSelected={(url, name) => {
                    setPreviewUrl(url);
                    setPreviewImageSource('user-upload');
                    setFileName(name);
                    setErrorState(null);
                  }}
                  onFilesSelected={(files) => {
                    if (files.length === 1) {
                      setPreviewUrl(files[0].dataUrl);
                      setPreviewImageSource('user-upload');
                      setFileName(files[0].fileName);
                      setErrorState(null);
                    } else if (files.length > 1) {
                      void processCapturedImages(files.map((f) => f.dataUrl));
                    }
                  }}
                  onClear={() => {
                    setPreviewUrl(null);
                    setPreviewImageSource('placeholder');
                    setFileName(null);
                    setErrorState(null);
                  }}
                  onAnalyze={() => {
                    if (previewUrl) void processCapturedImages([previewUrl]);
                  }}
                />
              )}

              {mode === 'camera' && (
                <CameraCapture
                  enableSmartScan
                  keepStreamOnCapture
                  autoStart={initialModeParam === 'camera'}
                  onCapture={(dataUrl, detection) => {
                    void handleCameraFrameCaptured(dataUrl, detection);
                  }}
                />
              )}

              {mode === 'barcode' && (
                <BarcodeScanner
                  onBarcodeDetected={handleBarcodeDetected}
                  onFallbackToImage={() => {
                    setBarcodeNotFound(null);
                    setMode('upload');
                  }}
                  notFoundCode={barcodeNotFound}
                  isLookingUp={isLookingUpBarcode}
                />
              )}
            </div>

            {/* Multi-Capture Session Strip */}
            {capturedFrames.length > 0 && (
              <div
                data-testid="multi-capture-strip"
                className="space-y-3 rounded-2xl border border-[#F2DFCE] bg-[#FCEEE3]/70 p-4 dark:border-border dark:bg-secondary/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-safe-foreground">
                      {t('smartScan.multiCaptureTitle', { count: capturedFrames.length })}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {t('smartScan.multiCaptureDesc')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setCapturedFrames([]);
                        setPartialHint(null);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('smartScan.clearSessionBtn')}</span>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleDoneAnalyzeSession()}
                      data-testid="done-analyze-btn"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('smartScan.doneAnalyzeBtn', { count: capturedFrames.length })}</span>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                  {capturedFrames.map((frame) => (
                    <div
                      key={frame.id}
                      className="group relative overflow-hidden rounded-xl border border-border bg-card dark:border-border dark:bg-card"
                    >
                      <img
                        src={frame.previewUrl}
                        alt={frame.detection.productName}
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCapturedFrames((prev) => prev.filter((f) => f.id !== frame.id))
                        }
                        aria-label={t('smartScan.removeFrameLabel')}
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg bg-slate-950/75 text-white hover:bg-red-600"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
                        <span className="font-semibold text-safe-foreground">
                          {sideBadgeLabel(frame.detection.side)}
                        </span>
                        <span className="truncate font-mono text-slate-500 dark:text-slate-400">
                          {frame.detection.confidence}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Search Product by Name + Manual Ingredient Entry Fallbacks on Same Screen */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="space-y-4 p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-safe-soft text-primary">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="font-display text-base font-bold text-foreground dark:text-slate-100">
                  {t('smartScan.searchProductTitle')}
                </h2>
              </div>

              <form onSubmit={handleSearchByName} className="flex gap-2">
                <Input
                  ref={nameSearchInputRef}
                  type="text"
                  value={nameSearchQuery}
                  onChange={(e) => setNameSearchQuery(e.target.value)}
                  placeholder={t('smartScan.searchProductPlaceholder')}
                  aria-label={t('smartScan.searchProductTitle')}
                  data-testid="name-search-input"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="md"
                  disabled={isSearchingByName || !nameSearchQuery.trim()}
                  data-testid="name-search-submit"
                >
                  {isSearchingByName ? t('smartScan.searchingProduct') : t('smartScan.searchProductBtn')}
                </Button>
              </form>

              {nameSearchEmpty && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  {t('smartScan.searchNoMatch')}
                </p>
              )}

              {nameSearchResults.length > 0 && (
                <ul className="divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-muted/50 dark:divide-border dark:border-border dark:bg-card">
                  {nameSearchResults.map((item, idx) => (
                    <li key={`${item.barcode || item.productName}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectNameCandidate(item)}
                        className="flex w-full cursor-pointer items-center gap-3 p-3 text-left transition-colors hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30"
                      >
                        <ProductImage
                          src={item.imageUrl || ''}
                          alt={item.productName}
                          category={item.category}
                          brand={item.brand}
                          className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 dark:border-border"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-xs font-bold text-foreground dark:text-slate-100">
                            {item.productName}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {item.brand}
                            {item.quantity ? ` · ${item.quantity}` : ''}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-4 p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-safe-soft text-primary">
                  <ClipboardEdit className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="font-display text-base font-bold text-foreground dark:text-slate-100">
                  {t('smartScan.manualEntryTitle')}
                </h2>
              </div>

              <form onSubmit={handleManualEntrySubmit} className="space-y-3">
                <Input
                  type="text"
                  value={manualProductName}
                  onChange={(e) => setManualProductName(e.target.value)}
                  placeholder={t('smartScan.manualProductPlaceholder')}
                  aria-label={t('smartScan.manualProductPlaceholder')}
                  data-testid="manual-product-name-input"
                />
                <Textarea
                  rows={3}
                  value={manualIngredientsText}
                  onChange={(e) => setManualIngredientsText(e.target.value)}
                  placeholder={t(`categories.scanPlaceholder.${productCategory}`)}
                  aria-label={t('smartScan.manualIngredientsPlaceholder')}
                  className="text-xs"
                  data-testid="manual-ingredients-input"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={!manualIngredientsText.trim()}
                  data-testid="manual-ingredients-submit"
                >
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>{t('smartScan.manualAnalyzeBtn')}</span>
                </Button>
              </form>
            </Card>
          </div>
        </div>
      )}

      {/* Sample Packaged Products + 1-Click Judge Demo Mode */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground dark:text-slate-100">
              {t(`categories.sampleProducts.${productCategory}`, t('scan.demoSectionTitle'))}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t('scan.demoSectionDesc')}
            </p>
          </div>

          {onLoadDemoSuite && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onLoadDemoSuite();
                navigate('/history');
              }}
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('history.loadDemoModeBtn')}</span>
            </Button>
          )}
        </div>

        {/* Voice-enabled Quick Product & Barcode Search */}
        <div>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (quickSearchBarcodeDigits) {
                void handleBarcodeDetected(quickSearchBarcodeDigits);
              }
            }}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <div className="relative flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <Input
                  ref={quickSearchRef}
                  id="scan-quick-search"
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder={t('scan.quickSearchPlaceholder')}
                  aria-label={t('scan.quickSearchLabel')}
                  className="pl-10 pr-9"
                />
                {quickSearch && (
                  <button
                    type="button"
                    onClick={() => setQuickSearch('')}
                    aria-label={t('history.clearSearch') || 'Clear search'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>
              <VoiceMicButton
                listening={quickSearchVoice.listening}
                supported={quickSearchVoice.supported}
                locale={quickSearchVoice.locale}
                onStart={quickSearchVoice.startListening}
                onStop={quickSearchVoice.stopListening}
              />
            </div>

            {quickSearchBarcodeDigits && (
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isLookingUpBarcode}
              >
                <Barcode className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {isLookingUpBarcode
                    ? t('scan.barcodeSearching')
                    : `${t('scan.quickSearchLookupBarcode')} (${quickSearchBarcodeDigits})`}
                </span>
              </Button>
            )}
          </form>

          <VoiceStatusBanner
            listening={quickSearchVoice.listening}
            transcript={quickSearchVoice.transcript}
            locale={quickSearchVoice.locale}
            errorType={quickSearchVoice.errorType}
            onStop={quickSearchVoice.stopListening}
            onDismissError={quickSearchVoice.clearError}
            onRetry={quickSearchVoice.startListening}
            onFallbackType={() => quickSearchRef.current?.focus()}
          />
        </div>

        {filteredDemoProducts.length === 0 ? (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-slate-600 dark:text-slate-300">
            <span>{t('scan.quickSearchNoMatch')}</span>
            <div className="flex flex-wrap items-center gap-2">
              {quickSearchBarcodeDigits && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isLookingUpBarcode}
                  onClick={() => {
                    void handleBarcodeDetected(quickSearchBarcodeDigits);
                  }}
                >
                  {t('scan.quickSearchLookupBarcode')}
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => setQuickSearch('')}>
                {t('qaErrors.resetSearch')}
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {filteredDemoProducts.map((product) => (
              <Card key={product.id} interactive className="flex flex-col justify-between overflow-hidden">
                <div>
                  <ProductImage
                    src={product.imageUrl}
                    alt={product.name}
                    category={product.category}
                    brand={product.brand}
                    quantity={product.quantity || product.servingSize}
                    imageSource={product.imageSource}
                    zoomable
                    className="aspect-[4/3] w-full"
                  />
                  <div className="p-5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <CategoryBadge category={product.productCategory ?? productCategory} />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {product.brand}
                      {product.quantity ? ` · ${product.quantity}` : ''}
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums">{product.barcode}</span>
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-foreground dark:text-slate-100">
                      {product.name}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {product.summary}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 border-t border-slate-100 px-5 py-3.5 dark:border-border/80">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleLoadSampleForEdit(product)}
                    className="flex-1"
                  >
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('scan.editAndAnalyzeBtn')}</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleOpenSampleResultDirect(product)}
                    className="flex-1"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('scan.tryDemoBtn')}</span>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={reviewCameraOpen}
        onClose={() => setReviewCameraOpen(false)}
        title={t('scan.replacePhotoBtn')}
        titleId="review-camera-title"
        maxWidthClass="max-w-lg"
      >
        <CameraCapture
          enableSmartScan={false}
          onCapture={(dataUrl) => {
            void handleReplaceReviewPhoto(dataUrl);
          }}
        />
      </Modal>
    </div>
  );
}
