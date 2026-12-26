/**
 * File uploads for the lesson memo and the extra material.
 *
 * Files go straight from the teacher's browser to Vercel Blob, so a 25MB PDF never
 * passes through the serverless function (which caps request bodies at 4.5MB).
 * The server only signs the upload after checking the admin's token.
 */
const { handleUpload } = require('@vercel/blob/client');

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_MB = Math.round(MAX_BYTES / (1024 * 1024));

const ALLOWED_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const FOLDERS = ['memos', 'resources'];

function configured() {
  return Boolean(String(process.env.BLOB_READ_WRITE_TOKEN || '').trim());
}

function safeFilename(name) {
  const base = String(name || 'file')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+/, '')
    .trim();
  return (base || 'file').slice(0, 120);
}

/**
 * The token request coming from the browser: we only allow our two folders and a
 * known set of file types, and we cap the size here rather than trusting the client.
 */
async function handleUploadRequest({ body, request, adminId }) {
  return handleUpload({
    token: process.env.BLOB_READ_WRITE_TOKEN,
    request,
    body,
    onBeforeGenerateToken: async (pathname, clientPayload) => {
      let payload = {};
      try {
        payload = JSON.parse(clientPayload || '{}');
      } catch (err) {
        payload = {};
      }
      const folder = FOLDERS.includes(payload.folder) ? payload.folder : 'memos';
      if (!String(pathname || '').startsWith(`${folder}/`)) {
        throw new Error('مسار الملف مش متوقع');
      }
      return {
        allowedContentTypes: ALLOWED_TYPES,
        maximumSizeInBytes: MAX_BYTES,
        addRandomSuffix: true,
        tokenPayload: JSON.stringify({ adminId, folder }),
      };
    },
  });
}


/**
 * Vercel Blob answers in English, and those messages used to reach the teacher as
 * they are. Every upload failure is turned into one Arabic sentence the teacher can
 * act on; the original text stays in the server log for us.
 */
function arabicUploadError(error) {
  const raw = String((error && (error.message || error.error)) || error || '');
  const text = raw.toLowerCase();
  if (/too large|maximumsize|max size|entity too large|payload too large|413/.test(text)) {
    return `الملف أكبر من المسموح — الحد ${MAX_MB} ميجا`;
  }
  if (/content type|mime|not allowed|unsupported/.test(text)) {
    return 'نوع الملف مش مسموح — المسموح PDF أو Word أو صورة';
  }
  if (/token|unauthorized|forbidden|401|403|missing.*header/.test(text)) {
    return 'الرفع مش متاح دلوقتي — سجّل خروج وادخل تاني وجرّب';
  }
  if (/store|quota|limit reached|suspended|payment|billing/.test(text)) {
    return 'مساحة الرفع على السيرفر خلصت — كلّم المستر';
  }
  if (/network|fetch|timeout|econn|abort|socket/.test(text)) {
    return 'النت فصل والرفع مكملش — جرّب تاني';
  }
  if (/مسار الملف/.test(raw)) return 'مسار الملف مش متوقع — جرّب ترفع الملف تاني';
  return 'الرفع مش ناجح دلوقتي — جرّب تاني، ولو المشكلة كملت كلّم المستر';
}


// Only files we put there ourselves are ours to delete: an outside link (YouTube, a
// PDF the teacher hosts elsewhere) must never be touched.
const BLOB_HOST = /\.public\.blob\.vercel-storage\.com$/i;

function isOurBlob(url) {
  try {
    const parsed = new URL(String(url));
    return /^https?:$/.test(parsed.protocol) && BLOB_HOST.test(parsed.hostname);
  } catch (err) {
    return false;
  }
}

// tests swap this for a fake delete: no network, no real file removed
let deleteFactory = null;
function setDeleteFactory(factory) {
  deleteFactory = factory;
}
function resetDeleteFactory() {
  deleteFactory = null;
}

/**
 * Removes one of our blobs from the store. Best effort by design: a lesson save must
 * never fail because storage was slow or the file was already gone. The reason goes
 * to the log, nothing goes back to the teacher.
 */
async function deleteBlob(url) {
  const target = String(url || '').trim();
  if (!target || !isOurBlob(target)) return { deleted: false, reason: 'not-ours' };
  if (!configured() && !deleteFactory) return { deleted: false, reason: 'not-configured' };
  try {
    if (deleteFactory) {
      await deleteFactory(target);
    } else {
      const { del } = require('@vercel/blob');
      await del(target, { token: process.env.BLOB_READ_WRITE_TOKEN });
    }
    return { deleted: true };
  } catch (err) {
    console.error(`[upload] could not delete the old file (${target}): ${err && (err.name || err.message)}`);
    return { deleted: false, reason: 'failed' };
  }
}

/** The blob urls a lesson points at: its memo and any uploaded resource files. */
function lessonBlobUrls(lesson) {
  if (!lesson) return [];
  const urls = [];
  if (lesson.pdf && lesson.pdf.url) urls.push(String(lesson.pdf.url));
  for (const entry of lesson.resources || []) {
    if (entry && entry.url) urls.push(String(entry.url));
  }
  return urls.filter(isOurBlob);
}

/**
 * Deletes the files a lesson no longer points at. `before` is the list from the saved
 * document, `after` the list once the change is applied; anything that disappeared is
 * ours to clean up.
 */
async function deleteDroppedBlobs(before, after) {
  const keep = new Set((after || []).map((url) => String(url)));
  const dropped = (before || []).filter((url) => !keep.has(String(url)));
  if (!dropped.length) return [];
  const results = await Promise.allSettled(dropped.map((url) => deleteBlob(url)));
  return dropped.filter((url, index) => results[index].status === 'fulfilled' && results[index].value.deleted);
}

module.exports = { isOurBlob, deleteBlob, lessonBlobUrls, deleteDroppedBlobs, setDeleteFactory, resetDeleteFactory, arabicUploadError, MAX_BYTES, MAX_MB, ALLOWED_TYPES, FOLDERS, configured, safeFilename, handleUploadRequest };
