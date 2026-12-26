/* Seeds grades, subjects, units, sections, lessons, the question bank, quizzes,
   homework, exams, accounts and a little realistic activity. */
const { connect, disconnect } = require('../config/db');
const Grade = require('../models/Grade');
const Subject = require('../models/Subject');
const Unit = require('../models/Unit');
const Section = require('../models/Section');
const Lesson = require('../models/Lesson');
const Question = require('../models/Question');
const Quiz = require('../models/Quiz');
const Attempt = require('../models/Attempt');
const User = require('../models/User');
const LessonProgress = require('../models/LessonProgress');
const ParentLink = require('../models/ParentLink');
const grades = require('./content');
const build = require('./build');
const { token } = require('../utils/random');
const { printTarget, guardDemoSeed, refusalMessage } = require('./target');

const DAY = 24 * 60 * 60 * 1000;

async function run() {
  const force = process.argv.slice(2).includes('--force');
  await connect();
  console.log('[seed] connected');
  printTarget('[seed]');

  // a live database must not be wiped by a demo command that someone typed by mistake
  const guard = await guardDemoSeed({ force });
  if (guard.blocked) {
    console.error(refusalMessage(guard.counts));
    await disconnect();
    process.exit(1);
  }

  await Promise.all([
    Grade.deleteMany({}),
    Subject.deleteMany({}),
    Unit.deleteMany({}),
    Section.deleteMany({}),
    Lesson.deleteMany({}),
    Question.deleteMany({}),
    Quiz.deleteMany({}),
    Attempt.deleteMany({}),
    User.deleteMany({}),
    LessonProgress.deleteMany({}),
    ParentLink.deleteMany({}),
  ]);

  const { counters, subjectIndex } = await build.createContent(grades);
  console.log('[seed] content', counters);

  // ---------------------------------------------------------------- accounts
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (process.env.NODE_ENV === 'production' && (!adminEmail || adminPassword.length < 10)) {
    throw new Error(
      'Seeding a production database needs ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters). ' +
        'The demo admin in this repo is for local development only.'
    );
  }
  const admin = new User({
    name: process.env.ADMIN_NAME || 'محمد أبوالعنين',
    email: adminEmail || 'admin@aboelanin.com',
    phone: '01000000000',
    role: 'admin',
    avatarColor: '#1F6F8B',
  });
  await admin.setPassword(adminPassword || 'Admin12345');
  await admin.save();

  const students = [];
  const studentSeed = [
    { name: 'مريم أحمد', email: 'maryam@example.com', grade: 'sec-2', phone: '01011112222' },
    { name: 'يوسف سامي', email: 'youssef@example.com', grade: 'prep-3', phone: '01122223333' },
    { name: 'سلمى محمود', email: 'salma@example.com', grade: 'sec-3', phone: '01233334444' },
  ];

  for (const entry of studentSeed) {
    const grade = await Grade.findOne({ slug: entry.grade });
    const student = new User({ name: entry.name, email: entry.email, phone: entry.phone, grade: grade ? grade._id : null });
    await student.setPassword('Student123');
    await student.save();
    students.push(student);
  }
  console.log('[seed] accounts: 1 admin, ' + students.length + ' students');

  // ------------------------------------------------- realistic student activity
  const physics = subjectIndex.get('sec-2-physics');
  const prepScience = subjectIndex.get('prep-3-science');
  const sec3Chem = subjectIndex.get('sec-3-chemistry');

  if (physics) {
    const lessons = await Lesson.find({ subject: physics.subject._id }).sort({ order: 1 });
    const quiz = await Quiz.findOne({ subject: physics.subject._id, kind: 'quiz' });
    const homework = await Quiz.findOne({ subject: physics.subject._id, kind: 'homework' });

    // مريم watched two lessons and did the quiz twice
    if (lessons[0]) {
      await LessonProgress.create({
        user: students[0]._id,
        lesson: lessons[0]._id,
        subject: physics.subject._id,
        section: lessons[0].section,
        watchedPercent: 100,
        watchedSeconds: 2640,
        completed: true,
        lastWatchedAt: new Date(Date.now() - 3 * DAY),
      });
    }
    if (lessons[1]) {
      await LessonProgress.create({
        user: students[0]._id,
        lesson: lessons[1]._id,
        subject: physics.subject._id,
        section: lessons[1].section,
        watchedPercent: 62,
        watchedSeconds: 1370,
        completed: false,
        lastWatchedAt: new Date(Date.now() - 2 * DAY),
      });
    }

    if (quiz) {
      const questions = await Question.find({ _id: { $in: quiz.questions.map((q) => q.question) } });
      const questionStats = new Map();
      for (const [index, percent] of [67, 100].entries()) {
        const answers = quiz.questions.map((entry, position) => {
          const question = questions.find((row) => String(row._id) === String(entry.question));
          const correct = index === 1 ? true : position < 2;
          return {
            question: entry.question,
            value: question.type === 'mcq' ? String(question.correctIndex) : question.type === 'truefalse' ? 'true' : 'السرعة',
            isCorrect: correct,
            points: correct ? 1 : 0,
            maxPoints: 1,
          };
        });
        for (const answer of answers) {
          const row = questionStats.get(String(answer.question)) || { answered: 0, correct: 0 };
          row.answered += 1;
          if (answer.isCorrect) row.correct += 1;
          questionStats.set(String(answer.question), row);
        }
        const score = answers.filter((a) => a.isCorrect).length;
        await Attempt.create({
          user: students[0]._id,
          quiz: quiz._id,
          subject: physics.subject._id,
          answers,
          score,
          totalPoints: answers.length,
          percent: Math.round((score / answers.length) * 100),
          status: 'submitted',
          startedAt: new Date(Date.now() - (index + 1) * DAY),
          submittedAt: new Date(Date.now() - (index + 1) * DAY + 9 * 60 * 1000),
          secondsSpent: 540,
        });
      }

      // the seeded attempts go straight into the database, so the per-question
      // answered/correct counters that a real submit keeps up to date are set here
      await Promise.all(
        [...questionStats.entries()].map(([questionId, row]) =>
          Question.updateOne({ _id: questionId }, { $inc: { timesAnswered: row.answered, timesCorrect: row.correct } })
        )
      );
    }

    if (homework) {
      await Attempt.create({
        user: students[0]._id,
        quiz: homework._id,
        subject: physics.subject._id,
        answers: [],
        score: 0,
        totalPoints: homework.questions.length,
        percent: 0,
        status: 'in_progress',
        startedAt: new Date(Date.now() - 60 * 60 * 1000),
      });
    }

    await ParentLink.create({ token: token(18), student: students[0]._id, label: 'والد مريم' });
  }

  if (prepScience) {
    const lessons = await Lesson.find({ subject: prepScience.subject._id }).sort({ order: 1 });
    if (lessons[0]) {
      await LessonProgress.create({
        user: students[1]._id,
        lesson: lessons[0]._id,
        subject: prepScience.subject._id,
        section: lessons[0].section,
        watchedPercent: 100,
        watchedSeconds: 2520,
        completed: true,
        lastWatchedAt: new Date(Date.now() - 1 * DAY),
      });
    }
  }

  if (sec3Chem) {
    const lessons = await Lesson.find({ subject: sec3Chem.subject._id }).sort({ order: 1 });
    if (lessons[0]) {
      await LessonProgress.create({
        user: students[2]._id,
        lesson: lessons[0]._id,
        subject: sec3Chem.subject._id,
        section: lessons[0].section,
        watchedPercent: 88,
        watchedSeconds: 2400,
        completed: false,
        lastWatchedAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
      });
    }
  }

  console.log('[seed] activity seeded');
  console.log(`       المستر: ${adminEmail || 'admin@aboelanin.com'} (${adminPassword ? 'بكلمة السر اللي في البيئة' : 'Admin12345'})`);
  console.log('       طالب:   maryam@example.com / Student123');
  console.log('[seed] done');

  await disconnect();
}

run().catch(async (err) => {
  console.error('[seed] failed:', err.message);
  await disconnect().catch(() => {});
  process.exit(1);
});
