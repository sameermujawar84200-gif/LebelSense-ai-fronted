import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeProductNutrition,
  buildWhatsAppShareText,
  buildWhatsAppUrl,
  checkClaimsAgainstIngredients,
  evaluateProductForFamilyMembers,
  filterIngredientLibrary,
  getSameCategoryCriteriaRecommendations,
  loadUnifiedIngredientLibrary,
} from './claimVerification';
import type {
  FamilyMemberProfile,
  ProductAnalysis,
  UserProfilePreferences,
} from '../types/ingredient';

function makeProduct(overrides: Partial<ProductAnalysis> = {}): ProductAnalysis {
  return {
    id: 'test-1',
    name: 'Sample Oat Bar',
    brand: 'TestCo',
    category: 'Snack Bar',
    servingSize: '40 g',
    imageUrl: '',
    healthScore: 68,
    fssaiLicense: '12345678901234',
    scannedAt: '2026-01-01T00:00:00.000Z',
    isVegetarian: true,
    isVegan: false,
    isJainFriendly: true,
    allergensPresent: [],
    summary: 'Test summary',
    ingredients: [
      {
        id: 'i1',
        name: 'Oats',
        role: 'Whole grain',
        safetyLevel: 'safe',
        explanation: 'Whole grain',
      },
      {
        id: 'i2',
        name: 'Maltodextrin',
        role: 'Bulking agent',
        safetyLevel: 'caution',
        explanation: 'Rapidly digested carb',
      },
    ],
    nutrition: [
      { key: 'protein', label: 'Protein', value: 7, unit: 'g', dailyLimit: 50, status: 'safe' },
      { key: 'fiber', label: 'Fiber', value: 4, unit: 'g', dailyLimit: 28, status: 'safe' },
      { key: 'sugar', label: 'Sugar', value: 12, unit: 'g', dailyLimit: 25, status: 'harmful' },
      { key: 'sodium', label: 'Sodium', value: 120, unit: 'mg', dailyLimit: 2000, status: 'safe' },
    ],
    productCategory: 'food',
    rawIngredientsText: 'Oats, Maltodextrin, Salt',
    ...overrides,
  };
}

test('analyzeProductNutrition highlights food strengths, concerns, and hidden sugars', () => {
  const insight = analyzeProductNutrition(makeProduct());
  assert.equal(insight.applicable, true);
  assert.ok(insight.strengths.some((s) => s.id === 'protein-high'));
  assert.ok(insight.strengths.some((s) => s.id === 'fiber-good'));
  assert.ok(insight.strengths.some((s) => s.id === 'sodium-low'));
  assert.ok(insight.concerns.some((c) => c.id === 'sugar-high'));
  assert.ok(insight.concerns.some((c) => c.id === 'hidden-sugars'));
  assert.equal(insight.disclaimerKey, 'suite.nutrition.disclaimerFood');
});

test('analyzeProductNutrition marks cosmetics as not applicable', () => {
  const insight = analyzeProductNutrition(
    makeProduct({ productCategory: 'cosmetics', nutrition: [] })
  );
  assert.equal(insight.applicable, false);
  assert.equal(insight.disclaimerKey, 'suite.nutrition.cosmeticsNotApplicable');
});

test('analyzeProductNutrition covers supplement caffeine, added sugar, and artificial sweeteners', () => {
  const insight = analyzeProductNutrition(
    makeProduct({
      productCategory: 'supplements',
      nutrition: [],
      supplementFacts: {
        servingSize: '1 scoop (10 g)',
        caffeineMgPerServing: 200,
        addedSugarGPerServing: 5,
        sweetenersDetected: ['Sucralose'],
        artificialSweeteners: ['Sucralose'],
        naturalSweeteners: [],
        missingFields: [],
        disclaimer: 'No medical or dosage advice.',
      },
    })
  );
  assert.equal(insight.applicable, true);
  assert.ok(insight.concerns.some((c) => c.id === 'caffeine-high'));
  assert.ok(insight.concerns.some((c) => c.id === 'added-sugar-high'));
  assert.ok(insight.concerns.some((c) => c.id === 'art-sweeteners'));
  assert.equal(insight.disclaimerKey, 'suite.nutrition.disclaimerSupplement');
});

test('getSameCategoryCriteriaRecommendations returns criteria without invented products', () => {
  const profile: UserProfilePreferences = {
    allergies: ['peanuts'],
    diets: ['vegan', 'lowSugar'],
    healthGoal: 'diabetic',
    skinType: 'sensitive',
    cosmeticAllergies: ['fragrance'],
    updatedAt: '',
  };

  const foodRec = getSameCategoryCriteriaRecommendations(makeProduct({ productCategory: 'food' }), profile);
  assert.equal(foodRec.category, 'food');
  assert.ok(foodRec.avoid.some((x) => x.toLowerCase().includes('peanuts')));
  assert.ok(foodRec.lookFor.some((x) => x.toLowerCase().includes('vegan')));

  const cosRec = getSameCategoryCriteriaRecommendations(
    makeProduct({ productCategory: 'cosmetics' }),
    profile
  );
  assert.equal(cosRec.category, 'cosmetics');
  assert.ok(cosRec.avoid.some((x) => x.toLowerCase().includes('fragrance')));
  assert.ok(cosRec.lookFor.some((x) => x.toLowerCase().includes('patch-test')));
});

test('loadUnifiedIngredientLibrary combines all 3 local DBs (502 total entries)', () => {
  const lib = loadUnifiedIngredientLibrary();
  const food = filterIngredientLibrary(lib, '', 'food');
  const cosmetics = filterIngredientLibrary(lib, '', 'cosmetics');
  const supplements = filterIngredientLibrary(lib, '', 'supplements');

  assert.equal(food.length, 202);
  assert.equal(cosmetics.length, 150);
  assert.equal(supplements.length, 150);
  assert.equal(lib.length, 502);

  assert.ok(cosmetics.every((item) => item.verified === false && item.source === ''));
  assert.ok(supplements.every((item) => item.verified === false && item.source === ''));

  const parabenHits = filterIngredientLibrary(lib, 'methylparaben', 'cosmetics');
  assert.ok(parabenHits.length >= 1);
});

test('checkClaimsAgainstIngredients detects conflicts and never says Claim is true', () => {
  const conflicts = checkClaimsAgainstIngredients(
    ['No Added Sugar', 'Paraben Free', 'Sulfate Free'],
    'Water, Maltodextrin, Methylparaben, Glycerin'
  );
  assert.equal(conflicts.length, 3);
  assert.equal(conflicts[0].verdict, 'conflict');
  assert.deepEqual(conflicts[0].conflictingIngredients, ['Maltodextrin']);
  assert.equal(conflicts[1].verdict, 'conflict');
  assert.deepEqual(conflicts[1].conflictingIngredients, ['Methylparaben']);
  assert.equal(conflicts[2].verdict, 'no_conflict');
  assert.equal(conflicts[2].message, 'No conflict found in the list');
  assert.ok(!/claim is true/i.test(conflicts[2].message));

  const emptyList = checkClaimsAgainstIngredients(['No Added Sugar'], '');
  assert.equal(emptyList[0].verdict, 'insufficient_data');
});

test('evaluateProductForFamilyMembers checks food allergies, child caffeine, diabetic sugar, and cosmetic sensitivity', () => {
  const members: FamilyMemberProfile[] = [
    {
      id: 'm1',
      name: 'Child',
      role: 'child',
      allergies: ['peanuts'],
      diets: ['vegetarian'],
      healthGoal: 'kids',
      skinType: 'sensitive',
      cosmeticAllergies: ['fragrance'],
    },
    {
      id: 'm2',
      name: 'Diabetic',
      role: 'diabetic',
      allergies: [],
      diets: ['lowSugar'],
      healthGoal: 'diabetic',
      skinType: 'normal',
      cosmeticAllergies: [],
    },
  ];

  const supImpact = evaluateProductForFamilyMembers(
    makeProduct({
      productCategory: 'supplements',
      ingredients: [
        { id: 's1', name: 'Peanut Protein', role: 'Protein', safetyLevel: 'safe', explanation: '', allergenTags: ['peanuts'] },
      ],
      supplementFacts: {
        caffeineMgPerServing: 180,
        addedSugarGPerServing: 6,
        sweetenersDetected: [],
        artificialSweeteners: [],
        naturalSweeteners: [],
        missingFields: [],
        disclaimer: '',
      },
    }),
    members
  );

  assert.equal(supImpact[0].status, 'affected');
  assert.ok(supImpact[0].reasons.some((r) => r.toLowerCase().includes('caffeine')));
  assert.equal(supImpact[1].status, 'caution');
  assert.ok(supImpact[1].reasons.some((r) => r.toLowerCase().includes('sugar')));

  const cosImpact = evaluateProductForFamilyMembers(
    makeProduct({
      productCategory: 'cosmetics',
      ingredients: [
        { id: 'c1', name: 'Parfum', role: 'Fragrance', safetyLevel: 'caution', explanation: 'Added fragrance' },
      ],
    }),
    members
  );
  assert.equal(cosImpact[0].status, 'affected');
  assert.equal(cosImpact[1].status, 'clear');
});

test('buildWhatsAppShareText and buildWhatsAppUrl format safely', () => {
  const text = buildWhatsAppShareText(makeProduct({ name: 'Berry Bar', brand: 'PureCo' }), 74, {
    affectedMembers: ['Child'],
  });
  assert.ok(text.includes('Berry Bar'));
  assert.ok(text.includes('74/100'));
  assert.ok(text.includes('Child'));
  const url = buildWhatsAppUrl(text);
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.ok(url.includes(encodeURIComponent('Berry Bar')));
});
