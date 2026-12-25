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
const { youtubeId } = require('../utils/youtube');
const { token } = require('../utils/random');

const DAY = 24 * 60 * 60 * 1000;

async function run() {
  await connect();
  console.log('[seed] connected');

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

  let counters = { grades: 0, subjects: 0, units: 0, sections: 0, lessons: 0, questions: 0, quizzes: 0 };
  const subjectIndex = new Map();

  for (const gradeData of grades) {
    const grade = await Grade.create({
      slug: gradeData.slug,
      title: gradeData.title,
      stage: gradeData.stage,
      stageTitle: gradeData.stageTitle,
      description: gradeData.description,
      order: gradeData.order,
    });
    counters.grades += 1;

    for (const [subjectOrder, subjectData] of gradeData.subjects.entries()) {
      const subject = await Subject.create({
        slug: subjectData.slug,
        title: subjectData.title,
        grade: grade._id,
        color: subjectData.color,
        description: subjectData.description,
        order: subjectOrder,
      });
      counters.subjects += 1;

      // the question bank for this subject, built once
      const bank = [];
      for (const question of subjectData.questions || []) {
        const doc = await Question.create({
          subject: subject._id,
          type: question.type,
          text: question.text,
          options: question.type === 'truefalse' ? ['صح', 'غلط'] : question.options || [],
          correctIndex: question.type === 'mcq' ? question.correctIndex : null,
          correctBoolean: question.type === 'truefalse' ? question.correctBoolean : null,
          acceptedAnswers: question.type === 'fill' ? question.acceptedAnswers || [] : [],
          explanation: question.explanation || '',
        });
        bank.push(doc);
        counters.questions += 1;
      }

      let lessonOrder = 0;
      for (const [unitOrder, unitData] of (subjectData.units || []).entries()) {
        const unit = await Unit.create({
          subject: subject._id,
          title: unitData.title,
          description: unitData.description,
          order: unitOrder,
        });
        counters.units += 1;

        for (const [sectionOrder, sectionData] of (unitData.sections || []).entries()) {
          const section = await Section.create({
            unit: unit._id,
            subject: subject._id,
            kind: sectionData.kind,
            title: sectionData.title,
            description: sectionData.description,
            order: sectionOrder,
          });
          counters.sections += 1;

          for (const lessonData of sectionData.lessons || []) {
            const id = lessonData.youtubeId || youtubeId(lessonData.youtubeUrl);
            await Lesson.create({
              subject: subject._id,
              unit: unit._id,
              section: section._id,
              title: lessonData.title,
              description: lessonData.description,
              youtubeUrl: id ? `https://www.youtube.com/watch?v=${id}` : '',
              youtubeId: id,
              pdfUrl: lessonData.pdfUrl || '',
              durationMinutes: lessonData.durationMinutes || 0,
              order: lessonOrder,
              isPublished: true,
            });
            lessonOrder += 1;
            counters.lessons += 1;
          }

          for (const [quizOrder, quizData] of (sectionData.quizzes || []).entries()) {
            const questions = (quizData.q || [])
              .map((index, order) => (bank[index] ? { question: bank[index]._id, points: 1, order } : null))
              .filter(Boolean);
            await Quiz.create({
              title: quizData.title,
              description: quizData.description || '',
              kind: quizData.kind,
              subject: subject._id,
              unit: unit._id,
              section: section._id,
              questions,
              durationMinutes: quizData.durationMinutes || 0,
              solutionVideoId: quizData.solutionVideoId ? youtubeId(quizData.solutionVideoId) : '',
              solutionVideoUrl: quizData.solutionVideoId ? `https://www.youtube.com/watch?v=${youtubeId(quizData.solutionVideoId)}` : '',
              solutionNote: quizData.solutionNote || '',
              order: quizOrder,
            });
            counters.quizzes += 1;
          }
        }
      }

      for (const [quizOrder, quizData] of (subjectData.exams || []).entries()) {
        const questions = (quizData.q || [])
          .map((index, order) => (bank[index] ? { question: bank[index]._id, points: 1, order } : null))
          .filter(Boolean);
        await Quiz.create({
          title: quizData.title,
          description: quizData.description || '',
          kind: quizData.kind || 'exam',
          subject: subject._id,
          questions,
          durationMinutes: quizData.durationMinutes || 0,
          isFreeForAll: Boolean(quizData.free),
          windowFrom: quizData.free ? new Date() : null,
          windowTo: quizData.free ? new Date(Date.now() + (quizData.windowDays || 7) * DAY) : null,
          solutionVideoId: quizData.solutionVideoId ? youtubeId(quizData.solutionVideoId) : '',
          solutionNote: quizData.solutionNote || '',
          order: quizOrder,
        });
        counters.quizzes += 1;
      }

      subjectIndex.set(subjectData.slug, { subject, grade, bank });
    }
  }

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
