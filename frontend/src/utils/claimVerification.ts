import fssaiRaw from '../data/fssai.json';
import cosmeticsRaw from '../data/cosmetics.json';
import supplementsRaw from '../data/supplements.json';
import {
  AllergenKey,
  CosmeticAllergyKey,
  CosmeticIngredientEntry,
  DietPreferenceKey,
  FamilyMemberProfile,
  HealthGoalMode,
  ProductAnalysis,
  ProductCategory,
  SafetyLevel,
  SkinTypeKey,
  SupplementIngredientEntry,
  UserProfilePreferences,
} from '../types/ingredient';
import { detectAllergenAlerts } from './analysisLogic';
import { buildCosmeticFlagSummary, buildSupplementFacts } from './categoryScoring';
import { detectHiddenSugars } from './detectors';

// ---------- 1. AI NUTRITION (Food & Supplements only, no medical/dosage advice) ----------

export interface NutritionInsightItem {
  id: string;
  titleKey: string;
  detail: string;
}

export interface ProductNutritionInsight {
  applicable: boolean;
  category: ProductCategory;
  strengths: NutritionInsightItem[];
  concerns: NutritionInsightItem[];
  missingNotes: string[];
  disclaimerKey: string;
}

export function analyzeProductNutrition(product: ProductAnalysis): ProductNutritionInsight {
  const category: ProductCategory = product.productCategory ?? 'food';

  if (category === 'cosmetics') {
    return {
      applicable: false,
      category,
      strengths: [],
      concerns: [],
      missingNotes: [],
      disclaimerKey: 'suite.nutrition.cosmeticsNotApplicable',
    };
  }

  const strengths: NutritionInsightItem[] = [];
  const concerns: NutritionInsightItem[] = [];
  const missingNotes: string[] = [];

  const getMetric = (key: string) => product.nutrition.find((n) => n.key === key);
  const safeCount = product.ingredients.filter((i) => i.safetyLevel === 'safe').length;
  const cautionCount = product.ingredients.filter((i) => i.safetyLevel === 'caution').length;
  const harmfulCount = product.ingredients.filter((i) => i.safetyLevel === 'harmful').length;
  const uncertainCount = product.ingredients.filter((i) => i.safetyLevel === 'unverified').length;

  const protein = getMetric('protein');
  const fiber = getMetric('fiber');
  const sugar = getMetric('sugar');
  const sodium = getMetric('sodium');
  const satFat = getMetric('saturatedFat');

  if (protein && !protein.missingOnPack) {
    if (protein.value >= (category === 'supplements' ? 15 : 5)) {
      strengths.push({
        id: 'protein-high',
        titleKey: 'suite.nutrition.strengthProtein',
        detail: `${protein.value} ${protein.unit}`,
      });
    }
  } else if (category === 'food') {
    missingNotes.push('Protein');
  }

  if (fiber && !fiber.missingOnPack) {
    if (fiber.value >= 3) {
      strengths.push({
        id: 'fiber-good',
        titleKey: 'suite.nutrition.strengthFiber',
        detail: `${fiber.value} ${fiber.unit}`,
      });
    }
  }

  if (sugar && !sugar.missingOnPack) {
    if (sugar.value <= 2) {
      strengths.push({
        id: 'sugar-low',
        titleKey: 'suite.nutrition.strengthLowSugar',
        detail: `${sugar.value} ${sugar.unit}`,
      });
    } else if (sugar.value >= 10) {
      concerns.push({
        id: 'sugar-high',
        titleKey: 'suite.nutrition.concernHighSugar',
        detail: `${sugar.value} ${sugar.unit}`,
      });
    } else if (sugar.value >= 5) {
      concerns.push({
        id: 'sugar-mod',
        titleKey: 'suite.nutrition.concernModSugar',
        detail: `${sugar.value} ${sugar.unit}`,
      });
    }
  } else {
    missingNotes.push('Sugar');
  }

  if (sodium && !sodium.missingOnPack) {
    if (sodium.value <= 140) {
      strengths.push({
        id: 'sodium-low',
        titleKey: 'suite.nutrition.strengthLowSodium',
        detail: `${sodium.value} ${sodium.unit}`,
      });
    } else if (sodium.value >= 400) {
      concerns.push({
        id: 'sodium-high',
        titleKey: 'suite.nutrition.concernHighSodium',
        detail: `${sodium.value} ${sodium.unit}`,
      });
    }
  } else if (category === 'food') {
    missingNotes.push('Sodium');
  }

  if (satFat && !satFat.missingOnPack && satFat.value >= 5) {
    concerns.push({
      id: 'satfat-high',
      titleKey: 'suite.nutrition.concernSatFat',
      detail: `${satFat.value} ${satFat.unit}`,
    });
  }

  const hiddenSugars = detectHiddenSugars(product.rawIngredientsText || '', product.ingredients);
  if (hiddenSugars.length > 0) {
    concerns.push({
      id: 'hidden-sugars',
      titleKey: 'suite.nutrition.concernHiddenSugar',
      detail: hiddenSugars.map((h) => h.alias).join(', '),
    });
  }

  if (category === 'supplements') {
    const facts =
      product.supplementFacts ||
      buildSupplementFacts({
        ingredients: product.ingredients,
        rawText: product.rawIngredientsText,
        servingSize: product.servingSize,
        nutrition: product.nutrition,
      });

    if (typeof facts.caffeineMgPerServing === 'number') {
      if (facts.caffeineMgPerServing === 0) {
        strengths.push({
          id: 'caffeine-free',
          titleKey: 'suite.nutrition.strengthCaffeineFree',
          detail: '0 mg / serving',
        });
      } else if (facts.caffeineMgPerServing >= 150) {
        concerns.push({
          id: 'caffeine-high',
          titleKey: 'suite.nutrition.concernCaffeine',
          detail: `${facts.caffeineMgPerServing} mg / serving`,
        });
      }
    } else {
      missingNotes.push('Caffeine (mg/serving)');
    }

    if (typeof facts.addedSugarGPerServing === 'number') {
      if (facts.addedSugarGPerServing === 0) {
        strengths.push({
          id: 'added-sugar-zero',
          titleKey: 'suite.nutrition.strengthNoAddedSugar',
          detail: '0 g / serving',
        });
      } else if (facts.addedSugarGPerServing >= 4) {
        concerns.push({
          id: 'added-sugar-high',
          titleKey: 'suite.nutrition.concernAddedSugar',
          detail: `${facts.addedSugarGPerServing} g / serving`,
        });
      }
    }

    if (facts.artificialSweeteners.length > 0) {
      concerns.push({
        id: 'art-sweeteners',
        titleKey: 'suite.nutrition.concernSweeteners',
        detail: facts.artificialSweeteners.join(', '),
      });
    } else if (facts.sweetenersDetected.length === 0) {
      strengths.push({
        id: 'no-sweeteners',
        titleKey: 'suite.nutrition.strengthNoSweeteners',
        detail: '0 detected',
      });
    }
  }

  if (harmfulCount === 0 && cautionCount <= 1 && safeCount > 0) {
    strengths.push({
      id: 'clean-list',
      titleKey: 'suite.nutrition.strengthSimpleList',
      detail: `${safeCount} safe`,
    });
  }
  if (harmfulCount > 0) {
    concerns.push({
      id: 'harmful-additives',
      titleKey: 'suite.nutrition.concernFlaggedItems',
      detail: `${harmfulCount} flagged`,
    });
  }
  if (uncertainCount > 0) {
    missingNotes.push(`${uncertainCount} uncertain ingredient(s) not matched in local list`);
  }

  return {
    applicable: true,
    category,
    strengths,
    concerns,
    missingNotes,
    disclaimerKey:
      category === 'supplements'
        ? 'suite.nutrition.disclaimerSupplement'
        : 'suite.nutrition.disclaimerFood',
  };
}

// ---------- 2. AI RECOMMENDATIONS (Criteria only — zero invented products!) ----------

export interface CategoryCriteriaRecommendation {
  category: ProductCategory;
  lookFor: string[];
  avoid: string[];
  profileNotes: string[];
}

export function getSameCategoryCriteriaRecommendations(
  product: ProductAnalysis,
  profile: UserProfilePreferences
): CategoryCriteriaRecommendation {
  const category: ProductCategory = product.productCategory ?? 'food';
  const lookFor: string[] = [];
  const avoid: string[] = [];
  const profileNotes: string[] = [];

  if (category === 'food') {
    lookFor.push('Short ingredient lists with whole foods listed first.');
    lookFor.push('Lower added sugar (check for hidden names like maltodextrin or dextrose).');
    lookFor.push('Lower sodium per 100 g and higher dietary fibre when comparing packs.');
    lookFor.push('Clear FSSAI INS labeling instead of vague flavouring blends.');

    const hasHarmful = product.ingredients.some((i) => i.safetyLevel === 'harmful');
    if (hasHarmful) {
      avoid.push('Artificial dyes (e.g., INS 102, 110, 129) or flagged antioxidants (e.g., INS 319).');
    }
    const sugarMetric = product.nutrition.find((n) => n.key === 'sugar');
    if (sugarMetric && !sugarMetric.missingOnPack && sugarMetric.value > 5) {
      avoid.push('High added sugar or syrups listed in the first three ingredients.');
    }
    const sodiumMetric = product.nutrition.find((n) => n.key === 'sodium');
    if (sodiumMetric && !sodiumMetric.missingOnPack && sodiumMetric.value > 350) {
      avoid.push('High sodium per serving or excessive flavour enhancers (INS 627/631/635).');
    }

    if (profile.allergies.length > 0) {
      avoid.push(`Ingredients containing your saved allergies: ${profile.allergies.join(', ')}.`);
      profileNotes.push(`Filtered for allergies: ${profile.allergies.join(', ')}`);
    }
    if (profile.diets.length > 0) {
      lookFor.push(`Products matching your diet preference(s): ${profile.diets.join(', ')}.`);
      profileNotes.push(`Diet profile: ${profile.diets.join(', ')}`);
    }
    if (profile.healthGoal === 'diabetic' || profile.diets.includes('lowSugar')) {
      lookFor.push('0–2 g added sugar per serving and higher fibre options.');
    }
    if (profile.diets.includes('lowSodium')) {
      lookFor.push('Lower sodium options (check per-100 g value to compare fairly).');
    }
  } else if (category === 'cosmetics') {
    lookFor.push('Fragrance-free / parfum-free formulas if your skin reacts easily.');
    lookFor.push('Mild surfactants instead of harsh sulfates (SLS) in cleansers.');
    lookFor.push('Paraben-free preservative systems clearly listed on the INCI panel.');
    lookFor.push('Simple hydrating bases like glycerin, panthenol, or ceramides if barrier-focused.');

    avoid.push('Parabens if you prefer paraben-free products.');
    avoid.push('Harsh sulfates (Sodium Lauryl Sulfate) and unnecessary synthetic dyes.');
    avoid.push('Added Parfum/Fragrance and common fragrance allergens (e.g., limonene, linalool) if sensitive.');

    const skinType: SkinTypeKey = profile.skinType || 'normal';
    if (skinType !== 'normal') {
      profileNotes.push(`Skin type saved: ${skinType}`);
      if (skinType === 'sensitive') {
        lookFor.push('Minimal INCI lists and patch-test before full use.');
      } else if (skinType === 'oily' || skinType === 'acneProne') {
        lookFor.push('Lightweight, non-heavy oil textures labelled for oily/acne-prone skin.');
      } else if (skinType === 'dry') {
        lookFor.push('Humectants and emollients rather than high drying-alcohol formulas.');
      }
    }
    const cosAllergies = profile.cosmeticAllergies || [];
    if (cosAllergies.length > 0) {
      avoid.push(`Your saved cosmetic sensitivities: ${cosAllergies.join(', ')}.`);
      profileNotes.push(`Cosmetic sensitivities: ${cosAllergies.join(', ')}`);
    }
  } else {
    lookFor.push('Clear per-serving amounts printed for caffeine, added sugar, and protein.');
    lookFor.push('0 g or minimal added sugar when comparing similar supplements.');
    lookFor.push('Unflavored or transparently sweetened labels without vague proprietary blends.');
    lookFor.push('Full ingredient declaration — verify exact serving info on the physical pack.');

    avoid.push('Unquantified stimulant or proprietary blends where amounts are not listed.');
    avoid.push('Artificial colors (e.g., INS 129) or unnecessary added sugars.');
    avoid.push('Multiple artificial sweeteners if you prefer unsweetened formulas.');

    if (profile.allergies.length > 0) {
      avoid.push(`Dairy, soy, or other allergens matching your profile: ${profile.allergies.join(', ')}.`);
      profileNotes.push(`Filtered for allergies: ${profile.allergies.join(', ')}`);
    }
    if (profile.diets.length > 0) {
      lookFor.push(`Supplement labels matching your diet: ${profile.diets.join(', ')}.`);
      profileNotes.push(`Diet profile: ${profile.diets.join(', ')}`);
    }
  }

  return {
    category,
    lookFor,
    avoid,
    profileNotes,
  };
}

// ---------- 3. INGREDIENT LIBRARY (All 3 real JSON databases) ----------

export interface LibraryIngredientItem {
  id: string;
  name: string;
  code: string;
  category: ProductCategory;
  group: string;
  safetyLevel: SafetyLevel;
  purpose: string;
  concern: string;
  aliases: string[];
  allergen: boolean;
  source: string;
  verified: boolean;
}

interface RawFssaiEntry {
  name: string;
  alternativeNames?: string[];
  insNumber?: string;
  insCode?: string;
  category?: string;
  purpose?: string;
  safetyLevel?: 'safe' | 'caution' | 'harmful';
  warnings?: string;
  source?: string;
  note?: string;
}

let cachedLibrary: LibraryIngredientItem[] | null = null;

export function loadUnifiedIngredientLibrary(): LibraryIngredientItem[] {
  if (cachedLibrary) return cachedLibrary;

  const foodItems: LibraryIngredientItem[] = (fssaiRaw as RawFssaiEntry[]).map((e, i) => ({
    id: `food-${i}`,
    name: e.name,
    code: e.insNumber || e.insCode || '',
    category: 'food',
    group: e.category || 'Food Additive',
    safetyLevel: e.safetyLevel || 'safe',
    purpose: e.purpose || e.note || '',
    concern: e.warnings || e.note || '',
    aliases: e.alternativeNames || [],
    allergen: false,
    source: e.source || 'FSSAI INS reference (Food only)',
    verified: Boolean(e.source),
  }));

  const cosmeticItems: LibraryIngredientItem[] = (cosmeticsRaw as CosmeticIngredientEntry[]).map(
    (e, i) => ({
      id: `cos-${i}`,
      name: e.name,
      code: e.inciCode || '',
      category: 'cosmetics',
      group: e.category || 'Cosmetic INCI',
      safetyLevel: e.safetyLevel || 'safe',
      purpose: e.purpose || e.note || '',
      concern: e.concern || e.warnings || '',
      aliases: e.aliases || e.alternativeNames || [],
      allergen: Boolean(e.allergen),
      source: e.sourceUrl || e.source || '',
      verified: Boolean(e.verified),
    })
  );

  const supplementItems: LibraryIngredientItem[] = (
    supplementsRaw as SupplementIngredientEntry[]
  ).map((e, i) => ({
    id: `sup-${i}`,
    name: e.name,
    code: e.code || '',
    category: 'supplements',
    group: e.category || 'Supplement',
    safetyLevel: e.safetyLevel || 'safe',
    purpose: e.purpose || e.note || '',
    concern: e.concern || e.warnings || '',
    aliases: e.aliases || e.alternativeNames || [],
    allergen: Boolean(e.allergen),
    source: e.sourceUrl || e.source || '',
    verified: Boolean(e.verified),
  }));

  cachedLibrary = [...foodItems, ...cosmeticItems, ...supplementItems];
  return cachedLibrary;
}

export function filterIngredientLibrary(
  items: LibraryIngredientItem[],
  query: string,
  category: 'all' | ProductCategory = 'all',
  safety: 'all' | SafetyLevel = 'all'
): LibraryIngredientItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (safety !== 'all' && item.safetyLevel !== safety) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      item.purpose.toLowerCase().includes(q) ||
      item.concern.toLowerCase().includes(q) ||
      item.aliases.some((a) => a.toLowerCase().includes(q))
    );
  });
}

// ---------- 5. CLAIM CHECKER (Never says "Claim is true"!) ----------

export type ClaimCheckVerdict = 'conflict' | 'no_conflict' | 'insufficient_data';

export interface ClaimCheckResult {
  claim: string;
  verdict: ClaimCheckVerdict;
  conflictingIngredients: string[];
  message: string;
}

const CLAIM_RULES: Array<{
  pattern: RegExp;
  label: string;
  conflictTerms: RegExp[];
}> = [
  {
    pattern: /no\s+added\s+sugar|zero\s+sugar|sugar[\s-]*free|unsweetened/i,
    label: 'No Added Sugar / Sugar Free',
    conflictTerms: [
      /\bsugar\b/i,
      /\bsucrose\b/i,
      /\bdextrose\b/i,
      /\bmaltodextrin\b/i,
      /\bglucose\b/i,
      /\bfructose\b/i,
      /\binvert\s+(?:sugar|syrup)\b/i,
      /\bcorn\s+syrup\b/i,
      /\bhfcs\b/i,
      /\bhoney\b/i,
      /\bjaggery\b/i,
      /\bcane\s+juice\b/i,
      /\bmolasses\b/i,
      /\brice\s+syrup\b/i,
      /\bdate\s+syrup\b/i,
      /\bmaltose\b/i,
      /\bagave\b/i,
      /\bsucralose\b/i,
    ],
  },
  {
    pattern: /paraben[\s-]*free|no\s+parabens?/i,
    label: 'Paraben Free',
    conflictTerms: [/paraben/i, /\bmethylparaben\b/i, /\bpropylparaben\b/i, /\bbutylparaben\b/i, /\bethylparaben\b/i],
  },
  {
    pattern: /sulfate[\s-]*free|sulphate[\s-]*free|sls[\s-]*free|no\s+sulfates?/i,
    label: 'Sulfate Free',
    conflictTerms: [/\bsodium\s+lauryl\s+sulfate\b/i, /\bsodium\s+laureth\s+sulfate\b/i, /\bsls\b/i, /\bsles\b/i, /\bammonium\s+lauryl\s+sulfate\b/i],
  },
  {
    pattern: /fragrance[\s-]*free|unscented|no\s+fragrance|parfum[\s-]*free/i,
    label: 'Fragrance Free',
    conflictTerms: [/\bparfum\b/i, /\bfragrance\b/i, /\bperfume\b/i, /\blimonene\b/i, /\blinalool\b/i, /\bcitronellol\b/i, /\bgeraniol\b/i, /\beugenol\b/i],
  },
  {
    pattern: /caffeine[\s-]*free|no\s+caffeine/i,
    label: 'Caffeine Free',
    conflictTerms: [/\bcaffeine\b/i, /\bguarana\b/i, /\byerba\s+mate\b/i, /\bkola\s+nut\b/i, /\bgreen\s+tea\s+extract\b/i],
  },
  {
    pattern: /no\s+artificial\s+sweetener|artificial[\s-]*sweetener[\s-]*free/i,
    label: 'No Artificial Sweeteners',
    conflictTerms: [/\bsucralose\b/i, /\baspartame\b/i, /\bacesulfame\b/i, /\bsaccharin\b/i, /\bneotame\b/i, /\bins\s*95[01245]\b/i, /\bins\s*961\b/i],
  },
  {
    pattern: /no\s+artificial\s+colou?r|dye[\s-]*free|no\s+added\s+colou?r/i,
    label: 'No Artificial Colors',
    conflictTerms: [/\btartrazine\b/i, /\bsunset\s+yellow\b/i, /\ballura\s+red\b/i, /\bponceau\b/i, /\bcarmoisine\b/i, /\bins\s*102\b/i, /\bins\s*110\b/i, /\bins\s*122\b/i, /\bins\s*124\b/i, /\bins\s*129\b/i, /\bci\s*19140\b/i, /\bci\s*15985\b/i, /\bci\s*42090\b/i],
  },
  {
    pattern: /no\s+msg|msg[\s-]*free/i,
    label: 'No MSG',
    conflictTerms: [/\bmonosodium\s+glutamate\b/i, /\bmsg\b/i, /\bins\s*621\b/i, /\bins\s*627\b/i, /\bins\s*631\b/i, /\bins\s*635\b/i, /\byeast\s+extract\b/i],
  },
  {
    pattern: /no\s+palm\s+oil|palm[\s-]*oil[\s-]*free/i,
    label: 'No Palm Oil',
    conflictTerms: [/\bpalm\s*oil\b/i, /\bpalmolein\b/i, /\bpalm\s+fat\b/i, /\bpalm\s+kernel\b/i],
  },
  {
    pattern: /preservative[\s-]*free|no\s+preservatives?/i,
    label: 'Preservative Free',
    conflictTerms: [/\bsodium\s+benzoate\b/i, /\bpotassium\s+sorbate\b/i, /\bins\s*211\b/i, /\bins\s*202\b/i, /\bins\s*223\b/i, /paraben/i, /\bphenoxyethanol\b/i, /\bdmdm\s+hydantoin\b/i],
  },
];

export function checkClaimsAgainstIngredients(
  claims: string[],
  ingredientsText: string
): ClaimCheckResult[] {
  const cleanClaims = claims.map((c) => c.trim()).filter(Boolean);
  const rawTokens = ingredientsText
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (cleanClaims.length === 0) return [];

  if (rawTokens.length === 0) {
    return cleanClaims.map((claim) => ({
      claim,
      verdict: 'insufficient_data',
      conflictingIngredients: [],
      message: 'Add an ingredient list to check this claim.',
    }));
  }

  return cleanClaims.map((claim) => {
    const rule = CLAIM_RULES.find((r) => r.pattern.test(claim));
    if (!rule) {
      return {
        claim,
        verdict: 'no_conflict',
        conflictingIngredients: [],
        message: 'No conflict found in the list',
      };
    }

    const conflicts: string[] = [];
    for (const token of rawTokens) {
      if (rule.conflictTerms.some((rx) => rx.test(token))) {
        if (!conflicts.includes(token)) {
          conflicts.push(token);
        }
      }
    }

    if (conflicts.length > 0) {
      return {
        claim,
        verdict: 'conflict',
        conflictingIngredients: conflicts,
        message: `Conflict found: ${conflicts.join(', ')}`,
      };
    }

    return {
      claim,
      verdict: 'no_conflict',
      conflictingIngredients: [],
      message: 'No conflict found in the list',
    };
  });
}

// ---------- 6. FAMILY PROFILES IMPACT CHECK ----------

export interface MemberScanImpact {
  memberId: string;
  memberName: string;
  role: FamilyMemberProfile['role'];
  status: 'affected' | 'caution' | 'clear';
  reasons: string[];
}

export function evaluateProductForFamilyMembers(
  product: ProductAnalysis,
  members: FamilyMemberProfile[]
): MemberScanImpact[] {
  const category: ProductCategory = product.productCategory ?? 'food';

  return members.map((member) => {
    const reasons: string[] = [];
    let status: MemberScanImpact['status'] = 'clear';

    const memberProfile: UserProfilePreferences = {
      allergies: member.allergies as AllergenKey[],
      diets: member.diets as DietPreferenceKey[],
      healthGoal: (member.healthGoal || 'balanced') as HealthGoalMode,
      skinType: member.skinType || 'normal',
      cosmeticAllergies: member.cosmeticAllergies || [],
      updatedAt: '',
    };

    if (category === 'cosmetics') {
      const cosFlags = buildCosmeticFlagSummary(product.ingredients, {
        skinType: memberProfile.skinType,
        cosmeticAllergies: memberProfile.cosmeticAllergies,
      });
      if (cosFlags.allergyConflicts.length > 0) {
        status = 'affected';
        for (const c of cosFlags.allergyConflicts) {
          reasons.push(`Sensitivity: ${c.allergy} (${c.matchedIngredients.join(', ')})`);
        }
      }
      if (cosFlags.skinTypeWarnings.length > 0) {
        if (status === 'clear') status = 'caution';
        reasons.push(
          `Skin type (${memberProfile.skinType}): ${cosFlags.skinTypeWarnings
            .map((w) => w.ingredient)
            .slice(0, 3)
            .join(', ')}`
        );
      }
    } else {
      const alerts = detectAllergenAlerts(product, memberProfile);
      const allergyAlerts = alerts.filter((a) => a.type === 'allergy');
      const dietAlerts = alerts.filter((a) => a.type === 'diet');

      if (allergyAlerts.length > 0) {
        status = 'affected';
        for (const a of allergyAlerts) {
          reasons.push(`Allergy: ${a.key}`);
        }
      }
      if (dietAlerts.length > 0) {
        if (status === 'clear') status = 'caution';
        for (const d of dietAlerts) {
          reasons.push(`Diet: ${d.key}`);
        }
      }

      if (category === 'supplements') {
        const facts =
          product.supplementFacts ||
          buildSupplementFacts({
            ingredients: product.ingredients,
            rawText: product.rawIngredientsText,
            servingSize: product.servingSize,
            nutrition: product.nutrition,
          });
        if (
          member.role === 'child' &&
          typeof facts.caffeineMgPerServing === 'number' &&
          facts.caffeineMgPerServing > 0
        ) {
          status = 'affected';
          reasons.push(`Contains caffeine (${facts.caffeineMgPerServing} mg/serving)`);
        }
        if (
          (member.role === 'diabetic' || member.diets.includes('lowSugar')) &&
          typeof facts.addedSugarGPerServing === 'number' &&
          facts.addedSugarGPerServing > 2
        ) {
          if (status === 'clear') status = 'caution';
          reasons.push(`Added sugar: ${facts.addedSugarGPerServing} g/serving`);
        }
      } else {
        const sugarMetric = product.nutrition.find((n) => n.key === 'sugar');
        const sodiumMetric = product.nutrition.find((n) => n.key === 'sodium');
        if (
          (member.role === 'diabetic' || member.diets.includes('lowSugar')) &&
          sugarMetric &&
          !sugarMetric.missingOnPack &&
          sugarMetric.value >= 8
        ) {
          if (status === 'clear') status = 'caution';
          reasons.push(`High sugar: ${sugarMetric.value} ${sugarMetric.unit}`);
        }
        if (
          member.diets.includes('lowSodium') &&
          sodiumMetric &&
          !sodiumMetric.missingOnPack &&
          sodiumMetric.value >= 350
        ) {
          if (status === 'clear') status = 'caution';
          reasons.push(`High sodium: ${sodiumMetric.value} ${sodiumMetric.unit}`);
        }
      }
    }

    return {
      memberId: member.id,
      memberName: member.name,
      role: member.role,
      status,
      reasons,
    };
  });
}

// ---------- 7. WHATSAPP SHARE SUMMARY ----------

export function buildWhatsAppShareText(
  product: ProductAnalysis,
  score: number,
  options: { affectedMembers?: string[] } = {}
): string {
  const category: ProductCategory = product.productCategory ?? 'food';
  const catLabel =
    category === 'cosmetics'
      ? 'Cosmetics'
      : category === 'supplements'
        ? 'Supplements'
        : 'Food';

  const safeCount = product.ingredients.filter((i) => i.safetyLevel === 'safe').length;
  const cautionCount = product.ingredients.filter((i) => i.safetyLevel === 'caution').length;
  const harmfulCount = product.ingredients.filter((i) => i.safetyLevel === 'harmful').length;
  const uncertainCount = product.ingredients.filter((i) => i.safetyLevel === 'unverified').length;

  const lines = [
    `*LabelSense Report* (${catLabel})`,
    `${product.name} — ${product.brand}`,
    `Estimate score: *${score}/100*`,
    `Ingredients: ${safeCount} Safe · ${cautionCount} Caution · ${harmfulCount} Harmful${uncertainCount > 0 ? ` · ${uncertainCount} Uncertain` : ''}`,
  ];

  if (options.affectedMembers && options.affectedMembers.length > 0) {
    lines.push(`Family watch: ${options.affectedMembers.join(', ')}`);
  }

  if (category === 'supplements') {
    lines.push('Note: Informational label reading only — no medical or dosage advice.');
  } else if (category === 'cosmetics') {
    lines.push('Note: Informational only — not dermatological advice.');
  } else {
    lines.push('Note: Informational estimate — not medical advice.');
  }

  return lines.join('\n');
}

export function buildWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
