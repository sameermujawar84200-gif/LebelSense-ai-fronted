import {
  buildAnswerLanguageInstruction,
  classifyGeminiError,
  generateStrictJsonWithRetry,
  generateWithModelFallback,
  getGeminiClient,
  getOrderedModels,
  getTtsGeminiClient,
  isObject,
  languageName,
  logServerError,
  noteModelFailure,
  plainLanguageLabel,
  shouldFallbackModel,
  stripJsonCodeFences,
} from './geminiClient.ts';
import type { FssaiEntry } from '../data/fssaiAdditives.ts';

export {
  buildAnswerLanguageInstruction,
  classifyGeminiError,
  generateStrictJsonWithRetry,
  generateWithModelFallback,
  getGeminiClient,
  getOrderedModels,
  getTtsGeminiClient,
  isObject,
  languageName,
  logServerError,
  noteModelFailure,
  plainLanguageLabel,
  shouldFallbackModel,
  stripJsonCodeFences,
};

/**
 * Strips common OCR noise (extra whitespace, stray bullet glyphs, leading headers)
 * before sending extracted label text to Gemini or additive matchers.
 */
export function cleanOcrIngredientsText(raw: string): string {
  return (raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[•·▪●■]+/g, ', ')
    .replace(/^(?:ingredients?|सामग्री|घटक)\s*[:\-–]\s*/i, '')
    .replace(/,\s*,+/g, ', ')
    .replace(/[ \t]*,[ \t]*/g, ', ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export function buildAdditiveReferenceContext(
  matchedAdditives: FssaiEntry[],
  maxItems = 25
): string {
  if (!matchedAdditives.length) return 'No local INS/FSSAI additive codes matched.';
  return matchedAdditives
    .slice(0, maxItems)
    .map((a) => `${a.insNumber}: ${a.name} [${a.safetyLevel}] — ${a.note}`)
    .join('\n');
}

export function buildLabelAnalysisPrompt(params: {
  ingredientsText: string;
  productName?: string;
  category?: 'food' | 'cosmetics' | 'supplements';
  language?: string;
  matchedAdditives?: FssaiEntry[];
}): string {
  const category = params.category || 'food';
  const lang = languageName(params.language || 'en');
  const additiveRef = buildAdditiveReferenceContext(params.matchedAdditives || []);

  return [
    `Analyze this ${category} product label accurately and return valid JSON only.`,
    params.productName ? `Product: ${params.productName}` : '',
    `Language for explanations: ${lang}.`,
    `Ingredients:\n${cleanOcrIngredientsText(params.ingredientsText)}`,
    category === 'food' ? `Local FSSAI Reference:\n${additiveRef}` : '',
    'Be conservative: if an ingredient cannot be verified with confidence, mark it unverified rather than harmful.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
