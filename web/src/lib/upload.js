import { upload } from '@vercel/blob/client';
import { apiUrl, getToken } from '../api/client';

export const MAX_UPLOAD_MB = 25;
export const MAX_IMAGE_MB = 10;
export const MAX_IMAGES_PER_QUESTION = 4;

const RULES = {
  memo: { types: ['application/pdf'], label: 'PDF بس', maxMb: MAX_UPLOAD_MB },
  resource: {
    types: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/png',
      'image/jpeg',
      'image/webp',
    ],
    label: 'PDF أو Word أو صورة',
    maxMb: MAX_UPLOAD_MB,
  },
  image: {
    types: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    label: 'صورة (PNG أو JPG أو WEBP)',
    maxMb: MAX_IMAGE_MB,
  },
};

export function ruleFor(kind) {
  return RULES[kind] || RULES.resource;
}

function extensionOf(name) {
  const match = String(name || '').match(/\.([a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : '';
}

/** Cheap pre-flight check so the teacher gets the Arabic error instantly, not after an upload. */
export function checkFile(file, kind) {
  const rule = ruleFor(kind);
  if (!file) return 'اختار ملف الأول';
  const extension = extensionOf(file.name);
  const typeOk = rule.types.includes(file.type || '')
    || (kind === 'image' && ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extension));
  if (!typeOk) return `الملف لازم يكون ${rule.label}`;
  if (file.size > rule.maxMb * 1024 * 1024) return `الملف أكبر من ${rule.maxMb} ميجا`;
  return '';
}

export function safeName(name) {
  return String(name || 'file')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, 120) || 'file';
}

/**
 * Upload one file straight to Vercel Blob. The API only signs the upload, so a 25MB
 * memo never passes through the serverless function.
 */
/**
 * Vercel Blob answers in English. Nothing it says reaches the teacher as it is: every
 * failure becomes one Arabic sentence with the next step in it.
 */
export function arabicUploadError(error, kind = 'resource') {
  const raw = String((error && (error.message || error.error)) || error || '');
  const text = raw.toLowerCase();
  const maxMb = ruleFor(kind).maxMb;
  if (/too large|maximumsize|max size|entity too large|payload too large|413/.test(text)) {
    return `الملف أكبر من المسموح — الحد ${maxMb} ميجا`;
  }
  if (/content type|mime|not allowed|unsupported/.test(text)) {
    return `نوع الملف مش مسموح — المسموح ${ruleFor(kind).label}`;
  }
  if (/token|unauthorized|forbidden|401|403|missing.*header/.test(text)) {
    return 'الرفع مش متاح دلوقتي — سجّل خروج وادخل تاني وجرّب';
  }
  if (/store|quota|limit reached|suspended|payment|billing/.test(text)) {
    return 'مساحة الرفع على السيرفر خلصت — كلّم المستر';
  }
  if (/network|fetch|timeout|econn|abort|socket|failed to fetch/.test(text)) {
    return 'النت فصل والرفع مكملش — جرّب تاني';
  }
  return 'الرفع مش ناجح دلوقتي — جرّب تاني، ولو المشكلة كملت كلّم المستر';
}

export async function uploadFile({ file, folder = 'memos', kind = 'memo', onProgress }) {
  const problem = checkFile(file, kind);
  if (problem) throw new Error(problem);

  const pathname = `${folder}/${Date.now()}-${safeName(file.name)}`;
  let result;
  try {
    result = await upload(pathname, file, {
      access: 'public',
      handleUploadUrl: apiUrl('/admin/uploads'),
      clientPayload: JSON.stringify({ folder }),
      headers: { authorization: `Bearer ${getToken()}` },
      multipart: file.size > 4 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => {
        if (onProgress) onProgress(Math.max(0, Math.min(100, Math.round(percentage))));
      },
    });
  } catch (error) {
    // keep the original for whoever debugs it, show only the Arabic sentence
    if (typeof console !== 'undefined') console.warn('[upload]', error);
    throw new Error(arabicUploadError(error, kind));
  }

  return { url: result.url, filename: file.name, size: file.size, contentType: file.type || '' };
}

export function kindFromFilename(name) {
  const extension = extensionOf(name);
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extension)) return 'image';
  if (extension === 'pdf') return 'pdf';
  return 'link';
}
