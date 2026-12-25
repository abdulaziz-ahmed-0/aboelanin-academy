#!/usr/bin/env node
/**
 * أبوالعنين أكاديمي — مشغّل المنصة بنقرة واحدة.
 *
 * بيعمل كل خطوات «التشغيل محليًا» اللي في README من الأول لآخر:
 *   1. يتأكد إن Node و npm موجودين.
 *   2. بينزّل حزم السيرفر والواجهة لو مش موجودة (npm run install:all).
 *   3. بيعمل server/.env من server/.env.example لو مش موجود.
 *   4. بيشغّل الداتابيز (npm run db) ويستنى ترد.
 *   5. بيعبّي البيانات التجريبية (npm run seed).
 *   6. بيشغّل السيرفر (4100) والواجهة (5174) ويستنى الصفحة ترد، وبعدها بيفتح المتصفح.
 *
 * الاستخدام:
 *   node start.mjs             التشغيل العادي
 *   node start.mjs --no-open   نفس الحاجة من غير ما يفتح المتصفح
 *
 * الداتابيز:
 *   - لو فيه MongoDB شغال على 127.0.0.1:27017، السكربت بيستخدمه (mongodb://127.0.0.1:27017/aboelanin)
 *     وبيقول كده في النافذة، وبيحفظ البيانات بين التشغيلات.
 *   - لو مفيش، بيشغّل داتابيز في الذاكرة (mongodb-memory-server) للتجربة، وبيوضّح إنها مؤقتة.
 *   - الـ seed بيحصل مرة واحدة بس: لو الداتابيز فاضية. لو فيها بيانات مش بيلمسها.
 *   - لو server/.env فيه MONGODB_URI خارجي، بيستخدمه ومش بيشغّل داتابيز محلية ومش بيعمل seed.
 */

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const isWin = process.platform === 'win32';
const isMac = process.platform === 'darwin';
const OPEN_BROWSER = !process.argv.includes('--no-open');

const SITE_PORT = 5174;
const API_PORT = 4100;
const DB_PORT = 27017;
const SITE_URL = `http://localhost:${SITE_PORT}`;
const API_HEALTH = `http://localhost:${API_PORT}/api/health`;
const TOTAL_STEPS = 6;

const kids = [];
let stopping = false;

/* ------------------------------------------------------------------ output */

const out = (s = '') => process.stdout.write(`${s}\n`);
const step = (n, msg) => out(`\n[${n}/${TOTAL_STEPS}] ${msg}`);
const ok = (msg) => out(`      ✓ ${msg}`);
const note = (msg) => out(`      · ${msg}`);
const warn = (msg) => out(`      ! ${msg}`);

class Stop extends Error {}

function fail(msg, hint) {
  const err = new Stop(msg);
  err.hint = hint;
  return err;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* -------------------------------------------------------------- processes */

function spawnChild(name, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: ROOT,
    shell: isWin, // على ويندوز npm هو npm.cmd، ولازم shell
    detached: !isWin, // على ماك/لينكس بنعمل جروب خاص بيه عشان نقدر نقفله كله مرة واحدة
    ...options,
  });
  child.agentName = name;
  kids.push(child);
  child.on('error', (err) => {
    if (!stopping) warn(`مشكلة في تشغيل ${name}: ${err.message}`);
  });
  return child;
}

function killChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (isWin) {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(-child.pid, 'SIGTERM');
    }
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      /* already gone */
    }
  }
}

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  out('');
  out('بنقفل كل حاجة...');
  for (const child of kids.slice().reverse()) killChild(child);
  setTimeout(() => process.exit(code), 700);
}

/* ----------------------------------------------------------------- checks */

async function tcpOpen(port, timeoutMs = 900) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function httpOk(url, timeoutMs = 2000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok || (res.status >= 200 && res.status < 500);
  } catch {
    return false;
  }
}

async function waitForPort(port, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await tcpOpen(port)) return true;
    await sleep(500);
  }
  throw fail(`${label} مش ردّت على البورت ${port} خلال ${Math.round(timeoutMs / 1000)} ثانية.`);
}

async function waitForHttp(url, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await httpOk(url)) return true;
    await sleep(600);
  }
  throw fail(`${label} مش ردّت على ${url} خلال ${Math.round(timeoutMs / 1000)} ثانية.`);
}

/* ------------------------------------------------------------------- env */

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  const values = {};
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = raw.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) values[match[1]] = match[2].trim();
  }
  return values;
}

function mongoBinaryCached() {
  const home = process.env.HOME || process.env.USERPROFILE || '';
  const candidates = [
    path.join(ROOT, 'node_modules', '.cache', 'mongodb-memory-server'),
    path.join(ROOT, 'server', 'node_modules', '.cache', 'mongodb-memory-server'),
    path.join(home, '.cache', 'mongodb-binaries'),
    path.join(home, 'Library', 'Caches', 'mongodb-binaries'),
    path.join(process.env.LOCALAPPDATA || '', 'mongodb-binaries'),
  ];
  return candidates.some((dir) => {
    try {
      return existsSync(dir) && readdirSync(dir).length > 0;
    } catch {
      return false;
    }
  });
}

/* ------------------------------------------------------------------ steps */

async function checkNode() {
  step(1, 'بنتأكد من Node.js و npm');
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    throw fail(
      `نسخة Node.js اللي عندك قديمة (${process.versions.node}). المنصة محتاجة 18 أو أحدث.`,
      'نزّل النسخة الجديدة (LTS) من https://nodejs.org وبعدها شغّل الملف ده تاني.'
    );
  }
  ok(`Node.js ${process.versions.node}`);

  const version = await new Promise((resolve) => {
    const probe = spawn(isWin ? 'npm' : 'npm', ['--version'], { cwd: ROOT, shell: isWin, stdio: ['ignore', 'pipe', 'ignore'] });
    let text = '';
    probe.stdout.on('data', (chunk) => (text += chunk));
    probe.on('error', () => resolve(null));
    probe.on('close', (code) => resolve(code === 0 ? text.trim() : null));
  });
  if (!version) {
    throw fail('مش لاقي npm على الجهاز.', 'ثبّت Node.js (اللي بييجي معاه npm) من https://nodejs.org وشغّل الملف ده تاني.');
  }
  ok(`npm ${version}`);
}

async function ensureDependencies() {
  step(2, 'بنتأكد من حزم السيرفر والواجهة');
  const serverReady = existsSync(path.join(ROOT, 'server', 'node_modules', 'express'));
  const webReady = existsSync(path.join(ROOT, 'web', 'node_modules', 'vite'));

  if (serverReady && webReady) {
    ok('الحزم متسطّبة خلاص');
    return false;
  }

  note('أول تشغيل: هينزّل الحزم، خد شوية دقايق (مرة واحدة بس).');
  const code = await new Promise((resolve) => {
    const child = spawnChild('install', 'npm', ['run', 'install:all'], { stdio: 'inherit' });
    child.on('close', resolve);
  });
  if (code !== 0) {
    throw fail('تثبيت الحزم وقف بمشكلة.', 'اتأكد إن النت شغال، وبعدها شغّل الملف ده تاني.');
  }
  ok('الحزم اتسطّبت');
  return true;
}

function ensureEnv() {
  step(3, 'بنجهّز ملف الإعدادات server/.env');
  const envPath = path.join(ROOT, 'server', '.env');
  const examplePath = path.join(ROOT, 'server', '.env.example');
  if (existsSync(envPath)) {
    ok('server/.env موجود');
  } else if (existsSync(examplePath)) {
    copyFileSync(examplePath, envPath);
    ok('عملت server/.env من الملف النموذجي');
    const raw = readFileSync(envPath, 'utf8');
    if (/^JWT_SECRET=\s*$/m.test(raw)) {
      writeFileSync(envPath, raw.replace(/^JWT_SECRET=\s*$/m, `JWT_SECRET=${randomBytes(48).toString('hex')}`));
      ok('ولّدت JWT_SECRET خاص بالجهاز (الجلسات بتفضل شغالة بعد ما تقفل وتفتح)');
    }
  } else {
    throw fail('مش لاقي server/.env ولا server/.env.example في فولدر المشروع.');
  }
  const values = readEnvFile(envPath);
  const uri = (values.MONGODB_URI || '').trim();
  const localUri = !uri || /^mongodb:\/\/(127\.0\.0\.1|localhost):27017\//.test(uri);
  return { localUri };
}

async function startDatabase() {
  step(4, 'بنشغّل الداتابيز');
  if (await tcpOpen(DB_PORT)) {
    ok(`لقيت MongoDB شغال على 127.0.0.1:${DB_PORT} — هستخدمه (mongodb://127.0.0.1:${DB_PORT}/aboelanin)`);
    ok('دي الداتابيز المحلية بتاعتك، والبيانات بتتحفظ فيها');
    return { mode: 'external' };
  }

  note('مفيش MongoDB شغال على البورت 27017 — هشغّل داتابيز مؤقتة في الذاكرة للتجربة.');
  const firstTime = !mongoBinaryCached();
  if (firstTime) {
    note('أول تشغيل: MongoDB هيتنزّل مرة واحدة (حوالي ١٢٠ ميجا) وياخد شوية دقايق — استنى من غير ما تقفل النافذة.');
  }

  const child = spawnChild('db', 'npm', ['run', 'db'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let ready = false;
  child.stdout.on('data', (chunk) => {
    const text = chunk.toString();
    process.stdout.write(text.replace(/^/gm, '      | '));
    if (text.includes('[dev-db]')) ready = true;
  });
  child.stderr.on('data', (chunk) => process.stderr.write(chunk.toString().replace(/^/gm, '      | ')));
  child.on('close', (code) => {
    if (!stopping) {
      out('');
      warn(`الداتابيز وقفت (كود ${code}).`);
      shutdown(1);
    }
  });

  const deadline = Date.now() + (firstTime ? 600000 : 180000);
  while (Date.now() < deadline && !ready) {
    if (await tcpOpen(DB_PORT)) {
      ready = true;
      break;
    }
    await sleep(700);
  }
  if (!ready) {
    throw fail(
      'الداتابيز مشتغلتش.',
      'لو النت قطع أثناء تنزيل MongoDB، شغّل الملف تاني وهيكمّل. لو المشكلة مستمرة، افتح server/.env وحط MONGODB_URI لقاعدة عندك.'
    );
  }
  ok(`الداتابيز شغالة على البورت ${DB_PORT} (مؤقتة، في الذاكرة)`);
  return { mode: 'memory' };
}

async function dbHasData() {
  const answer = await new Promise((resolve) => {
    const child = spawnChild('db-status', 'node', ['scripts/db-status.js'], {
      cwd: path.join(ROOT, 'server'),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let text = '';
    child.stdout.on('data', (chunk) => (text += chunk));
    child.on('error', () => resolve('unknown'));
    child.on('close', () => {
      if (text.includes('HAS_DATA=1')) resolve('yes');
      else if (text.includes('HAS_DATA=0')) resolve('no');
      else resolve('unknown');
    });
  });
  return answer;
}

async function seedData({ insideStep = false } = {}) {
  if (insideStep) note('بنعبّي البيانات التجريبية...');
  else step(5, 'بنعبّي البيانات التجريبية');
  const code = await new Promise((resolve) => {
    const child = spawnChild('seed', 'npm', ['run', 'seed'], { stdio: 'inherit' });
    child.on('close', resolve);
  });
  if (code !== 0) {
    throw fail('تعبئة البيانات التجريبية وقفت بمشكلة.', 'شغّل الملف تاني؛ لو كررت، امسح server/.env وشغّل من جديد.');
  }
  ok('البيانات التجريبية جاهزة');
}

async function startApp() {
  step(6, 'بنشغّل السيرفر والواجهة وبعدها بنفتح المتصفح');

  if (await tcpOpen(API_PORT)) {
    throw fail(
      `البورت ${API_PORT} مشغول بحاجة تانية.`,
      'غالبًا فيه نافذة قديمة من المنصة لسه شغالة — اقفلها (أو اقفل النافذة السوداء بتاعتها) وشغّل الملف ده تاني.'
    );
  }

  const api = spawnChild('api', 'npm', ['run', 'api'], { stdio: 'inherit' });
  api.on('close', (code) => {
    if (!stopping) {
      out('');
      warn(`السيرفر وقف (كود ${code}).`);
      shutdown(1);
    }
  });
  await waitForHttp(API_HEALTH, 90000, 'السيرفر');
  ok(`السيرفر شغال على البورت ${API_PORT}`);

  const site = spawnChild('site', 'npm', ['run', 'site'], { stdio: 'inherit' });
  site.on('close', (code) => {
    if (!stopping) {
      out('');
      warn(`الواجهة وقفت (كود ${code}).`);
      shutdown(1);
    }
  });
  await waitForHttp(SITE_URL, 90000, 'الواجهة');
  ok(`الواجهة شغالة على ${SITE_URL}`);
}

function openBrowser(url) {
  if (!OPEN_BROWSER) {
    note('(--no-open) مش هفتح المتصفح');
    return;
  }
  try {
    if (isMac) {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else if (isWin) {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      const opener = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
      opener.on('error', () => note(`مقدرتش أفتح المتصفح لوحده — افتح الرابط ده بنفسك: ${url}`));
      opener.unref();
    }
    ok('فتحت المتصفح على المنصة');
  } catch {
    note(`مقدرتش أفتح المتصفح لوحده — افتح الرابط ده بنفسك: ${url}`);
  }
}

/* ------------------------------------------------------------------- main */

async function main() {
  out('');
  out('==============================================');
  out('   أبوالعنين أكاديمي — تشغيل المنصة محليًا');
  out('==============================================');

  // لو المنصة شغالة خلاص من نافذة تانية، مش محتاج نعيد كل حاجة.
  if (await httpOk(SITE_URL)) {
    out('');
    out(`المنصة شغالة خلاص على ${SITE_URL}`);
    openBrowser(SITE_URL);
    return;
  }

  await checkNode();
  const installedNow = await ensureDependencies();
  const { localUri } = ensureEnv();

  let dbMode = localUri ? 'memory' : 'external-uri';
  if (localUri) {
    const db = await startDatabase();
    dbMode = db.mode;
    if (dbMode === 'memory') {
      await seedData();
    } else {
      step(5, 'بنشوف الداتابيز فيها بيانات ولا لأ');
      const hasData = await dbHasData();
      if (hasData === 'no') {
        note('الداتابيز فاضية — هعبّيها بالبيانات التجريبية أول مرة.');
        await seedData({ insideStep: true });
      } else if (hasData === 'yes') {
        ok('الداتابيز فيها بيانات خلاص — مش هعبّي تجريبي ومش هلمس اللي عندك');
      } else {
        warn('مقدرتش أتأكد إذا كانت فيها بيانات — هستخدمها زي ما هي ومش هعمل seed.');
      }
    }
  } else {
    step(4, 'بنسيب الداتابيز برّه');
    ok('server/.env فيه MONGODB_URI خارجي — هستخدمه ومش هشغّل داتابيز محلية');
    step(5, 'مش هعمل seed');
    ok('عشان ميمسحش بيانات حقيقية على قاعدة موجودة');
  }

  await startApp();

  out('');
  out('==============================================');
  out('  المنصة شغالة ✓');
  out(`  الرابط:        ${SITE_URL}`);
  out('  دخول المستر:   admin@aboelanin.com / Admin12345');
  out('  دخول طالب:     maryam@example.com / Student123');
  out('==============================================');
  if (installedNow) out('  (أول تشغيل — المرة الجاية هتبدأ أسرع)');
  if (dbMode === 'memory') {
    out('  الداتابيز هنا مؤقتة وفي الذاكرة: أي تعديل بتعمله بيتمسح');
    out('  لما تقفل النافذة، والبيانات التجريبية بترجع زي ما هي.');
    out('  عايز بيانات تفضل؟ شغّل MongoDB عندك على 27017 وشغّل الملف تاني.');
  } else if (localUri) {
    out('  بتستخدم MongoDB اللي على جهازك (127.0.0.1:27017) — بياناتك بتتحفظ.');
  }
  out('  عشان توقف كل حاجة: اقفل النافذة دي أو اضغط Ctrl+C.');
  out('');

  openBrowser(SITE_URL);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('SIGHUP', () => shutdown(0));

main().catch((err) => {
  out('');
  if (err instanceof Stop) {
    out(`✗ ${err.message}`);
    if (err.hint) out(`  ${err.hint}`);
  } else {
    out('✗ حصل خطأ مش متوقع أثناء التشغيل:');
    out(`  ${err && err.message ? err.message : err}`);
    out('  جرّب تشغّل الملف تاني، ولو المشكلة كررت ابعت الرسالة اللي فوق.');
  }
  shutdown(1);
});
