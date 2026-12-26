/* Storage cleanup: removes the files on Vercel Blob that nothing on the platform uses.

   Why it exists: a memo replaced or removed from a lesson used to stay in the store, and
   so did every file uploaded while testing. Since v44 the platform deletes a file when it
   is replaced, but files left over from before that still take space.

     node scripts/clean-blobs.js            # report only, deletes nothing
     node scripts/clean-blobs.js --yes      # actually delete the unused files

   What counts as "used": every blob url the database still points at — the lesson memo
   (Lesson.pdf.url), the lesson's extra files (Lesson.resources[].url) and the question
   photos (Question.images[]). Anything else in the store is unused.
   Only files on our own blob domain are ever deleted.
*/
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const SERVER = path.join(ROOT, 'server');

// the same .env the API reads: server/.env, or the repo root as a fallback
for (const candidate of [path.join(SERVER, '.env'), path.join(ROOT, '.env')]) {
  if (fs.existsSync(candidate)) {
    require(path.join(SERVER, 'node_modules', 'dotenv')).config({ path: candidate });
    break;
  }
}

const mongoose = require(path.join(SERVER, 'node_modules', 'mongoose'));
const { list, del } = require(require.resolve('@vercel/blob', { paths: [SERVER] }));

const Lesson = require(path.join(SERVER, 'src', 'models', 'Lesson'));
const Question = require(path.join(SERVER, 'src', 'models', 'Question'));

const BLOB_HOST = /\.public\.blob\.vercel-storage\.com$/i;

function isOurBlob(url) {
  try {
    const parsed = new URL(String(url));
    return /^https?:$/.test(parsed.protocol) && BLOB_HOST.test(parsed.hostname);
  } catch (err) {
    return false;
  }
}

/** The url without its query string, so `?download=1` does not look like a new file. */
function normalize(url) {
  const value = String(url || '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  } catch (err) {
    return value;
  }
}

function mb(bytes) {
  return `${(Number(bytes || 0) / (1024 * 1024)).toFixed(2)} ميجا`;
}

async function usedUrls() {
  const used = new Set();
  const add = (url) => {
    const clean = normalize(url);
    if (clean && isOurBlob(clean)) used.add(clean);
  };

  const lessons = await Lesson.find({}, 'pdf resources').lean();
  for (const lesson of lessons) {
    if (lesson.pdf && lesson.pdf.url) add(lesson.pdf.url);
    for (const entry of lesson.resources || []) {
      if (entry && entry.url) add(entry.url);
    }
  }

  const questions = await Question.find({ images: { $exists: true, $ne: [] } }, 'images').lean();
  for (const question of questions) {
    for (const image of question.images || []) add(image);
  }

  return used;
}

async function allBlobs(token) {
  const blobs = [];
  let cursor;
  do {
    const page = await list({ token, cursor, limit: 1000 });
    blobs.push(...(page.blobs || []));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}

async function run() {
  const args = process.argv.slice(2);
  const confirmed = args.includes('--yes');
  const token = String(process.env.BLOB_READ_WRITE_TOKEN || '').trim();

  if (!token) {
    console.error('[clean] BLOB_READ_WRITE_TOKEN مش موجود. حطه في server/.env الأول.');
    process.exit(1);
  }
  if (!process.env.MONGODB_URI) {
    console.error('[clean] MONGODB_URI مش موجود. حطه في server/.env الأول.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const dbName = mongoose.connection.name;
  const host = mongoose.connection.host;

  const [used, blobs] = await Promise.all([usedUrls(), allBlobs(token)]);

  const unused = [];
  let usedOnStore = 0;
  for (const blob of blobs) {
    const clean = normalize(blob.url);
    if (!isOurBlob(clean)) continue;
    if (used.has(clean)) usedOnStore += 1;
    else unused.push(blob);
  }

  const unusedBytes = unused.reduce((sum, blob) => sum + Number(blob.size || 0), 0);

  console.log(`[clean] الداتابيز: «${dbName}» على ${host}`);
  console.log(`[clean] ملفات على التخزين: ${blobs.length}`);
  console.log(`[clean] مربوطة بحاجة في الداتابيز: ${usedOnStore}`);
  console.log(`[clean] مش مربوطة بأي حاجة: ${unused.length} (${mb(unusedBytes)})`);
  if (unused.length) {
    for (const blob of unused.slice(0, 20)) {
      console.log(`  • ${blob.pathname} — ${mb(blob.size)}`);
    }
    if (unused.length > 20) console.log(`  … و${unused.length - 20} ملف كمان`);
  }

  if (!unused.length) {
    console.log('[clean] مفيش حاجة تتشال.');
    await mongoose.disconnect();
    return;
  }

  if (!confirmed) {
    console.log('[clean] فحص بس — مفيش أي حاجة اتمسحت.');
    console.log('[clean] عشان تمسحهم فعلاً: node scripts/clean-blobs.js --yes');
    await mongoose.disconnect();
    return;
  }

  let deleted = 0;
  let failed = 0;
  for (const blob of unused) {
    try {
      await del(blob.url, { token });
      deleted += 1;
      console.log(`[clean] اتمسح: ${blob.pathname}`);
    } catch (err) {
      failed += 1;
      console.error(`[clean] فشل مسح ${blob.pathname}: ${err && (err.message || err.name)}`);
    }
  }

  console.log(`[clean] تم — اتمسح ${deleted} ملف (${mb(unusedBytes)})${failed ? `، وفشل ${failed}` : ''}.`);
  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch(async (err) => {
    console.error('[clean] فشل:', err && err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}

module.exports = { isOurBlob, normalize, usedUrls, allBlobs };
