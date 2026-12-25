import {
  NutritionMetric,
  ProductAnalysis,
  ScoreContribution,
} from '../types/ingredient';
import {
  normalizeNutritionMetrics,
  parseServingSizeGrams,
} from './nutritionNormalization';

export type NutriGradeLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export interface NutriGradeInfo {
  letter: NutriGradeLetter;
  label: string;
  /** CSS stroke color for SVG gauge */
  strokeColor: string;
  /** Light/dark Tailwind classes for the solid badge */
  badgeClass: string;
  /** Soft background pill / glow tint */
  softBgClass: string;
  /** Text accent class matching the grade */
  textClass: string;
  /** Hex swatch for the A-E grade strip */
  stripHex: string;
}

export const NUTRI_GRADE_SCALE: readonly NutriGradeInfo[] = [
  {
    letter: 'A',
    label: 'Excellent',
    strokeColor: '#137333',
    badgeClass: 'bg-[#137333] text-white border-[#0F5D29] dark:bg-[#1E9E4B] dark:border-[#24B558]',
    softBgClass: 'bg-[#E6F4EA] border-[#CEEAD6] dark:bg-[#132C1E] dark:border-[#1E4F33]',
    textClass: 'text-[#137333] dark:text-[#7CE09F]',
    stripHex: '#137333',
  },
  {
    letter: 'B',
    label: 'Good',
    strokeColor: '#2E9E4F',
    badgeClass: 'bg-[#2E9E4F] text-white border-[#248240] dark:bg-[#38B05C] dark:border-[#49C46E]',
    softBgClass: 'bg-[#EAF6EC] border-[#C9E7D1] dark:bg-[#162C1E] dark:border-[#265236]',
    textClass: 'text-[#1F7A3B] dark:text-[#86E3A3]',
    stripHex: '#3BA55D',
  },
  {
    letter: 'C',
    label: 'Moderate',
    strokeColor: '#D49A00',
    badgeClass: 'bg-[#D49A00] text-white border-[#B38200] dark:bg-[#E0A914] dark:text-[#1E180B] dark:border-[#F0BC2E]',
    softBgClass: 'bg-[#FEF7E0] border-[#FEEFC3] dark:bg-[#33270E] dark:border-[#624B18]',
    textClass: 'text-[#9A6700] dark:text-[#F6D365]',
    stripHex: '#E0A914',
  },
  {
    letter: 'D',
    label: 'Limit',
    strokeColor: '#E06D1F',
    badgeClass: 'bg-[#E06D1F] text-white border-[#C05813] dark:bg-[#EC7F34] dark:border-[#F59553]',
    softBgClass: 'bg-[#FFF0E5] border-[#FAD6BA] dark:bg-[#362012] dark:border-[#663A1D]',
    textClass: 'text-[#B54C0B] dark:text-[#F7B07B]',
    stripHex: '#E06D1F',
  },
  {
    letter: 'E',
    label: 'Avoid',
    strokeColor: '#C5221F',
    badgeClass: 'bg-[#C5221F] text-white border-[#A11B18] dark:bg-[#DC3D3A] dark:border-[#EC5B58]',
    softBgClass: 'bg-[#FCE8E6] border-[#FAD2CF] dark:bg-[#351717] dark:border-[#662B2B]',
    textClass: 'text-[#C5221F] dark:text-[#F49A98]',
    stripHex: '#C5221F',
  },
] as const;

export function getNutriGrade(score: number): NutriGradeInfo {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(score) ? score : 0)));
  if (clamped >= 80) return NUTRI_GRADE_SCALE[0];
  if (clamped >= 65) return NUTRI_GRADE_SCALE[1];
  if (clamped >= 50) return NUTRI_GRADE_SCALE[2];
  if (clamped >= 30) return NUTRI_GRADE_SCALE[3];
  return NUTRI_GRADE_SCALE[4];
}

export const PORTION_MIN_MULTIPLIER = 0.25;
export const PORTION_MAX_MULTIPLIER = 3;
export const PORTION_STEP = 0.25;

export interface PortionPreset {
  value: number;
  labelKey: string;
  fallbackLabel: string;
}

export const PORTION_PRESETS: readonly PortionPreset[] = [
  { value: 0.5, labelKey: 'simulator.presetHalf', fallbackLabel: '0.5× Half' },
  { value: 1, labelKey: 'simulator.presetStandard', fallbackLabel: '1× Standard' },
  { value: 1.5, labelKey: 'simulator.presetOneHalf', fallbackLabel: '1.5×' },
  { value: 2, labelKey: 'simulator.presetDouble', fallbackLabel: '2× Double' },
] as const;

export function clampPortionMultiplier(raw: number): number {
  if (!Number.isFinite(raw)) return 1;
  const clamped = Math.max(PORTION_MIN_MULTIPLIER, Math.min(PORTION_MAX_MULTIPLIER, raw));
  return Number(clamped.toFixed(2));
}

export function roundSimulatedValue(key: NutritionMetric['key'], val: number): number {
  if (key === 'energy' || key === 'sodium') {
    return Math.round(val);
  }
  return Number(val.toFixed(1));
}

export interface SimulatedNutrientRow {
  key: NutritionMetric['key'];
  label: string;
  unit: string;
  missingOnPack: boolean;
  isPositiveTarget: boolean;
  baseServingValue: number | null;
  scaledValue: number | null;
  dailyLimit: number;
  dailyLimitPct: number;
  barWidthPct: number;
  overLimit: boolean;
  status: 'safe' | 'caution' | 'harmful' | 'missing';
}

const POSITIVE_NUTRIENT_KEYS = new Set<NutritionMetric['key']>(['protein', 'fiber']);

export function simulateNutrientsForPortion(
  product: Pick<ProductAnalysis, 'nutrition' | 'servingSize' | 'nutritionBasis' | 'analysisSource'>,
  multiplier: number
): {
  servingGrams: number | null;
  servingUnit: 'g' | 'ml';
  scaledGrams: number | null;
  rows: SimulatedNutrientRow[];
  hasAnyNutritionData: boolean;
} {
  const safeMultiplier = clampPortionMultiplier(multiplier);
  const normalized = normalizeNutritionMetrics(product.nutrition, {
    servingSize: product.servingSize,
    basis: product.nutritionBasis,
    analysisSource: product.analysisSource,
  });

  const baseGrams =
    normalized.servingGrams ?? parseServingSizeGrams(product.servingSize).grams;
  const scaledGrams =
    baseGrams !== null ? Math.round(baseGrams * safeMultiplier * 10) / 10 : null;

  const rows: SimulatedNutrientRow[] = normalized.metrics.map((m) => {
    const isMissing = Boolean(m.missingOnPack);
    const isPositiveTarget = POSITIVE_NUTRIENT_KEYS.has(m.key);
    const baseVal =
      !isMissing && typeof m.perServingValue === 'number'
        ? m.perServingValue
        : !isMissing && typeof m.value === 'number'
          ? m.value
          : null;

    if (isMissing || baseVal === null) {
      return {
        key: m.key,
        label: m.label,
        unit: m.unit,
        missingOnPack: true,
        isPositiveTarget,
        baseServingValue: null,
        scaledValue: null,
        dailyLimit: m.dailyLimit,
        dailyLimitPct: 0,
        barWidthPct: 0,
        overLimit: false,
        status: 'missing',
      };
    }

    const scaledValue = roundSimulatedValue(m.key, baseVal * safeMultiplier);
    const dailyLimitPct =
      m.dailyLimit > 0 ? Math.round((scaledValue / m.dailyLimit) * 100) : 0;
    const barWidthPct = Math.min(100, Math.max(0, dailyLimitPct));
    const overLimit = !isPositiveTarget && dailyLimitPct > 100;

    let status: SimulatedNutrientRow['status'];
    if (isPositiveTarget) {
      status = dailyLimitPct >= 10 ? 'safe' : 'caution';
    } else if (dailyLimitPct >= 35) {
      status = 'harmful';
    } else if (dailyLimitPct >= 18) {
      status = 'caution';
    } else {
      status = 'safe';
    }

    return {
      key: m.key,
      label: m.label,
      unit: m.unit,
      missingOnPack: false,
      isPositiveTarget,
      baseServingValue: baseVal,
      scaledValue,
      dailyLimit: m.dailyLimit,
      dailyLimitPct,
      barWidthPct,
      overLimit,
      status,
    };
  });

  return {
    servingGrams: baseGrams,
    servingUnit: normalized.servingUnit,
    scaledGrams,
    rows,
    hasAnyNutritionData: rows.some((r) => !r.missingOnPack),
  };
}

/**
 * Returns a product copy with per-serving nutrition scaled to the selected multiplier
 * so `scoreProductByCategory` dynamically recalculates the score in real time.
 */
export function buildSimulatedProduct(
  product: ProductAnalysis,
  multiplier: number
): ProductAnalysis {
  const safeMultiplier = clampPortionMultiplier(multiplier);
  if (Math.abs(safeMultiplier - 1) < 0.001) {
    return product;
  }

  const normalized = normalizeNutritionMetrics(product.nutrition, {
    servingSize: product.servingSize,
    basis: product.nutritionBasis,
    analysisSource: product.analysisSource,
  });

  const baseGrams = normalized.servingGrams;
  const scaledServingSize =
    baseGrams !== null
      ? `${Math.round(baseGrams * safeMultiplier * 10) / 10} ${normalized.servingUnit} (${safeMultiplier}×)`
      : `${safeMultiplier}× serving`;

  const scaledNutrition: NutritionMetric[] = normalized.metrics.map((m) => {
    if (m.missingOnPack) {
      return { ...m, value: 0, perServingValue: null, per100gValue: null, missingOnPack: true };
    }
    const baseServing =
      typeof m.perServingValue === 'number' ? m.perServingValue : m.value;
    const nextValue = roundSimulatedValue(m.key, baseServing * safeMultiplier);
    return {
      ...m,
      value: nextValue,
      perServingValue: nextValue,
      missingOnPack: false,
    };
  });

  return {
    ...product,
    servingSize: scaledServingSize,
    nutritionBasis: 'per_serving',
    nutrition: scaledNutrition,
  };
}

/**
 * Formats a concise, plain-language 1-line verdict explaining what stands out.
 */
export function buildPlainLanguageVerdict(
  score: number,
  loweredBy: ScoreContribution[],
  raisedBy: ScoreContribution[],
  category: ProductAnalysis['productCategory'] = 'food'
): string {
  const grade = getNutriGrade(score);
  const topConcern = loweredBy[0]?.label
    ?.replace(/\s*\([^)]*\)/g, '')
    .trim()
    .toLowerCase();
  const topStrength = raisedBy[0]?.label
    ?.replace(/\s*\([^)]*\)/g, '')
    .trim()
    .toLowerCase();

  if (category === 'cosmetics') {
    if (grade.letter === 'A') {
      return 'Gentle formula with minimal flagged irritants for everyday use.';
    }
    if (grade.letter === 'B') {
      return topConcern
        ? `Generally gentle, though check for ${topConcern}.`
        : 'Generally balanced formula with low irritation flags.';
    }
    if (grade.letter === 'C') {
      return topConcern
        ? `Moderate formula — patch-test due to ${topConcern}.`
        : 'Moderate ingredient profile — consider a patch test first.';
    }
    return topConcern
      ? `Higher caution formula — watch out for ${topConcern}.`
      : 'Contains multiple flagged cosmetic irritants; check skin compatibility.';
  }

  if (category === 'supplements') {
    if (grade.letter === 'A') {
      return topStrength
        ? `Clean label profile with ${topStrength} and minimal additives.`
        : 'Clean label profile with few flagged additives.';
    }
    if (grade.letter === 'B') {
      return topConcern
        ? `Mostly balanced label, just keep an eye on ${topConcern}.`
        : 'Generally balanced label with modest additive load.';
    }
    if (grade.letter === 'C') {
      return topConcern
        ? `Moderate label — review the ${topConcern} content before use.`
        : 'Moderate profile with some sweeteners or flagged additives.';
    }
    return topConcern
      ? `Caution-rated label — high ${topConcern} or additive load.`
      : 'Multiple flagged additives or stimulants — check the label carefully.';
  }

  if (grade.letter === 'A') {
    return topStrength
      ? `Great everyday pick with ${topStrength} and minimal concerns.`
      : 'Clean everyday choice with balanced nutrition and few additives.';
  }
  if (grade.letter === 'B') {
    return topConcern
      ? `Good for regular use, just watch the ${topConcern}.`
      : 'Solid choice overall with mostly balanced nutrition.';
  }
  if (grade.letter === 'C') {
    return topConcern
      ? `Good for occasional consumption, but watch the ${topConcern}.`
      : 'Fine occasionally — keep an eye on portion size and additives.';
  }
  if (grade.letter === 'D') {
    return topConcern
      ? `Best to limit — high ${topConcern} lowers the overall balance.`
      : 'Best enjoyed sparingly due to high sugar, sodium, or additives.';
  }
  return topConcern
    ? `Better to avoid regularly — driven down by ${topConcern}.`
    : 'Better to avoid regularly due to flagged additives and nutrition profile.';
}
