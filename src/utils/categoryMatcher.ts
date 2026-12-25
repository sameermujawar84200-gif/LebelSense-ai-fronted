import cosmeticsData from '../data/cosmetics.json';
import supplementsData from '../data/supplements.json';
import {
  CosmeticIngredientEntry,
  ProductAnalysis,
  ProductCategory,
  ProductIngredient,
  SafetyLevel,
  SupplementIngredientEntry,
} from '../types/ingredient';
import {
  computeStringSimilarity,
  findFssaiMatchesInText,
  FUZZY_MATCH_THRESHOLD,
  mergeWithFssaiData,
} from './fssaiMatcher';
import { cleanOcrIngredientText } from './scanSession';

export const COSMETICS_DATABASE = cosmeticsData as CosmeticIngredientEntry[];
export const SUPPLEMENTS_DATABASE = supplementsData as SupplementIngredientEntry[];

export interface CategoryMatchResult<T> {
  entry: T;
  confidence: number;
  method: 'exact-code' | 'exact-name' | 'fuzzy';
  matchedOn: string;
}

function normalizeCandidate(raw: string): string {
  return cleanOcrIngredientText(raw)
    .toLowerCase()
    .replace(/\b\d+(?:\.\d+)?\s*(?:%|mg|g|mcg|iu)\b/gi, ' ')
    .replace(/[()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripParenthetical(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

function tokenizeIngredientsText(text: string): string[] {
  const cleaned = cleanOcrIngredientText(text);
  if (!cleaned) return [];
  return cleaned
    .replace(/\b(?:ingredients?|contains|other ingredients|inactive ingredients)\s*[:\-]?/gi, ', ')
    .split(/[,;()[\]{}/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

function extractShortCategorySource(source: string | undefined, fallback: string): string {
  if (!source) return fallback;
  return source.split(/[/—\-–(]/)[0].trim() || fallback;
}

function matchAgainstGenericDb<
  T extends { name: string; alternativeNames?: string[]; codeKey?: string }
>(
  rawItem: string,
  entries: T[]
): CategoryMatchResult<T> | null {
  const trimmed = rawItem.trim();
  if (!trimmed) return null;

  const rawLower = trimmed.toLowerCase();
  const cleanPhrase = normalizeCandidate(trimmed);
  const bracketParts = Array.from(trimmed.matchAll(/\(([^)]+)\)/g)).map((m) =>
    normalizeCandidate(m[1])
  );
  const candidates = Array.from(
    new Set(
      [
        cleanPhrase,
        rawLower.replace(/[()[\]{}]/g, ' ').replace(/\s+/g, ' ').trim(),
        ...bracketParts,
      ].filter((s) => s.length >= 2)
    )
  );

  // 1. Exact code match (INCI / INS / short code)
  for (const entry of entries) {
    const code = entry.codeKey?.toLowerCase().trim();
    if (!code || code.length < 3) continue;
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const codeRegex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (candidates.includes(code) || (code.length >= 4 && codeRegex.test(rawLower))) {
      return {
        entry,
        confidence: 100,
        method: 'exact-code',
        matchedOn: entry.codeKey || entry.name,
      };
    }
  }

  // 2. Exact name / alternative name match
  for (const entry of entries) {
    const aliases = [
      entry.name,
      stripParenthetical(entry.name),
      ...(entry.alternativeNames || []),
    ]
      .map((a) => a.trim())
      .filter((a) => a.length >= 2);

    for (const alias of aliases) {
      const aliasLower = alias.toLowerCase();
      if (candidates.includes(aliasLower)) {
        return {
          entry,
          confidence: 98,
          method: 'exact-name',
          matchedOn: alias,
        };
      }
      if (aliasLower.length >= 4) {
        const escaped = aliasLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const wordRegex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
        if (wordRegex.test(rawLower)) {
          return {
            entry,
            confidence: 95,
            method: 'exact-name',
            matchedOn: alias,
          };
        }
      }
    }
  }

  // 3. Fuzzy Levenshtein matching on name & longer aliases
  let best: CategoryMatchResult<T> | null = null;
  for (const entry of entries) {
    const searchable = [
      entry.name,
      stripParenthetical(entry.name),
      ...(entry.alternativeNames || []).filter((a) => a.trim().length >= 4),
    ].filter((n) => n.trim().length >= 4);

    for (const target of searchable) {
      const targetClean = target.toLowerCase().trim();
      for (const candidate of candidates) {
        if (candidate.length < 4 || Math.abs(candidate.length - targetClean.length) > 10) continue;

        const sim = computeStringSimilarity(candidate, targetClean);
        if (sim >= FUZZY_MATCH_THRESHOLD) {
          const conf = Math.min(96, Math.round(sim * 100));
          if (!best || conf > best.confidence) {
            best = { entry, confidence: conf, method: 'fuzzy', matchedOn: target };
          }
        }

        const candWords = candidate.split(' ').filter(Boolean);
        const targetWords = targetClean.split(' ').length;
        if (candWords.length > targetWords && targetWords >= 1) {
          for (let i = 0; i <= candWords.length - targetWords; i++) {
            const win = candWords.slice(i, i + targetWords).join(' ');
            if (win.length < 4) continue;
            const winSim = computeStringSimilarity(win, targetClean);
            if (winSim >= Math.max(FUZZY_MATCH_THRESHOLD, 0.78)) {
              const conf = Math.min(94, Math.round(winSim * 100));
              if (!best || conf > best.confidence) {
                best = { entry, confidence: conf, method: 'fuzzy', matchedOn: target };
              }
            }
          }
        }
      }
    }
  }

  return best;
}

const COSMETIC_WRAPPED = COSMETICS_DATABASE.map((e) => ({
  ...e,
  codeKey: e.inciCode,
}));

const SUPPLEMENT_WRAPPED = SUPPLEMENTS_DATABASE.map((e) => ({
  ...e,
  codeKey: e.code,
}));

export function matchCosmeticIngredientFuzzy(
  rawItem: string
): CategoryMatchResult<CosmeticIngredientEntry> | null {
  const res = matchAgainstGenericDb(rawItem, COSMETIC_WRAPPED);
  if (!res) return null;
  const orig = COSMETICS_DATABASE.find((e) => e.name === res.entry.name) || res.entry;
  return { ...res, entry: orig };
}

export function matchSupplementIngredientFuzzy(
  rawItem: string
): CategoryMatchResult<SupplementIngredientEntry> | null {
  const res = matchAgainstGenericDb(rawItem, SUPPLEMENT_WRAPPED);
  if (!res) return null;
  const orig = SUPPLEMENTS_DATABASE.find((e) => e.name === res.entry.name) || res.entry;
  return { ...res, entry: orig };
}

export function findCosmeticMatchesInText(ingredientsText: string): CosmeticIngredientEntry[] {
  const tokens = tokenizeIngredientsText(ingredientsText);
  const byName = new Map<string, CosmeticIngredientEntry>();
  for (const token of tokens) {
    const match = matchCosmeticIngredientFuzzy(token);
    if (match) byName.set(match.entry.name, match.entry);
  }
  return Array.from(byName.values());
}

export function findSupplementMatchesInText(ingredientsText: string): SupplementIngredientEntry[] {
  const tokens = tokenizeIngredientsText(ingredientsText);
  const byName = new Map<string, SupplementIngredientEntry>();
  for (const token of tokens) {
    const match = matchSupplementIngredientFuzzy(token);
    if (match) byName.set(match.entry.name, match.entry);
  }
  return Array.from(byName.values());
}

function makeUnverifiedIngredient(
  ing: ProductIngredient,
  category: ProductCategory
): ProductIngredient {
  const label =
    category === 'cosmetics'
      ? 'Cosmetic INCI database'
      : category === 'supplements'
        ? 'Supplement ingredient database'
        : 'FSSAI/WHO/EFSA database';

  const isUnclear = /\b(?:unknown|unlisted|illegible|unreadable|unclear|garbled|blurred|proprietary|\?\?\?)\b/i.test(
    `${ing.name} ${ing.originalName || ''}`
  );

  const reason = isUnclear
    ? 'Label print or complex name was unclear during OCR; inspect the physical package directly.'
    : `No confident match found in the ${label}. Marked as uncertain — not classified as dangerous.`;

  return {
    ...ing,
    safetyLevel: 'unverified' as SafetyLevel,
    fssaiMatched: false,
    matchConfidence: 30,
    matchMethod: 'unverified',
    unverifiedReason: ing.unverifiedReason || reason,
    sourceTag: 'Uncertain — Needs checking',
    sourceReference: `No exact or fuzzy match in ${label}`,
  };
}

/**
 * Merges parsed ingredients with the active category's JSON database.
 * - Food delegates directly to existing FSSAI matching (zero regression).
 * - Cosmetics & Supplements match strictly against their own JSON DB;
 *   any unmatched ingredient is marked "unverified" (Uncertain), never harmful.
 */
export function mergeWithCategoryDatabase(
  category: ProductCategory,
  aiIngredients: ProductAnalysis['ingredients'],
  rawText = ''
): ProductAnalysis['ingredients'] {
  if (category === 'food') {
    const localMatches = findFssaiMatchesInText(
      rawText || aiIngredients.map((i) => `${i.name} ${i.insNumber || ''}`).join(', ')
    );
    return mergeWithFssaiData(aiIngredients, localMatches);
  }

  if (category === 'cosmetics') {
    return aiIngredients.map((ing) => {
      const query = `${ing.name} ${ing.originalName || ''} ${ing.insNumber || ''}`.trim();
      const match = matchCosmeticIngredientFuzzy(query);
      if (match) {
        const entry = match.entry;
        const shortSource = extractShortCategorySource(
          entry.source || entry.sourceUrl,
          entry.verified ? 'Cosmetics DB' : 'Unverified'
        );
        const flagText = entry.flags?.length ? ` Flags: ${entry.flags.join(', ')}.` : '';
        const hasNote = ing.explanation?.includes((entry.concern || entry.note).slice(0, 20));
        return {
          ...ing,
          insNumber: ing.insNumber || entry.inciCode,
          role: ing.role || entry.purpose,
          safetyLevel: entry.safetyLevel as SafetyLevel,
          fssaiMatched: Boolean(entry.verified),
          fssaiCategory: entry.category,
          matchedAdditiveName: entry.name,
          matchConfidence: match.confidence,
          matchMethod: match.method,
          sourceTag: shortSource,
          sourceReference: entry.sourceUrl || entry.source || 'Source pending verification',
          purpose: entry.purpose,
          warnings: entry.warnings || entry.concern,
          lastReviewed: entry.lastReviewed,
          unverifiedReason: undefined,
          explanation: hasNote
            ? ing.explanation
            : `${ing.explanation ? `${ing.explanation} ` : ''}[${shortSource}: ${entry.concern || entry.note}${flagText}]`.trim(),
        };
      }
      return makeUnverifiedIngredient(ing, 'cosmetics');
    });
  }

  // supplements
  return aiIngredients.map((ing) => {
    const query = `${ing.name} ${ing.originalName || ''} ${ing.insNumber || ''}`.trim();
    const match = matchSupplementIngredientFuzzy(query);
    if (match) {
      const entry = match.entry;
      const shortSource = extractShortCategorySource(
        entry.source || entry.sourceUrl,
        entry.verified ? 'Supplements DB' : 'Unverified'
      );
      const hasNote = ing.explanation?.includes((entry.concern || entry.note).slice(0, 20));
      return {
        ...ing,
        insNumber: ing.insNumber || entry.code,
        role: ing.role || entry.purpose,
        safetyLevel: entry.safetyLevel as SafetyLevel,
        fssaiMatched: Boolean(entry.verified),
        fssaiCategory: entry.category,
        matchedAdditiveName: entry.name,
        matchConfidence: match.confidence,
        matchMethod: match.method,
        sourceTag: shortSource,
        sourceReference: entry.sourceUrl || entry.source || 'Source pending verification',
        purpose: entry.purpose,
        warnings: entry.warnings || entry.concern,
        lastReviewed: entry.lastReviewed,
        unverifiedReason: undefined,
        explanation: hasNote
          ? ing.explanation
          : `${ing.explanation ? `${ing.explanation} ` : ''}[${shortSource}: ${entry.concern || entry.note}]`.trim(),
      };
    }
    return makeUnverifiedIngredient(ing, 'supplements');
  });
}
