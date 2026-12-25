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

module.exports = { MAX_BYTES, MAX_MB, ALLOWED_TYPES, FOLDERS, configured, safeFilename, handleUploadRequest };
