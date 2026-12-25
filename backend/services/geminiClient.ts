import { GoogleGenAI } from '@google/genai';

export const MODEL_NAME = 'gemini-3.5-flash-lite';
export const FALLBACK_MODEL_NAME = 'gemini-4-hydrogen';

const ALL_MODELS = [MODEL_NAME, FALLBACK_MODEL_NAME] as const;
const modelCooldownUntil = new Map<string, number>();

export function isObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object');
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'labelsense-ai',
      },
      timeout: 25000,
    },
  });
}

let cachedTtsClient: { key: string; client: GoogleGenAI } | null = null;
export function getTtsGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedTtsClient || cachedTtsClient.key !== apiKey) {
    cachedTtsClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'labelsense-ai',
          },
          timeout: 20000,
        },
      }),
    };
  }
  return cachedTtsClient.client;
}

export function isDailyQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('generaterequestsperday') ||
    lower.includes('perday') ||
    (lower.includes('429') && lower.includes('quota'))
  );
}

export function shouldFallbackModel(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('504') ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('500') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('deadline') ||
    lower.includes('expired') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  );
}

export function isTimeoutOrDeadlineError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('504') ||
    lower.includes('deadline') ||
    lower.includes('expired') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  );
}

export function getOrderedModels(): string[] {
  const now = Date.now();
  const active = ALL_MODELS.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  if (active.length > 0) {
    return [...active];
  }
  return [...ALL_MODELS].sort(
    (a, b) => (modelCooldownUntil.get(a) ?? 0) - (modelCooldownUntil.get(b) ?? 0)
  );
}

export function noteModelFailure(modelUsed: string, err: unknown) {
  if (!shouldFallbackModel(err)) return;
  const cooldownMs = isDailyQuotaError(err) ? 60 * 60 * 1000 : 5 * 60 * 1000;
  modelCooldownUntil.set(modelUsed, Date.now() + cooldownMs);
}

export async function generateWithModelFallback(
  ai: GoogleGenAI,
  paramsFactory: (model: string) => Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const candidates = getOrderedModels();
  let lastError: unknown;

  for (const model of candidates) {
    for (let retry = 0; retry < 2; retry++) {
      try {
        return await ai.models.generateContent(paramsFactory(model));
      } catch (err) {
        lastError = err;
        if (!shouldFallbackModel(err)) {
          throw err;
        }
        // Fail over immediately on daily quota or 504/deadline timeouts instead of double-waiting.
        if (!isDailyQuotaError(err) && !isTimeoutOrDeadlineError(err) && retry === 0) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        noteModelFailure(model, err);
        break;
      }
    }
  }

  throw lastError;
}

export function languageName(code: string): string {
  if (code === 'hi') return 'Hindi (Devanagari script)';
  if (code === 'mr') return 'Marathi (Devanagari script)';
  return 'English';
}

export function plainLanguageLabel(code: string): 'English' | 'Hindi' | 'Marathi' {
  if (code === 'hi') return 'Hindi';
  if (code === 'mr') return 'Marathi';
  return 'English';
}

export function inferQuestionLanguage(
  text: string,
  fallbackCode: string
): 'en' | 'hi' | 'mr' {
  const trimmed = text.trim();
  const safeFallback: 'en' | 'hi' | 'mr' =
    fallbackCode === 'hi' || fallbackCode === 'mr' ? fallbackCode : 'en';
  if (!trimmed) return safeFallback;

  if (/[\u0900-\u097F]/.test(trimmed)) {
    const marathiRegex =
      /(ळ|ऍ|ऑ|(?:^|[\s.,!?()'"-])(?:आहे|आहेत|नाही|नाहीत|काय|कसे|तुमच्या|तुमचे|साखर|प्रथिने|माझ्या|मुलांसाठी|मुलांना|अ‍ॅलर्जी|भाजलेले|घटक|कृपया|चांगले|घ्या|करावे|वापरा|असलेले|पर्याय|किंवा|सोबत|मध्ये|यामुळे|म्हणून|तुम्ही|त्यामुळे|मिळतात|ठेवा)(?=$|[\s.,!?()'"-]))/;
    return marathiRegex.test(trimmed) ? 'mr' : 'hi';
  }

  return 'en';
}

export function buildAnswerLanguageInstruction(
  answerLanguage: unknown,
  userQuestion: string,
  fallbackLanguage: unknown
): string {
  const fallback = typeof fallbackLanguage === 'string' ? fallbackLanguage : 'en';
  const explicit =
    answerLanguage === 'en' || answerLanguage === 'hi' || answerLanguage === 'mr'
      ? answerLanguage
      : null;

  if (explicit) {
    const selectedLanguage = plainLanguageLabel(explicit);
    return (
      `LANGUAGE RULE: Reply in ${selectedLanguage}. ` +
      `Use natural, simple ${selectedLanguage} in the proper script (Devanagari for Hindi and Marathi). ` +
      `Keep food and ingredient names understandable. ` +
      `Always reply ONLY in ${selectedLanguage}, even if the user's question or context JSON is in another language.`
    );
  }

  const inferred = inferQuestionLanguage(userQuestion, fallback);
  const selectedLanguage = plainLanguageLabel(inferred);
  return (
    `LANGUAGE RULE: Match the language the user wrote in (English, Hindi, or Marathi). ` +
    `Based on their message, Reply in ${selectedLanguage} (or match Hindi/Marathi if they wrote Hinglish/Marathish). ` +
    `Use natural, simple ${selectedLanguage} in the proper script (Devanagari for Hindi and Marathi). ` +
    `Keep food and ingredient names understandable.`
  );
}

export function classifyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message: 'AI rate limit reached. Please wait a few seconds and retry.',
    };
  }
  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 503,
      code: 'API_KEY_MISSING',
      message: 'Gemini API key is not configured or lacks permission. Set GEMINI_API_KEY in your .env file.',
    };
  }
  if (
    lower.includes('504') ||
    lower.includes('503') ||
    lower.includes('deadline') ||
    lower.includes('expired') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('econn') ||
    lower.includes('timeout')
  ) {
    return {
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Unable to reach AI service right now. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    code: 'API_ERROR',
    message: 'AI processing failed on this request. Please retry.',
  };
}

export function logServerError(scope: string, err: unknown) {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const sanitized = raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]').slice(0, 260);
  console.warn(`[LabelSense AI] ${scope}:`, sanitized);
}

export function stripJsonCodeFences(rawText: string | undefined): string {
  let cleaned = (rawText ?? '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!cleaned.startsWith('{') && !cleaned.startsWith('[')) {
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      cleaned = cleaned.slice(firstObj, lastObj + 1);
    }
  }
  return cleaned;
}

export async function generateStrictJsonWithRetry<T>(
  _ai: GoogleGenAI,
  requestFactory: (retryAttempt: number) => Promise<string | undefined>,
  validator: (parsed: unknown) => T | null
): Promise<T> {
  let lastError = 'Invalid JSON response from AI';

  for (let attempt = 0; attempt < 2; attempt++) {
    const rawText = await requestFactory(attempt);
    const cleaned = stripJsonCodeFences(rawText);
    try {
      const parsed = JSON.parse(cleaned);
      const valid = validator(parsed);
      if (valid !== null) {
        return valid;
      }
      lastError = 'Schema validation failed on AI JSON output';
      console.error(`[LabelSense AI] Validation failed on attempt ${attempt + 1}:`, cleaned.slice(0, 400));
    } catch (parseErr) {
      lastError = 'Failed to parse AI JSON output';
      console.error(
        `[LabelSense AI] JSON parse failed on attempt ${attempt + 1}:`,
        parseErr instanceof Error ? parseErr.message : parseErr,
        cleaned.slice(0, 300)
      );
    }
  }

  throw new Error(lastError);
}
