import assert from 'node:assert/strict';
import test from 'node:test';
import { MOCK_PRODUCTS } from '../data/mockProducts.ts';
import {
  buildPlainLanguageVerdict,
  buildSimulatedProduct,
  clampPortionMultiplier,
  getNutriGrade,
  simulateNutrientsForPortion,
} from './portionSimulator.ts';
import { scoreProductByCategory } from './categoryScoring.ts';

test('getNutriGrade maps scores to exact A-E grades and labels', () => {
  assert.equal(getNutriGrade(95).letter, 'A');
  assert.equal(getNutriGrade(80).label, 'Excellent');
  assert.equal(getNutriGrade(72).letter, 'B');
  assert.equal(getNutriGrade(65).label, 'Good');
  assert.equal(getNutriGrade(58).letter, 'C');
  assert.equal(getNutriGrade(50).label, 'Moderate');
  assert.equal(getNutriGrade(38).letter, 'D');
  assert.equal(getNutriGrade(30).label, 'Limit');
  assert.equal(getNutriGrade(18).letter, 'E');
  assert.equal(getNutriGrade(0).label, 'Avoid');
  assert.equal(getNutriGrade(140).letter, 'A');
  assert.equal(getNutriGrade(-10).letter, 'E');
});

test('clampPortionMultiplier enforces safe slider bounds', () => {
  assert.equal(clampPortionMultiplier(0), 0.25);
  assert.equal(clampPortionMultiplier(1), 1);
  assert.equal(clampPortionMultiplier(2), 2);
  assert.equal(clampPortionMultiplier(5), 3);
  assert.equal(clampPortionMultiplier(Number.NaN), 1);
});

test('simulateNutrientsForPortion scales nutrients and daily-limit percentages linearly', () => {
  const biscuits = MOCK_PRODUCTS[0];
  const base = simulateNutrientsForPortion(biscuits, 1);
  const doubled = simulateNutrientsForPortion(biscuits, 2);
  const halved = simulateNutrientsForPortion(biscuits, 0.5);

  const baseSugar = base.rows.find((r) => r.key === 'sugar');
  const doubledSugar = doubled.rows.find((r) => r.key === 'sugar');
  const halvedSugar = halved.rows.find((r) => r.key === 'sugar');

  assert.ok(baseSugar && doubledSugar && halvedSugar);
  assert.ok(!baseSugar.missingOnPack && baseSugar.scaledValue !== null);
  assert.equal(doubledSugar.scaledValue, Number((baseSugar.scaledValue! * 2).toFixed(1)));
  assert.equal(halvedSugar.scaledValue, Number((baseSugar.scaledValue! * 0.5).toFixed(1)));
  assert.ok(doubledSugar.dailyLimitPct >= baseSugar.dailyLimitPct);
  if (base.servingGrams !== null) {
    assert.equal(doubled.scaledGrams, Math.round(base.servingGrams * 2 * 10) / 10);
  }
});

test('buildSimulatedProduct dynamically recalculates health score across servings', () => {
  const biscuits = MOCK_PRODUCTS[0];
  const baseScore = scoreProductByCategory(biscuits, { goal: 'balanced' }).score;
  const doubleScore = scoreProductByCategory(buildSimulatedProduct(biscuits, 2), {
    goal: 'balanced',
  }).score;
  const halfScore = scoreProductByCategory(buildSimulatedProduct(biscuits, 0.5), {
    goal: 'balanced',
  }).score;

  // Doubling a packaged snack with sugar/sodium/saturated fat should never raise the score above half-serving
  assert.ok(
    doubleScore <= halfScore,
    `Expected double (${doubleScore}) <= half (${halfScore})`
  );
  assert.ok(baseScore >= 0 && baseScore <= 100);
});

test('buildPlainLanguageVerdict produces readable single-line guidance', () => {
  const verdict = buildPlainLanguageVerdict(
    58,
    [
      {
        id: 'nut-sugar',
        label: 'Added Sugar (6.7 g)',
        delta: -7,
        reason: 'Exceeds benchmark',
        kind: 'negative',
      },
    ],
    [],
    'food'
  );
  assert.match(verdict, /occasional/i);
  assert.match(verdict, /added sugar/i);

  const cosmeticVerdict = buildPlainLanguageVerdict(88, [], [], 'cosmetics');
  assert.match(cosmeticVerdict, /gentle/i);
});
