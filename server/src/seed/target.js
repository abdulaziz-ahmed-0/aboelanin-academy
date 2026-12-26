/**
 * Where a seed command is about to write, and whether it is allowed to.
 *
 * `npm run seed` wipes the whole database and builds demo data. Running it against a
 * live database deletes the real content and every real account, so it refuses unless
 * the database is empty or `--force` was passed, and both seed commands print the
 * database name and host before they touch anything.
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const Grade = require('../models/Grade');
const Lesson = require('../models/Lesson');

/** The database the connection is really on, read from the live connection. */
function describeTarget() {
  const { host, port, name } = mongoose.connection;
  const uri = String(process.env.MONGODB_URI || '');
  const kind = uri.startsWith('mongodb+srv') ? 'Atlas' : 'محلي';
  return {
    host: host || 'غير معروف',
    port: port || '',
    database: name || 'غير معروف',
    kind,
  };
}

/** Prints the target so whoever runs the command sees which database it is. */
function printTarget(prefix = '[seed]') {
  const target = describeTarget();
  const where = `${target.host}${target.port ? `:${target.port}` : ''}`;
  console.log(`${prefix} الداتابيز: «${target.database}» على ${where} (${target.kind})`);
  return target;
}

/** What is already in there: a demo seed only makes sense on an empty database. */
async function countsInDatabase() {
  const [users, grades, lessons] = await Promise.all([
    User.countDocuments({}),
    Grade.countDocuments({}),
    Lesson.countDocuments({}),
  ]);
  return { users, grades, lessons, any: users + grades + lessons > 0 };
}

function refusalMessage(counts) {
  return [
    '',
    '[seed] مرفوض: الداتابيز دي فيها داتا بالفعل.',
    `       فيها ${counts.users} حساب و${counts.grades} صف و${counts.lessons} درس.`,
    '       الأمر «npm run seed» للديمو على داتابيز فاضية بس، وبيعمل مسح كامل لكل حاجة:',
    '       المحتوى والحسابات وروابط ولي الأمر — مفيش رجوع بعد المسح.',
    '',
    '       لو عايز تحمّل المحتوى الحقيقي:  npm run seed:import -- content.json',
    '       ولو متأكد إنك عايز تمسح كل حاجة وتبني ديمو:  npm run seed -- --force',
    '',
  ].join('\n');
}

/**
 * Returns { blocked, counts }. Blocked when the database has data and no force.
 * The caller prints the message and stops; nothing is deleted here.
 */
async function guardDemoSeed({ force = false } = {}) {
  const counts = await countsInDatabase();
  if (force || !counts.any) return { blocked: false, counts };
  return { blocked: true, counts };
}

module.exports = { describeTarget, printTarget, countsInDatabase, refusalMessage, guardDemoSeed };
