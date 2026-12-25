import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { qaFixTranslations } from '../i18n/errorsAndSimulator';
import {
  getImageErrorTranslationKey,
  MAX_IMAGE_UPLOAD_BYTES,
  validateImageUploadFile,
  type ImageUploadErrorCode,
} from './imageCompression';
import { hasNonLatinScript, safePdfText } from './pdfReport';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

test('validateImageUploadFile accepts valid JPG, PNG, WEBP, AVIF, and missing MIME with valid ext', () => {
  assert.deepEqual(
    validateImageUploadFile({ name: 'label.jpg', type: 'image/jpeg', size: 1024 }),
    { ok: true }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'label.png', type: 'image/png', size: 2048 }),
    { ok: true }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'label.webp', type: 'image/webp', size: 4096 }),
    { ok: true }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'label.avif', type: 'image/avif', size: 512 }),
    { ok: true }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'scan.JPEG', type: '', size: 1200 }),
    { ok: true }
  );
});

test('validateImageUploadFile rejects empty, oversized, HEIC, SVG, PDF, TXT, and unknown files', () => {
  assert.deepEqual(
    validateImageUploadFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 }),
    { ok: false, code: 'EMPTY_FILE' }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'huge.jpg', type: 'image/jpeg', size: MAX_IMAGE_UPLOAD_BYTES + 1 }),
    { ok: false, code: 'TOO_LARGE' }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'IMG_001.HEIC', type: 'image/heic', size: 5000 }),
    { ok: false, code: 'HEIC_UNSUPPORTED' }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'photo.heif', type: '', size: 5000 }),
    { ok: false, code: 'HEIC_UNSUPPORTED' }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'icon.svg', type: 'image/svg+xml', size: 300 }),
    { ok: false, code: 'SVG_UNSUPPORTED' }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'report.pdf', type: 'application/pdf', size: 5000 }),
    { ok: false, code: 'WRONG_TYPE' }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'notes.txt', type: 'text/plain', size: 50 }),
    { ok: false, code: 'WRONG_TYPE' }
  );
  assert.deepEqual(
    validateImageUploadFile({ name: 'unknown.bin', type: '', size: 100 }),
    { ok: false, code: 'WRONG_TYPE' }
  );
});

test('getImageErrorTranslationKey maps every error code to an existing qaErrors key', () => {
  const codes: ImageUploadErrorCode[] = [
    'WRONG_TYPE',
    'EMPTY_FILE',
    'TOO_LARGE',
    'HEIC_UNSUPPORTED',
    'SVG_UNSUPPORTED',
    'CORRUPT_IMAGE',
    'READ_FAILED',
    'CANVAS_UNAVAILABLE',
  ];
  for (const code of codes) {
    const key = getImageErrorTranslationKey(code);
    assert.ok(key.startsWith('qaErrors.'), `Expected qaErrors prefix for ${code}, got ${key}`);
    const subKey = key.replace('qaErrors.', '') as keyof typeof qaFixTranslations.en.qaErrors;
    assert.ok(
      typeof qaFixTranslations.en.qaErrors[subKey] === 'string' &&
        qaFixTranslations.en.qaErrors[subKey].length > 0,
      `Missing en translation for ${key}`
    );
  }
});

test('hasNonLatinScript detects Devanagari (Hindi/Marathi) and ignores English/ASCII', () => {
  assert.equal(hasNonLatinScript('Oat Digestive Biscuits - 100g'), false);
  assert.equal(hasNonLatinScript(''), false);
  assert.equal(hasNonLatinScript(null), false);
  assert.equal(hasNonLatinScript(undefined), false);
  assert.equal(hasNonLatinScript('ओट डाइजेस्टिव बिस्किट'), true);
  assert.equal(hasNonLatinScript('सर्व्हिंग आकार'), true);
  assert.equal(hasNonLatinScript('Sugar / चीनी'), true);
});

test('safePdfText safely handles null, undefined, numbers, and strings', () => {
  assert.equal(safePdfText(null, 'N/A'), 'N/A');
  assert.equal(safePdfText(undefined, 'Not listed'), 'Not listed');
  assert.equal(safePdfText(42, '0'), '42');
  assert.equal(safePdfText('FSSAI 12345'), 'FSSAI 12345');
  assert.equal(safePdfText(''), '');
});

test('qaFixTranslations has 100% EN/HI/MR key parity and non-empty strings', () => {
  const enKeys = collectKeys(qaFixTranslations.en);
  const hiKeys = collectKeys(qaFixTranslations.hi);
  const mrKeys = collectKeys(qaFixTranslations.mr);

  assert.deepEqual(hiKeys, enKeys, 'Hindi keys must match English keys');
  assert.deepEqual(mrKeys, enKeys, 'Marathi keys must match English keys');
  assert.ok(enKeys.length >= 60, 'Expected full simulator and qaErrors coverage');

  // Ensure no empty strings in any locale
  for (const locale of ['en', 'hi', 'mr'] as const) {
    for (const section of ['simulator', 'qaErrors'] as const) {
      const entries = Object.entries(qaFixTranslations[locale][section]);
      for (const [k, v] of entries) {
        assert.ok(v.trim().length > 0, `Empty translation in ${locale}.${section}.${k}`);
      }
    }
  }
});

test('all simulator.* and qaErrors.* keys referenced in src/ exist in qaFixTranslations', () => {
  const srcRoot = path.resolve(process.cwd(), 'frontend', 'src');
  const referenced = new Set<string>();

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
        const content = fs.readFileSync(full, 'utf8');
        const matches = content.matchAll(/['"]((?:simulator|qaErrors)\.[a-zA-Z0-9_]+)['"]/g);
        for (const m of matches) {
          referenced.add(m[1]);
        }
      }
    }
  }

  walk(srcRoot);
  const available = new Set(collectKeys(qaFixTranslations.en));
  const missing = [...referenced].filter((k) => !available.has(k));
  assert.deepEqual(missing, [], `Missing translation keys: ${missing.join(', ')}`);
});
