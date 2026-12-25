import {
  ConfidenceLevel,
  CosmeticAllergyKey,
  CosmeticFlagSummary,
  ExplainableScoreResult,
  HealthGoalMode,
  NutritionMetric,
  ProductAnalysis,
  ProductCategory,
  ProductIngredient,
  ScoreContribution,
  SkinTypeKey,
  SupplementFacts,
} from '../types/ingredient';
import {
  matchCosmeticIngredientFuzzy,
  matchSupplementIngredientFuzzy,
} from './categoryMatcher';
import { calculateExplainableScore, ExplainableScoreContext } from './score';

export const COSMETICS_DISCLAIMER =
  'This cosmetic ingredient summary is informational only and not dermatological advice. Always patch-test new products if you have sensitive or reactive skin.';

export const SUPPLEMENTS_DISCLAIMER =
  'Informational label reading only — no medical claims, diagnosis, treatment, or dosage advice. Check the physical pack and consult a qualified professional before starting any supplement.';

export function getCategoryDisclaimer(category: ProductCategory): string {
  if (category === 'cosmetics') return COSMETICS_DISCLAIMER;
  if (category === 'supplements') return SUPPLEMENTS_DISCLAIMER;
  return 'This score is an informational estimate, not a medical judgment or a definitive measure of food safety.';
}

const SKIN_TYPE_LABELS: Record<SkinTypeKey, string> = {
  normal: 'Normal',
  oily: 'Oily',
  dry: 'Dry',
  sensitive: 'Sensitive',
  combination: 'Combination',
  acneProne: 'Acne-prone',
};

const COSMETIC_ALLERGY_LABELS: Record<CosmeticAllergyKey, string> = {
  fragrance: 'Fragrance / Parfum',
  parabens: 'Parabens',
  sulfates: 'Sulfates',
  essentialOils: 'Essential Oils',
  formaldehydeReleasers: 'Formaldehyde Releasers',
  dryingAlcohol: 'Drying Alcohol',
  silicones: 'Silicones',
  lanolin: 'Lanolin',
  dyes: 'Synthetic Dyes',
};

function addUnique(list: string[], value: string) {
  if (!list.includes(value)) list.push(value);
}

/**
 * Inspects cosmetic ingredients for parabens, sulfates, fragrance,
 * common allergens, skin-type warnings, and user cosmetic allergy conflicts.
 */
export function buildCosmeticFlagSummary(
  ingredients: ProductIngredient[],
  prefs?: { skinType?: SkinTypeKey; cosmeticAllergies?: CosmeticAllergyKey[] }
): CosmeticFlagSummary {
  const skinType = prefs?.skinType || 'normal';
  const userAllergies = prefs?.cosmeticAllergies || [];

  const parabens: string[] = [];
  const sulfates: string[] = [];
  const fragranceTerms: string[] = [];
  const commonAllergens: string[] = [];
  const skinTypeWarnings: CosmeticFlagSummary['skinTypeWarnings'] = [];
  const allergyMap = new Map<CosmeticAllergyKey, string[]>();

  for (const ing of ingredients) {
    if (ing.safetyLevel === 'unverified') continue;

    const match = matchCosmeticIngredientFuzzy(`${ing.name} ${ing.matchedAdditiveName || ''} ${ing.insNumber || ''}`);
    const entry = match?.entry;
    const label = entry?.name || ing.name;

    if (entry) {
      const flags = entry.flags || [];
      if (flags.includes('parabens')) addUnique(parabens, label);
      if (flags.includes('sulfates')) addUnique(sulfates, label);
      if (flags.includes('fragrance')) addUnique(fragranceTerms, label);
      if (flags.includes('allergen')) addUnique(commonAllergens, label);

      if (skinType !== 'normal' && entry.avoidForSkinTypes?.includes(skinType)) {
        if (!skinTypeWarnings.some((w) => w.ingredient === label && w.skinType === skinType)) {
          skinTypeWarnings.push({
            ingredient: label,
            skinType,
            reason: entry.warnings || `May not suit ${SKIN_TYPE_LABELS[skinType].toLowerCase()} skin.`,
          });
        }
      }

      if (entry.allergenTags?.length && userAllergies.length > 0) {
        for (const tag of entry.allergenTags) {
          if (userAllergies.includes(tag)) {
            const arr = allergyMap.get(tag) || [];
            addUnique(arr, label);
            allergyMap.set(tag, arr);
          }
        }
      }
    } else {
      // Lightweight fallback text check in case an AI-named term mentions paraben/sulfate/parfum directly
      const lower = ing.name.toLowerCase();
      if (/paraben/.test(lower)) addUnique(parabens, ing.name);
      if (/\b(?:sls|sles|lauryl sulfate|laureth sulfate)\b/.test(lower)) addUnique(sulfates, ing.name);
      if (/\b(?:parfum|fragrance|perfume)\b/.test(lower)) {
        addUnique(fragranceTerms, ing.name);
        addUnique(commonAllergens, ing.name);
      }
    }
  }

  const allergyConflicts: CosmeticFlagSummary['allergyConflicts'] = Array.from(
    allergyMap.entries()
  ).map(([allergy, matchedIngredients]) => ({
    allergy,
    matchedIngredients,
  }));

  return {
    hasParabens: parabens.length > 0,
    hasSulfates: sulfates.length > 0,
    hasFragrance: fragranceTerms.length > 0,
    parabens,
    sulfates,
    fragranceTerms,
    commonAllergens,
    skinTypeWarnings,
    allergyConflicts,
  };
}

/**
 * Extracts caffeine, added sugar, total sugar, protein, calories, sodium,
 * and sweetener classifications per serving for Supplements.
 * Missing values stay null and are recorded in `missingFields`.
 */
export function buildSupplementFacts(params: {
  ingredients: ProductIngredient[];
  rawText?: string;
  servingSize?: string;
  nutrition?: NutritionMetric[];
  caffeineMgOverride?: number | null;
  addedSugarGOverride?: number | null;
}): SupplementFacts {
  const {
    ingredients,
    rawText = '',
    servingSize,
    nutrition = [],
    caffeineMgOverride,
    addedSugarGOverride,
  } = params;

  const combinedText = `${rawText} ${ingredients.map((i) => `${i.name} ${i.explanation || ''}`).join(', ')}`;

  const findNutritionVal = (key: NutritionMetric['key']): number | null => {
    const metric = nutrition.find((m) => m.key === key);
    if (!metric || metric.missingOnPack) return null;
    if (typeof metric.perServingValue === 'number' && Number.isFinite(metric.perServingValue)) {
      return metric.perServingValue;
    }
    return typeof metric.value === 'number' && Number.isFinite(metric.value) ? metric.value : null;
  };

  // Caffeine per serving (override or regex from pack text)
  let caffeineMgPerServing: number | null =
    typeof caffeineMgOverride === 'number' && Number.isFinite(caffeineMgOverride)
      ? caffeineMgOverride
      : null;

  if (caffeineMgPerServing === null) {
    const caffMatch = combinedText.match(/caffeine[^0-9]{0,24}(\d+(?:\.\d+)?)\s*mg/i);
    if (caffMatch) {
      const parsed = Number(caffMatch[1]);
      if (Number.isFinite(parsed)) caffeineMgPerServing = parsed;
    } else if (/caffeine[\s-]*free|0\s*mg\s*caffeine|no\s+caffeine/i.test(combinedText)) {
      caffeineMgPerServing = 0;
    }
  }

  // Added sugar per serving (override or regex or nutrition sugar)
  let addedSugarGPerServing: number | null =
    typeof addedSugarGOverride === 'number' && Number.isFinite(addedSugarGOverride)
      ? addedSugarGOverride
      : null;

  if (addedSugarGPerServing === null) {
    const addedMatch = combinedText.match(/added\s+sugars?[^0-9]{0,20}(\d+(?:\.\d+)?)\s*g/i);
    if (addedMatch) {
      const parsed = Number(addedMatch[1]);
      if (Number.isFinite(parsed)) addedSugarGPerServing = parsed;
    } else if (/no\s+added\s+sugar|0\s*g\s*added\s+sugar/i.test(combinedText)) {
      addedSugarGPerServing = 0;
    }
  }

  const totalSugarGPerServing = findNutritionVal('sugar');
  const proteinGPerServing = findNutritionVal('protein');
  const caloriesPerServing = findNutritionVal('energy');
  const sodiumMgPerServing = findNutritionVal('sodium');

  // Sweeteners from supplements.json tags
  const sweetenersDetected: string[] = [];
  const artificialSweeteners: string[] = [];
  const naturalSweeteners: string[] = [];

  for (const ing of ingredients) {
    if (ing.safetyLevel === 'unverified') continue;
    const match = matchSupplementIngredientFuzzy(
      `${ing.name} ${ing.matchedAdditiveName || ''} ${ing.insNumber || ''}`
    );
    if (!match) continue;
    const tags = match.entry.tags || [];
    const name = match.entry.name;
    if (tags.includes('artificialSweetener')) {
      addUnique(artificialSweeteners, name);
      addUnique(sweetenersDetected, name);
    } else if (tags.includes('naturalSweetener')) {
      addUnique(naturalSweeteners, name);
      addUnique(sweetenersDetected, name);
    } else if (tags.includes('sweetener') && !tags.includes('addedSugar')) {
      addUnique(sweetenersDetected, name);
    }
  }

  const missingFields: string[] = [];
  if (!servingSize || !servingSize.trim()) missingFields.push('Serving size');
  if (caffeineMgPerServing === null) missingFields.push('Caffeine (mg per serving)');
  if (addedSugarGPerServing === null) missingFields.push('Added sugar (g per serving)');
  if (totalSugarGPerServing === null) missingFields.push('Total sugar (g per serving)');
  if (proteinGPerServing === null) missingFields.push('Protein (g per serving)');
  if (caloriesPerServing === null) missingFields.push('Energy (kcal per serving)');
  if (sodiumMgPerServing === null) missingFields.push('Sodium (mg per serving)');

  return {
    servingSize: servingSize || undefined,
    caffeineMgPerServing,
    addedSugarGPerServing,
    totalSugarGPerServing,
    sweetenersDetected,
    artificialSweeteners,
    naturalSweeteners,
    proteinGPerServing,
    caloriesPerServing,
    sodiumMgPerServing,
    missingFields,
    disclaimer: SUPPLEMENTS_DISCLAIMER,
  };
}

function confidenceFromPenalty(penalty: number, isEstimated?: boolean): ConfidenceLevel {
  if (penalty >= 30 || isEstimated) return 'Low';
  if (penalty >= 12) return 'Medium';
  return 'High';
}

function scoreCosmetics(
  product: Pick<
    ProductAnalysis,
    | 'ingredients'
    | 'rawIngredientsText'
    | 'isEstimatedFromFront'
    | 'labelQualityIssue'
    | 'cosmeticFlags'
  >,
  skinType: SkinTypeKey = 'normal',
  cosmeticAllergies: CosmeticAllergyKey[] = []
): ExplainableScoreResult {
  let score = 90;
  const contributions: ScoreContribution[] = [];
  const missingInformation: string[] = [];
  let confidencePenalty = 0;

  const flags =
    product.cosmeticFlags ||
    buildCosmeticFlagSummary(product.ingredients, { skinType, cosmeticAllergies });

  // Parabens
  if (flags.hasParabens) {
    const delta = -Math.min(18, 8 + flags.parabens.length * 4);
    score += delta;
    contributions.push({
      id: 'cos-parabens',
      label: `Parabens (${flags.parabens.join(', ')})`,
      delta,
      reason: 'Contains paraben preservative(s) flagged for consumer transparency.',
      evidence: `Matched in INCI list: ${flags.parabens.join(', ')}. Source: EU SCCS / CIR.`,
      kind: 'negative',
    });
  }

  // Sulfates
  if (flags.hasSulfates) {
    const hasSls = flags.sulfates.some((s) => /lauryl/i.test(s));
    const delta = hasSls ? -12 : -7;
    score += delta;
    contributions.push({
      id: 'cos-sulfates',
      label: `Sulfates (${flags.sulfates.join(', ')})`,
      delta,
      reason: hasSls
        ? 'Contains harsh surfactant (SLS) that can strip skin lipids.'
        : 'Contains sulfate-based foaming surfactant.',
      evidence: `Matched in INCI list: ${flags.sulfates.join(', ')}. Source: CIR.`,
      kind: 'negative',
    });
  }

  // Fragrance / Parfum
  if (flags.hasFragrance) {
    const delta = -Math.min(15, 6 + Math.max(0, flags.fragranceTerms.length - 1) * 3);
    score += delta;
    contributions.push({
      id: 'cos-fragrance',
      label: `Fragrance / Allergens (${flags.fragranceTerms.slice(0, 3).join(', ')})`,
      delta,
      reason: 'Added fragrance or EU-listed fragrance allergens can trigger contact sensitivity.',
      evidence: `Matched: ${flags.fragranceTerms.join(', ')}. Source: EU Annex III / AAD.`,
      kind: 'negative',
    });
  }

  // Other high-concern ingredients (formaldehyde releasers, dyes, MI/MCI, triclosan, etc.)
  let positiveBonus = 0;
  const soothingHits: string[] = [];

  product.ingredients.forEach((ing, idx) => {
    if (ing.safetyLevel === 'unverified') return; // Never penalize uncertain ingredients!

    const match = matchCosmeticIngredientFuzzy(`${ing.name} ${ing.matchedAdditiveName || ''}`);
    const entry = match?.entry;
    if (!entry) return;

    const entryFlags = entry.flags || [];
    const alreadyCountedGroup =
      entryFlags.includes('parabens') ||
      entryFlags.includes('sulfates') ||
      entryFlags.includes('fragrance');

    if (!alreadyCountedGroup && entry.safetyLevel === 'harmful') {
      score -= 14;
      contributions.push({
        id: `cos-harm-${idx}`,
        label: entry.name,
        delta: -14,
        reason: entry.warnings || entry.concern || 'High-concern cosmetic ingredient.',
        evidence: entry.source
          ? `${entry.note} Source: ${entry.source}.`
          : `${entry.concern || entry.note} (Unverified entry)`,
        kind: 'negative',
      });
    } else if (!alreadyCountedGroup && entry.safetyLevel === 'caution') {
      score -= 5;
      contributions.push({
        id: `cos-caut-${idx}`,
        label: entry.name,
        delta: -5,
        reason: entry.warnings || entry.concern || 'Flagged for moderation or sensitivity awareness.',
        evidence: entry.source
          ? `${entry.note} Source: ${entry.source}.`
          : `${entry.concern || entry.note} (Unverified entry)`,
        kind: 'negative',
      });
    } else if (
      entry.safetyLevel === 'safe' &&
      /Humectant|Soothing|Skin-Identical|Active|Mineral UV Filter|Mild Surfactant/i.test(entry.category) &&
      entry.name !== 'Aqua' &&
      positiveBonus < 10
    ) {
      positiveBonus += 2;
      addUnique(soothingHits, entry.name);
    }
  });

  if (positiveBonus > 0) {
    score += positiveBonus;
    contributions.push({
      id: 'cos-soothing',
      label: `Barrier-friendly actives (${soothingHits.slice(0, 4).join(', ')})`,
      delta: positiveBonus,
      reason: 'Includes gentle hydrating, calming, or barrier-supporting ingredients.',
      evidence: `Matched: ${soothingHits.join(', ')}.`,
      kind: 'positive',
    });
  }

  // Personalization: Skin type warnings
  if (flags.skinTypeWarnings.length > 0 && skinType !== 'normal') {
    const delta = -Math.min(14, flags.skinTypeWarnings.length * 4);
    score += delta;
    contributions.push({
      id: 'cos-skin-type',
      label: `Skin-type caution (${SKIN_TYPE_LABELS[skinType]})`,
      delta,
      reason: `${flags.skinTypeWarnings.length} ingredient(s) may irritate or clog ${SKIN_TYPE_LABELS[skinType].toLowerCase()} skin.`,
      evidence: flags.skinTypeWarnings.map((w) => w.ingredient).join(', '),
      kind: 'negative',
    });
  }

  // Personalization: Cosmetic allergy conflicts
  if (flags.allergyConflicts.length > 0) {
    const delta = -Math.min(25, flags.allergyConflicts.length * 12);
    score += delta;
    contributions.push({
      id: 'cos-allergy-conflict',
      label: `Personal sensitivity match (${flags.allergyConflicts
        .map((c) => COSMETIC_ALLERGY_LABELS[c.allergy])
        .join(', ')})`,
      delta,
      reason: 'Matches cosmetic sensitivities saved in your profile.',
      evidence: flags.allergyConflicts
        .map((c) => `${COSMETIC_ALLERGY_LABELS[c.allergy]}: ${c.matchedIngredients.join(', ')}`)
        .join('; '),
      kind: 'negative',
    });
  }

  // Unverified ingredients lower confidence ONLY (0 score penalty)
  const unverified = product.ingredients.filter((i) => i.safetyLevel === 'unverified');
  if (unverified.length > 0) {
    missingInformation.push(
      `${unverified.length} ingredient(s) are marked Uncertain (not matched in the INCI database). They do not lower your safety score.`
    );
    confidencePenalty += Math.min(25, unverified.length * 8);
  }
  if (product.ingredients.length === 0) {
    missingInformation.push('Full INCI ingredient list is missing.');
    confidencePenalty += 35;
  }
  if (product.isEstimatedFromFront) {
    missingInformation.push('Estimated from front photo only — scan the back INCI panel.');
    confidencePenalty += 30;
  }
  if (product.labelQualityIssue && product.labelQualityIssue !== 'ok') {
    missingInformation.push(`Photo quality issue (${product.labelQualityIssue}) may omit small print.`);
    confidencePenalty += 20;
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const raisedBy = contributions.filter((c) => c.delta > 0).sort((a, b) => b.delta - a.delta);
  const loweredBy = contributions.filter((c) => c.delta < 0).sort((a, b) => a.delta - b.delta);

  return {
    score: finalScore,
    goal: 'balanced',
    contributions,
    raisedBy,
    loweredBy,
    goalAdvice:
      flags.allergyConflicts.length > 0
        ? 'Contains ingredient(s) matching your saved cosmetic sensitivities. Review flagged items carefully.'
        : finalScore >= 75
          ? `Gentle formula overall${skinType !== 'normal' ? ` for ${SKIN_TYPE_LABELS[skinType].toLowerCase()} skin` : ''}.`
          : finalScore >= 50
            ? 'Contains a few flagged preservatives, surfactants, or scent compounds. Patch-test if reactive.'
            : 'Higher irritant/allergen load detected. Compare with a fragrance-free, gentler option.',
    missingInformation,
    adjustedConfidence: confidenceFromPenalty(confidencePenalty, product.isEstimatedFromFront),
    confidencePenalty,
    disclaimerNote: COSMETICS_DISCLAIMER,
  };
}

function scoreSupplements(
  product: Pick<ProductAnalysis, 'ingredients' | 'nutrition'> &
    Partial<
      Pick<
        ProductAnalysis,
        | 'rawIngredientsText'
        | 'servingSize'
        | 'isEstimatedFromFront'
        | 'labelQualityIssue'
        | 'supplementFacts'
      >
    >
): ExplainableScoreResult {
  let score = 90;
  const contributions: ScoreContribution[] = [];
  const missingInformation: string[] = [];
  let confidencePenalty = 0;

  const facts =
    product.supplementFacts ||
    buildSupplementFacts({
      ingredients: product.ingredients,
      rawText: product.rawIngredientsText,
      servingSize: product.servingSize,
      nutrition: product.nutrition,
    });

  // Caffeine transparency (no dosage advice!)
  if (typeof facts.caffeineMgPerServing === 'number') {
    if (facts.caffeineMgPerServing > 250) {
      score -= 14;
      contributions.push({
        id: 'sup-caffeine-high',
        label: `High caffeine listed (${facts.caffeineMgPerServing} mg/serving)`,
        delta: -14,
        reason: 'Notable stimulant content declared per serving. Listed for transparency only.',
        evidence: `Label states ${facts.caffeineMgPerServing} mg caffeine per serving.`,
        kind: 'negative',
      });
    } else if (facts.caffeineMgPerServing > 100) {
      score -= 6;
      contributions.push({
        id: 'sup-caffeine-mod',
        label: `Moderate caffeine listed (${facts.caffeineMgPerServing} mg/serving)`,
        delta: -6,
        reason: 'Contains declared caffeine per serving; individual sensitivity varies.',
        evidence: `Label states ${facts.caffeineMgPerServing} mg caffeine per serving.`,
        kind: 'negative',
      });
    } else if (facts.caffeineMgPerServing === 0) {
      score += 3;
      contributions.push({
        id: 'sup-caffeine-zero',
        label: 'Caffeine-free (0 mg/serving)',
        delta: 3,
        reason: 'No caffeine declared per serving.',
        evidence: 'Declared 0 mg caffeine per serving.',
        kind: 'positive',
      });
    }
  } else {
    const hasCaffIngredient = product.ingredients.some((i) => {
      if (i.safetyLevel === 'unverified') return false;
      const m = matchSupplementIngredientFuzzy(`${i.name} ${i.matchedAdditiveName || ''}`);
      return m?.entry.tags?.includes('caffeine');
    });
    if (hasCaffIngredient) {
      score -= 6;
      contributions.push({
        id: 'sup-caffeine-unquantified',
        label: 'Caffeine source listed (mg not shown)',
        delta: -6,
        reason: 'Stimulant botanical or caffeine ingredient present without an exact mg amount on the scanned label.',
        evidence: 'Verify caffeine mg per serving on the physical pack.',
        kind: 'negative',
      });
    }
  }

  // Added sugar per serving
  if (typeof facts.addedSugarGPerServing === 'number') {
    if (facts.addedSugarGPerServing > 5) {
      const delta = -Math.min(18, Math.round(facts.addedSugarGPerServing * 1.5));
      score += delta;
      contributions.push({
        id: 'sup-sugar-high',
        label: `Added sugar (${facts.addedSugarGPerServing} g/serving)`,
        delta,
        reason: 'Contains notable added sugar per serving.',
        evidence: `Pack reports ${facts.addedSugarGPerServing} g added sugar per serving.`,
        kind: 'negative',
      });
    } else if (facts.addedSugarGPerServing > 1) {
      score -= 5;
      contributions.push({
        id: 'sup-sugar-mod',
        label: `Added sugar (${facts.addedSugarGPerServing} g/serving)`,
        delta: -5,
        reason: 'Contains small-to-moderate added sugar per serving.',
        evidence: `Pack reports ${facts.addedSugarGPerServing} g added sugar per serving.`,
        kind: 'negative',
      });
    } else {
      score += 3;
      contributions.push({
        id: 'sup-sugar-zero',
        label: `Minimal added sugar (${facts.addedSugarGPerServing} g/serving)`,
        delta: 3,
        reason: 'Little or no added sugar per serving.',
        evidence: `Pack reports ${facts.addedSugarGPerServing} g added sugar per serving.`,
        kind: 'positive',
      });
    }
  }

  // Artificial sweeteners
  if (facts.artificialSweeteners.length > 0) {
    const delta = -Math.min(12, 4 + flagsCountPenalty(facts.artificialSweeteners.length, 3));
    score += delta;
    contributions.push({
      id: 'sup-art-sweetener',
      label: `Artificial sweeteners (${facts.artificialSweeteners.join(', ')})`,
      delta,
      reason: 'Contains non-sugar artificial sweetener(s) flagged for label transparency.',
      evidence: `Matched: ${facts.artificialSweeteners.join(', ')}. Source: WHO NSS Guideline / FSSAI.`,
      kind: 'negative',
    });
  } else if (facts.naturalSweeteners.length > 0) {
    contributions.push({
      id: 'sup-nat-sweetener',
      label: `Plant-derived / polyol sweeteners (${facts.naturalSweeteners.join(', ')})`,
      delta: 0,
      reason: 'Sweetened without artificial high-intensity sweeteners.',
      evidence: `Matched: ${facts.naturalSweeteners.join(', ')}.`,
      kind: 'neutral',
    });
  }

  // Flagged harmful / synthetic dyes / stimulants
  product.ingredients.forEach((ing, idx) => {
    if (ing.safetyLevel === 'unverified') return; // Never penalize uncertain ingredients!
    const m = matchSupplementIngredientFuzzy(`${ing.name} ${ing.matchedAdditiveName || ''} ${ing.insNumber || ''}`);
    const entry = m?.entry;
    if (!entry) return;
    if (entry.tags?.includes('artificialSweetener') || entry.tags?.includes('naturalSweetener')) return;
    if (entry.safetyLevel === 'harmful') {
      score -= 14;
      contributions.push({
        id: `sup-harm-${idx}`,
        label: entry.name,
        delta: -14,
        reason: entry.warnings || entry.concern || 'High-concern additive or restricted stimulant.',
        evidence: entry.source
          ? `${entry.note} Source: ${entry.source}.`
          : `${entry.concern || entry.note} (Unverified entry)`,
        kind: 'negative',
      });
    } else if (entry.safetyLevel === 'caution' && !entry.tags?.includes('caffeine') && !entry.tags?.includes('addedSugar')) {
      score -= 4;
      contributions.push({
        id: `sup-caut-${idx}`,
        label: entry.name,
        delta: -4,
        reason: entry.warnings || entry.concern || 'Caution-rated filler, preservative, or colorant.',
        evidence: entry.source
          ? `${entry.note} Source: ${entry.source}.`
          : `${entry.concern || entry.note} (Unverified entry)`,
        kind: 'negative',
      });
    }
  });

  // Missing pack facts & uncertain ingredients reduce confidence only
  if (facts.missingFields.length > 0) {
    missingInformation.push(
      `Not available on the pack: ${facts.missingFields.join(', ')}.`
    );
    confidencePenalty += Math.min(28, facts.missingFields.length * 5);
  }
  const unverified = product.ingredients.filter((i) => i.safetyLevel === 'unverified');
  if (unverified.length > 0) {
    missingInformation.push(
      `${unverified.length} ingredient(s) are marked Uncertain (not matched in the supplement database). They do not lower your score.`
    );
    confidencePenalty += Math.min(25, unverified.length * 8);
  }
  if (product.isEstimatedFromFront) {
    missingInformation.push('Estimated from front photo only — scan the back supplement facts panel.');
    confidencePenalty += 30;
  }
  if (product.labelQualityIssue && product.labelQualityIssue !== 'ok') {
    missingInformation.push(`Photo quality issue (${product.labelQualityIssue}) may hide serving amounts.`);
    confidencePenalty += 20;
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const raisedBy = contributions.filter((c) => c.delta > 0).sort((a, b) => b.delta - a.delta);
  const loweredBy = contributions.filter((c) => c.delta < 0).sort((a, b) => a.delta - b.delta);

  return {
    score: finalScore,
    goal: 'balanced',
    contributions,
    raisedBy,
    loweredBy,
    goalAdvice:
      finalScore >= 75
        ? 'Clean label transparency with few flagged additives. Check the exact serving amounts on the physical pack.'
        : finalScore >= 50
          ? 'Contains declared sweeteners, sugars, or stimulant ingredients. Review per-serving values on the pack.'
          : 'Multiple flagged additives, high sugar, or notable stimulant content detected. This is label information only, not dosage advice.',
    missingInformation,
    adjustedConfidence: confidenceFromPenalty(confidencePenalty, product.isEstimatedFromFront),
    confidencePenalty,
    disclaimerNote: SUPPLEMENTS_DISCLAIMER,
  };
}

function flagsCountPenalty(count: number, perItem: number): number {
  return Math.max(0, count - 1) * perItem;
}

/**
 * Unified scoring dispatcher across Food, Cosmetics, and Supplements.
 * Food delegates straight to calculateExplainableScore for zero regression.
 */
export function scoreProductByCategory(
  product: Pick<ProductAnalysis, 'ingredients' | 'nutrition'> &
    Partial<
      Pick<
        ProductAnalysis,
        | 'productCategory'
        | 'claims'
        | 'servingSize'
        | 'fssaiLicense'
        | 'isEstimatedFromFront'
        | 'labelQualityIssue'
        | 'analysisSource'
        | 'rawIngredientsText'
        | 'nutritionBasis'
        | 'cosmeticFlags'
        | 'supplementFacts'
      >
    >,
  options: {
    goal?: HealthGoalMode;
    skinType?: SkinTypeKey;
    cosmeticAllergies?: CosmeticAllergyKey[];
    context?: ExplainableScoreContext;
  } = {}
): ExplainableScoreResult {
  const category: ProductCategory = product.productCategory ?? 'food';
  if (category === 'cosmetics') {
    return scoreCosmetics(product, options.skinType, options.cosmeticAllergies);
  }
  if (category === 'supplements') {
    return scoreSupplements(product);
  }
  return calculateExplainableScore(
    product.ingredients,
    product.nutrition,
    product.claims ?? [],
    options.goal ?? 'balanced',
    options.context ?? {
      servingSize: product.servingSize,
      fssaiLicense: product.fssaiLicense,
      isEstimatedFromFront: product.isEstimatedFromFront,
      labelQualityIssue: product.labelQualityIssue,
      analysisSource: product.analysisSource,
      rawIngredientsText: product.rawIngredientsText,
      nutritionBasis: product.nutritionBasis,
    }
  );
}
