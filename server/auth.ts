import crypto from 'node:crypto';

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SCRYPT_KEYLEN = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_PREFIX = 'scrypt';

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function validatePassword(password: string): string | null {
  if (typeof password !== 'string') return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 128) return 'Password must be at most 128 characters.';
  return null;
}

export function validateDisplayName(name: string): string | null {
  const clean = name.trim();
  if (!clean) return 'Name is required.';
  if (clean.length > 80) return 'Name must be at most 80 characters.';
  return null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(SCRYPT_SALT_BYTES).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${SCRYPT_PREFIX}$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;

  try {
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, saltHex, expected.length);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function createSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createUserId(): string {
  return `usr_${crypto.randomUUID()}`;
}

export function extractBearerToken(authHeader: unknown): string | null {
  if (typeof authHeader !== 'string') return null;
  const match = /^Bearer\s+([A-Za-z0-9_-]{20,256})$/.exec(authHeader.trim());
  return match ? match[1] : null;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function createIngredientId(category: 'food' | 'cosmetics' | 'supplements'): string {
  const prefix = category === 'cosmetics' ? 'cos' : category === 'supplements' ? 'sup' : 'food';
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

export function sanitizeSourceField(raw: unknown): { ok: true; value: string } | { ok: false; message: string } {
  if (raw === undefined || raw === null) return { ok: true, value: '' };
  if (typeof raw !== 'string') return { ok: false, message: 'Source must be text.' };
  const trimmed = raw.trim().slice(0, 400);
  if (!trimmed) return { ok: true, value: '' };

  // Block dangerous URI schemes while allowing plain reference labels (e.g. "FSSAI INS reference")
  const lower = trimmed.toLowerCase().replace(/[\s\u0000-\u001f]+/g, '');
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return { ok: false, message: 'Source URL must use http:// or https://.' };
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, message: 'Source URL must use http:// or https://.' };
      }
      return { ok: true, value: parsed.toString() };
    } catch {
      return { ok: false, message: 'Source URL is invalid.' };
    }
  }
  return { ok: true, value: trimmed };
}
