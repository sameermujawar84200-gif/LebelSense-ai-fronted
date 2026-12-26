import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findAdditivesInText,
  loadFssaiAdditives,
  lookupFssaiAdditive,
  normalizeAdditiveCode,
  verifyFssaiLicenseNumber,
} from '../data/fssaiAdditives.ts';
import {
  buildAdditiveReferenceContext,
  buildLabelAnalysisPrompt,
  cleanOcrIngredientsText,
} from '../services/geminiAnalyzer.ts';

test('verifyFssaiLicenseNumber handles empty, short, and invalid-prefix inputs', () => {
  const empty = verifyFssaiLicenseNumber('');
  assert.equal(empty.validFormat, false);
  assert.equal(empty.status, 'empty');

  const short = verifyFssaiLicenseNumber('10012022');
  assert.equal(short.validFormat, false);
  assert.equal(short.status, 'invalid_format');
  assert.match(short.message, /14 digits/);

  const badPrefix = verifyFssaiLicenseNumber('30012022000001');
  assert.equal(badPrefix.validFormat, false);
  assert.equal(badPrefix.status, 'invalid_format');
  assert.match(badPrefix.message, /start with 1 .* or 2/);
});

test('verifyFssaiLicenseNumber classifies Central, State, and Basic Registration formats', () => {
  const central = verifyFssaiLicenseNumber('1001 2022 0000 01');
  assert.equal(central.validFormat, true);
  assert.equal(central.normalizedNumber, '10012022000001');
  assert.equal(central.licenseType, 'central');
  assert.equal(central.stateName, 'All India (Central)');
  assert.equal(central.foscosUrl, 'https://foscos.fssai.gov.in/');

  const state = verifyFssaiLicenseNumber('12721000000001');
  assert.equal(state.validFormat, true);
  assert.equal(state.licenseType, 'state');
  assert.equal(state.stateName, 'Maharashtra');

  const reg = verifyFssaiLicenseNumber('21520000000001');
  assert.equal(reg.validFormat, true);
  assert.equal(reg.licenseType, 'registration');
  assert.equal(reg.licenseTypeLabel, 'Basic Registration');
  assert.equal(reg.stateName, 'Mizoram');
});

test('FSSAI additive loader, normalization, lookup, and text matching work accurately', () => {
  const list = loadFssaiAdditives();
  assert.equal(list.length, 202);

  assert.equal(normalizeAdditiveCode('ins 322(i)'), '322I');
  assert.equal(normalizeAdditiveCode('E-330'), '330');

  const sample = list[0];
  const byName = lookupFssaiAdditive(sample.name, list);
  assert.ok(byName);
  assert.equal(byName.name, sample.name);

  if (sample.insNumber) {
    const byIns = lookupFssaiAdditive(sample.insNumber, list);
    assert.ok(byIns);
    assert.equal(byIns.insNumber, sample.insNumber);
  }

  assert.equal(lookupFssaiAdditive('nonexistent-xyz-ingredient', list), null);

  const matched = findAdditivesInText(`Ingredients: Water, ${sample.name}, INS 330`, list);
  assert.ok(matched.length >= 1);
  assert.ok(matched.some((entry) => entry.name === sample.name));
});

test('cleanOcrIngredientsText strips OCR noise and buildLabelAnalysisPrompt includes FSSAI rules for food only', () => {
  const cleaned = cleanOcrIngredientsText('Ingredients:  Sugar • Palm Oil ·  INS 322,,  Salt  ');
  assert.equal(cleaned, 'Sugar, Palm Oil, INS 322, Salt');

  const fakeAdditives = [
    {
      name: 'Tartrazine',
      insNumber: 'INS 102',
      category: 'Colour',
      safetyLevel: 'harmful' as const,
      note: 'Synthetic dye linked to sensitivity.',
    },
  ];

  const context = buildAdditiveReferenceContext(fakeAdditives);
  assert.match(context, /INS 102: Tartrazine \[harmful\]/);
  assert.match(buildAdditiveReferenceContext([]), /No local INS\/FSSAI/);

  const foodPrompt = buildLabelAnalysisPrompt({
    ingredientsText: 'Ingredients: Wheat flour • INS 102',
    productName: 'Demo Snack',
    category: 'food',
    language: 'hi',
    matchedAdditives: fakeAdditives,
  });
  assert.match(foodPrompt, /Product: Demo Snack/);
  assert.match(foodPrompt, /Local FSSAI Reference:/);
  assert.match(foodPrompt, /INS 102/);
  assert.match(foodPrompt, /unverified rather than harmful/i);

  const cosmeticPrompt = buildLabelAnalysisPrompt({
    ingredientsText: 'Aqua, Glycerin',
    category: 'cosmetics',
    matchedAdditives: fakeAdditives,
  });
  assert.doesNotMatch(cosmeticPrompt, /Local FSSAI Reference:/);
});
