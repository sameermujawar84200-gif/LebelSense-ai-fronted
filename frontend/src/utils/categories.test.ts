import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COSMETIC_DEMO_PRODUCTS,
  SUPPLEMENT_DEMO_PRODUCTS,
} from '../data/categoryMockProducts';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis, ProductIngredient } from '../types/ingredient';
import {
  COSMETICS_DATABASE,
  findCosmeticMatchesInText,
  findSupplementMatchesInText,
  matchCosmeticIngredientFuzzy,
  matchSupplementIngredientFuzzy,
  mergeWithCategoryDatabase,
  SUPPLEMENTS_DATABASE,
} from './categoryMatcher';
import {
  buildCosmeticFlagSummary,
  buildSupplementFacts,
  scoreProductByCategory,
  SUPPLEMENTS_DISCLAIMER,
} from './categoryScoring';
import {
  canCompareProducts,
  compareMultipleProducts,
  filterAndSortHistory,
  filterComparableProducts,
} from './productComparison';

test('cosmetics and supplements JSON databases have 150 unique unverified entries each with required fields', () => {
  assert.equal(COSMETICS_DATABASE.length, 150, 'Cosmetics DB must have exactly 150 entries');
  assert.equal(SUPPLEMENTS_DATABASE.length, 150, 'Supplements DB must have exactly 150 entries');

  const cosNames = new Set(COSMETICS_DATABASE.map((i) => i.name.toLowerCase()));
  const supNames = new Set(SUPPLEMENTS_DATABASE.map((i) => i.name.toLowerCase()));
  assert.equal(cosNames.size, 150, 'Cosmetics DB names must be unique');
  assert.equal(supNames.size, 150, 'Supplements DB names must be unique');

  for (const item of [...COSMETICS_DATABASE, ...SUPPLEMENTS_DATABASE]) {
    assert.ok(item.name && typeof item.name === 'string');
    assert.ok(Array.isArray(item.aliases));
    assert.ok(item.purpose && typeof item.purpose === 'string');
    assert.ok(item.concern && typeof item.concern === 'string');
    assert.ok(['low', 'moderate', 'high'].includes(item.riskLevel));
    assert.equal(typeof item.allergen, 'boolean');
    assert.equal(item.sourceUrl, '');
    assert.equal(item.source, '');
    assert.equal(item.verified, false);
    assert.ok(['safe', 'caution', 'harmful'].includes(item.safetyLevel));
  }
});

test('cosmetics exact and fuzzy matcher detects parabens, sulfates, and fragrance', () => {
  const sls = matchCosmeticIngredientFuzzy('Sodium Lauryl Sulfate');
  assert.ok(sls, 'SLS should match');
  assert.ok(sls.entry.flags?.includes('sulfates'));

  const slesTypo = matchCosmeticIngredientFuzzy('Sodium Laureth Sulfat');
  assert.ok(slesTypo, 'Fuzzy SLES typo should match');
  assert.ok(slesTypo.entry.flags?.includes('sulfates'));

  const paraben = matchCosmeticIngredientFuzzy('Methylparaben');
  assert.ok(paraben, 'Methylparaben should match');
  assert.ok(paraben.entry.flags?.includes('parabens'));

  const hits = findCosmeticMatchesInText('Aqua, Glycerin, Parfum, Linalool, Propylparaben');
  assert.ok(hits.length >= 4);
});

test('supplements matcher detects caffeine, added sugar, artificial and natural sweeteners', () => {
  const caf = matchSupplementIngredientFuzzy('Caffeine Anhydrous');
  assert.ok(caf);
  assert.ok(caf.entry.tags?.includes('caffeine'));

  const suc = matchSupplementIngredientFuzzy('Sucralose');
  assert.ok(suc);
  assert.ok(suc.entry.tags?.includes('artificialSweetener'));

  const stevia = matchSupplementIngredientFuzzy('Stevia Leaf Extract');
  assert.ok(stevia);
  assert.ok(stevia.entry.tags?.includes('naturalSweetener'));

  const hits = findSupplementMatchesInText(
    'Whey Protein Isolate, Caffeine Anhydrous, Maltodextrin, Sucralose'
  );
  assert.ok(hits.length >= 3);
});

test('unmatched ingredients are marked uncertain (unverified), never harmful, with 0 score penalty', () => {
  const baseCosmetic: ProductIngredient[] = [
    {
      id: 'c1',
      name: 'Aqua',
      role: 'Solvent',
      safetyLevel: 'safe',
      explanation: 'Water base.',
    },
    {
      id: 'c2',
      name: 'Xyzqwertium Extract',
      role: 'Unknown botanical',
      safetyLevel: 'harmful', // Even if upstream tried to flag it harshly, matcher must downgrade unmatched to unverified
      explanation: 'Unknown item.',
    },
  ];

  const mergedCos = mergeWithCategoryDatabase('cosmetics', baseCosmetic);
  const unknown = mergedCos.find((i) => i.id === 'c2');
  assert.ok(unknown);
  assert.equal(unknown.safetyLevel, 'unverified');
  assert.equal(unknown.fssaiMatched, false);
  assert.equal(unknown.matchMethod, 'unverified');
  assert.match(unknown.sourceTag || '', /Uncertain/i);

  const withoutUnknown = scoreProductByCategory({
    productCategory: 'cosmetics',
    ingredients: [mergedCos[0]],
    nutrition: [],
  });
  const withUnknown = scoreProductByCategory({
    productCategory: 'cosmetics',
    ingredients: mergedCos,
    nutrition: [],
  });

  assert.equal(withUnknown.score, withoutUnknown.score, 'Uncertain item must apply 0 score penalty');
  assert.ok(withUnknown.confidencePenalty > withoutUnknown.confidencePenalty);
  assert.ok(withUnknown.missingInformation.some((m) => /Uncertain/i.test(m)));

  // Supplements unmatched behavior
  const mergedSup = mergeWithCategoryDatabase('supplements', baseCosmetic);
  const supUnknown = mergedSup.find((i) => i.id === 'c2');
  assert.equal(supUnknown?.safetyLevel, 'unverified');
});

test('cosmetics scoring reacts to skin type and saved cosmetic allergies', () => {
  const wash = COSMETIC_DEMO_PRODUCTS[0]; // foaming wash with SLS, parabens, fragrance
  assert.equal(wash.productCategory, 'cosmetics');

  const normalScore = scoreProductByCategory(wash, {
    skinType: 'normal',
    cosmeticAllergies: [],
  });
  const sensitiveAllergicScore = scoreProductByCategory(wash, {
    skinType: 'sensitive',
    cosmeticAllergies: ['fragrance', 'parabens', 'sulfates'],
  });

  assert.ok(
    sensitiveAllergicScore.score < normalScore.score,
    'Sensitive skin + cosmetic allergies should score lower than normal skin'
  );

  const flags = buildCosmeticFlagSummary(wash.ingredients, {
    skinType: 'sensitive',
    cosmeticAllergies: ['fragrance', 'sulfates'],
  });
  assert.equal(flags.hasParabens, true);
  assert.equal(flags.hasSulfates, true);
  assert.equal(flags.hasFragrance, true);
  assert.ok(flags.commonAllergens.length > 0);
  assert.ok(flags.allergyConflicts.length >= 2);
});

test('supplements extract caffeine, added sugar, sweeteners, missing fields, and enforce no-dosage disclaimer', () => {
  const facts = buildSupplementFacts({
    ingredients: [
      { id: 's1', name: 'Caffeine Anhydrous', role: 'Stimulant', safetyLevel: 'caution', explanation: '' },
      { id: 's2', name: 'Sucralose', role: 'Sweetener', safetyLevel: 'caution', explanation: '' },
    ],
    rawText: 'Caffeine Anhydrous 220 mg, Added Sugar 4 g, Sucralose',
    servingSize: '1 scoop (10 g)',
    nutrition: [],
  });

  assert.equal(facts.caffeineMgPerServing, 220);
  assert.equal(facts.addedSugarGPerServing, 4);
  assert.ok(facts.artificialSweeteners.includes('Sucralose'));
  assert.ok(facts.missingFields.length > 0, 'Missing pack fields should be recorded');
  assert.match(facts.disclaimer, /no medical/i);
  assert.match(facts.disclaimer, /dosage advice/i);

  const scored = scoreProductByCategory(SUPPLEMENT_DEMO_PRODUCTS[0]);
  assert.equal(scored.disclaimerNote, SUPPLEMENTS_DISCLAIMER);
});

test('comparison strictly enforces same category and history filter supports categoryFilter', () => {
  const food = MOCK_PRODUCTS[0];
  const cosmetic = COSMETIC_DEMO_PRODUCTS[0];
  const cosmetic2 = COSMETIC_DEMO_PRODUCTS[1];
  const supplement = SUPPLEMENT_DEMO_PRODUCTS[0];

  assert.equal(canCompareProducts([food, cosmetic]), false);
  assert.equal(canCompareProducts([cosmetic, supplement]), false);
  assert.equal(canCompareProducts([cosmetic, cosmetic2]), true);

  const mixedPool: ProductAnalysis[] = [food, cosmetic, cosmetic2, supplement];
  const cosOnly = filterComparableProducts(mixedPool, 'cosmetics');
  assert.equal(cosOnly.length, 2);
  assert.ok(cosOnly.every((p) => p.productCategory === 'cosmetics'));

  const cosComparison = compareMultipleProducts([cosmetic, cosmetic2], {
    allergies: [],
    diets: [],
    skinType: 'sensitive',
    cosmeticAllergies: ['fragrance'],
    updatedAt: new Date().toISOString(),
  });
  assert.equal(cosComparison.recommendedId, cosmetic2.id);

  const filteredHist = filterAndSortHistory(mixedPool, {
    query: '',
    scoreFilter: 'all',
    safetyFilter: 'all',
    dateFilter: 'all',
    favoritesOnly: false,
    categoryFilter: 'supplements',
  });
  assert.equal(filteredHist.length, 1);
  assert.equal(filteredHist[0].id, supplement.id);
});
