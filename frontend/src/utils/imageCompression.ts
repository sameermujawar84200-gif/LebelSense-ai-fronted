export interface CompressedImageResult {
  base64: string;
  mimeType: string;
  previewDataUrl: string;
  originalBytes: number;
  compressedBytes: number;
}

export type ImageUploadErrorCode =
  | 'WRONG_TYPE'
  | 'EMPTY_FILE'
  | 'TOO_LARGE'
  | 'HEIC_UNSUPPORTED'
  | 'SVG_UNSUPPORTED'
  | 'CORRUPT_IMAGE'
  | 'READ_FAILED'
  | 'CANVAS_UNAVAILABLE';

export const MAX_IMAGE_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|bmp|gif|avif)$/i;
const HEIC_EXT = /\.(heic|heif)$/i;
const SVG_EXT = /\.svgz?$/i;

export class ImageUploadError extends Error {
  code: ImageUploadErrorCode;
  constructor(code: ImageUploadErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'ImageUploadError';
  }
}

/**
 * Pure, unit-testable validation for uploaded label image files.
 */
export function validateImageUploadFile(file: {
  name?: string;
  type?: string;
  size: number;
}): { ok: true } | { ok: false; code: ImageUploadErrorCode } {
  const name = (file.name || '').trim().toLowerCase();
  const type = (file.type || '').trim().toLowerCase();

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, code: 'EMPTY_FILE' };
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, code: 'TOO_LARGE' };
  }
  if (type === 'image/heic' || type === 'image/heif' || HEIC_EXT.test(name)) {
    return { ok: false, code: 'HEIC_UNSUPPORTED' };
  }
  if (type === 'image/svg+xml' || SVG_EXT.test(name)) {
    return { ok: false, code: 'SVG_UNSUPPORTED' };
  }
  if (type && !type.startsWith('image/')) {
    return { ok: false, code: 'WRONG_TYPE' };
  }
  if (!type && !ALLOWED_IMAGE_EXT.test(name)) {
    return { ok: false, code: 'WRONG_TYPE' };
  }
  return { ok: true };
}

export function getImageErrorTranslationKey(code: ImageUploadErrorCode): string {
  switch (code) {
    case 'WRONG_TYPE':
      return 'qaErrors.uploadWrongType';
    case 'EMPTY_FILE':
      return 'qaErrors.uploadEmpty';
    case 'TOO_LARGE':
      return 'qaErrors.uploadTooLarge';
    case 'HEIC_UNSUPPORTED':
      return 'qaErrors.uploadHeic';
    case 'SVG_UNSUPPORTED':
      return 'qaErrors.uploadSvg';
    case 'CORRUPT_IMAGE':
      return 'qaErrors.uploadCorrupt';
    case 'READ_FAILED':
    case 'CANVAS_UNAVAILABLE':
    default:
      return 'qaErrors.uploadReadFailed';
  }
}

export async function compressImageToJpeg(
  source: File | string,
  maxDimension = 1280,
  quality = 0.8
): Promise<CompressedImageResult> {
  if (typeof source !== 'string') {
    const check = validateImageUploadFile(source);
    if (!check.ok) {
      throw new ImageUploadError(check.code, `Unsupported image file (${check.code})`);
    }
  } else if (!source.trim()) {
    throw new ImageUploadError('EMPTY_FILE', 'Image data is empty');
  }

  const dataUrl =
    typeof source === 'string'
      ? source
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const val = String(reader.result || '');
            if (!val) {
              reject(new ImageUploadError('READ_FAILED', 'Failed to read image file'));
            } else {
              resolve(val);
            }
          };
          reader.onerror = () =>
            reject(new ImageUploadError('READ_FAILED', 'Failed to read image file'));
          reader.readAsDataURL(source);
        });

  const originalBytes =
    typeof source === 'string' ? Math.round((source.length * 3) / 4) : source.size;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => {
      if ((el.naturalWidth || el.width) <= 0 || (el.naturalHeight || el.height) <= 0) {
        reject(new ImageUploadError('CORRUPT_IMAGE', 'Invalid image dimensions'));
        return;
      }
      resolve(el);
    };
    el.onerror = () => reject(new ImageUploadError('CORRUPT_IMAGE', 'Invalid image format'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new ImageUploadError('CANVAS_UNAVAILABLE', 'Canvas 2D context unavailable');
  }
  // Fill white before drawing so transparent PNG/WebP label images never turn solid black in JPEG.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = compressedDataUrl.split(',')[1] || '';
  const compressedBytes = Math.round((base64.length * 3) / 4);

  return {
    base64,
    mimeType: 'image/jpeg',
    previewDataUrl: compressedDataUrl,
    originalBytes,
    compressedBytes,
  };
}

/**
 * Loads a local, data-URL, or CORS-enabled remote image into a JPEG data URL for PDF/canvas export.
 * Returns null gracefully on slow networks, 404s, or tainted/CORS-blocked images.
 */
export async function loadImageDataUrlForExport(
  url?: string | null,
  maxDimension = 360,
  timeoutMs = 4500
): Promise<string | null> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl || typeof window === 'undefined') return null;

  return new Promise<string | null>((resolve) => {
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    if (/^https?:\/\//i.test(cleanUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          finish(null);
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        finish(canvas.toDataURL('image/jpeg', 0.84));
      } catch {
        finish(null);
      }
    };

    img.onerror = () => finish(null);
    img.src = cleanUrl;
  });
}
