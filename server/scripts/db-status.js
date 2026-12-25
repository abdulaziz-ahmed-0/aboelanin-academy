/* هل الداتابيز فيها بيانات خلاص؟
   بيستخدمه start.mjs عشان مايعملش seed فوق بيانات موجودة.
   الاستخدام (من فولدر server): node scripts/db-status.js
   بيطبع HAS_DATA=1 لو فيه أي بيانات، وHAS_DATA=0 لو فاضية. */

const { connect, disconnect } = require('../src/config/db');
const Grade = require('../src/models/Grade');
const User = require('../src/models/User');
const Lesson = require('../src/models/Lesson');

(async () => {
  try {
    await connect();
    const [grades, users, lessons] = await Promise.all([
      Grade.estimatedDocumentCount(),
      User.estimatedDocumentCount(),
      Lesson.estimatedDocumentCount(),
    ]);
    const hasData = grades + users + lessons > 0;
    console.log(`HAS_DATA=${hasData ? 1 : 0}`);
    console.log(`COUNTS=${grades}/${users}/${lessons}`);
    await disconnect();
    process.exit(0);
  } catch (err) {
    console.log('HAS_DATA=unknown');
    console.error(err.message);
    process.exit(0);
  }
})();
