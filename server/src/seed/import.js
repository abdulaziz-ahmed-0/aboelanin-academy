/* Imports the whole curriculum from one JSON file, with one command.

     node src/seed/import.js content.json              # replace the teaching content
     node src/seed/import.js content.json --dry-run    # check the file, change nothing

   The file is either an array of grades or `{ "grades": [...] }` with the same shape the
   admin area writes: grade -> subjects -> (question bank) -> units -> sections -> lessons
   and quizzes, plus the subject's exams.

   What it deletes: grades, subjects, units, sections, lessons, questions, quizzes, the
   attempts that pointed at those quizzes and the lesson progress. What it never touches:
   the accounts (the teacher's admin login and every student) and the parent links.
   A student's grade is re-linked by slug; anyone whose grade is not in the new file is
   listed at the end so the teacher can move them.

   The whole file is checked before anything is deleted: a broken row stops the run with
   the exact place in the file, and the database stays as it was.
*/
const fs = require('fs');
const path = require('path');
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
const { SECTION_KINDS } = require('../models/Section');
const { QUIZ_KINDS } = require('../models/Quiz');
const { QUESTION_TYPES } = require('../models/Question');
const { parseVideo } = require('../utils/video');
const { createContent } = require('./build');

const STAGES = ['prep', 'secondary'];

function text(value) {
  return String(value === undefined || value === null ? '' : value).trim();
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Every problem in the file, with its exact place, so nothing is half-imported. */
function validateFile(grades) {
  const problems = [];
  const gradeSlugs = new Set();
  const subjectSlugs = new Set();

  if (!Array.isArray(grades) || grades.length === 0) {
    problems.push('الملف لازم يكون مصفوفة فيها مرحلة واحدة على الأقل (أو { "grades": [...] })');
    return problems;
  }

  grades.forEach((grade, gradeIndex) => {
    const at = `grades[${gradeIndex}]`;
    if (!isObject(grade)) return problems.push(`${at}: لازم يكون كائن`);
    const slug = text(grade.slug);
    if (!slug) problems.push(`${at}.slug: مطلوب (معرّف المرحلة زي "sec-2")`);
    else if (gradeSlugs.has(slug)) problems.push(`${at}.slug: مكرر ("${slug}")`);
    else gradeSlugs.add(slug);
    if (!text(grade.title)) problems.push(`${at}.title: اسم المرحلة مطلوب`);
    if (!STAGES.includes(text(grade.stage))) problems.push(`${at}.stage: لازم يكون prep أو secondary`);
    if (!text(grade.stageTitle)) problems.push(`${at}.stageTitle: اسم المرحلة العام مطلوب (زي "المرحلة الثانوية")`);

    // a grade with no subjects is a real state: the platform shows it as "قريب" and the
    // teacher fills it later, so an empty list is allowed and only a wrong shape is refused
    if (grade.subjects !== undefined && !Array.isArray(grade.subjects)) {
      problems.push(`${at}.subjects: لازم تكون مصفوفة (وسيبها فاضية [] لو الصف من غير مواد لسه)`);
    }
    const subjects = Array.isArray(grade.subjects) ? grade.subjects : [];

    subjects.forEach((subject, subjectIndex) => {
      const subjectAt = `${at}.subjects[${subjectIndex}]`;
      if (!isObject(subject)) return problems.push(`${subjectAt}: لازم يكون كائن`);
      const subjectSlug = text(subject.slug);
      if (!subjectSlug) problems.push(`${subjectAt}.slug: مطلوب (زي "sec-2-physics")`);
      else if (subjectSlugs.has(subjectSlug)) problems.push(`${subjectAt}.slug: مكرر ("${subjectSlug}")`);
      else subjectSlugs.add(subjectSlug);
      if (!text(subject.title)) problems.push(`${subjectAt}.title: اسم المادة مطلوب`);

      const questionProblems = (question, questionAt) => {
        if (!isObject(question)) return problems.push(`${questionAt}: لازم يكون كائن`);
        const type = text(question.type);
        if (!QUESTION_TYPES.includes(type)) problems.push(`${questionAt}.type: لازم يكون ${QUESTION_TYPES.join(' أو ')}`);
        if (text(question.text).length < 5) problems.push(`${questionAt}.text: نص السؤال مطلوب`);
        if (type === 'mcq') {
          const options = Array.isArray(question.options) ? question.options.filter((option) => text(option)) : [];
          if (options.length < 2) problems.push(`${questionAt}.options: اختيارين على الأقل`);
          const correct = Number(question.correctIndex);
          if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) {
            problems.push(`${questionAt}.correctIndex: رقم الاختيار الصحيح (من 0)`);
          }
        }
        if (type === 'truefalse' && typeof question.correctBoolean !== 'boolean') {
          problems.push(`${questionAt}.correctBoolean: true أو false`);
        }
        if (type === 'fill') {
          const answers = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers.filter((answer) => text(answer)) : [];
          if (answers.length === 0) problems.push(`${questionAt}.acceptedAnswers: إجابة مقبولة واحدة على الأقل`);
        }
      };

      const bank = Array.isArray(subject.questions) ? subject.questions : [];
      bank.forEach((question, questionIndex) => questionProblems(question, `${subjectAt}.questions[${questionIndex}]`));

      const quizProblems = (list, listAt) => {
        (Array.isArray(list) ? list : []).forEach((quiz, quizIndex) => {
          const quizAt = `${listAt}[${quizIndex}]`;
          if (!isObject(quiz)) return problems.push(`${quizAt}: لازم يكون كائن`);
          if (!text(quiz.title)) problems.push(`${quizAt}.title: اسم الكويز مطلوب`);
          if (quiz.kind !== undefined && !QUIZ_KINDS.includes(text(quiz.kind))) {
            problems.push(`${quizAt}.kind: لازم يكون ${QUIZ_KINDS.join(' أو ')}`);
          }
          const refs = Array.isArray(quiz.q) ? quiz.q : Array.isArray(quiz.questions) ? quiz.questions : [];
          if (refs.length === 0) problems.push(`${quizAt}.q: لازم سؤال واحد على الأقل (أرقام من بنك أسئلة المادة)`);
          refs.forEach((ref, refIndex) => {
            if (isObject(ref) && ref.text && ref.type) {
              questionProblems(ref, `${quizAt}.q[${refIndex}]`);
              return;
            }
            const index = isObject(ref) ? ref.index : ref;
            if (!Number.isInteger(Number(index)) || !bank[Number(index)]) {
              problems.push(`${quizAt}.q[${refIndex}]: "${index}" مش موجود في أسئلة المادة (${bank.length} سؤال)`);
            }
          });
          if (quiz.solutionVideoUrl || quiz.solutionVideoId) {
            const solution = parseVideo(quiz.solutionVideoUrl || quiz.solutionVideoId);
            if (solution.provider !== 'youtube') {
              problems.push(`${quizAt}.solutionVideoUrl: فيديو الحل لازم يكون يوتيوب`);
            }
          }
        });
      };

      quizProblems(subject.exams, `${subjectAt}.exams`);

      (Array.isArray(subject.units) ? subject.units : []).forEach((unit, unitIndex) => {
        const unitAt = `${subjectAt}.units[${unitIndex}]`;
        if (!isObject(unit)) return problems.push(`${unitAt}: لازم يكون كائن`);
        if (!text(unit.title)) problems.push(`${unitAt}.title: اسم الوحدة مطلوب`);
        if (unit.term !== undefined && !['first', 'second', 'both'].includes(text(unit.term))) {
          problems.push(`${unitAt}.term: لازم يكون first أو second أو both`);
        }

        (Array.isArray(unit.sections) ? unit.sections : []).forEach((section, sectionIndex) => {
          const sectionAt = `${unitAt}.sections[${sectionIndex}]`;
          if (!isObject(section)) return problems.push(`${sectionAt}: لازم يكون كائن`);
          if (!text(section.title)) problems.push(`${sectionAt}.title: اسم القسم مطلوب`);
          if (section.kind !== undefined && !SECTION_KINDS.includes(text(section.kind))) {
            problems.push(`${sectionAt}.kind: لازم يكون ${SECTION_KINDS.join(' أو ')}`);
          }

          (Array.isArray(section.lessons) ? section.lessons : []).forEach((lesson, lessonIndex) => {
            const lessonAt = `${sectionAt}.lessons[${lessonIndex}]`;
            if (!isObject(lesson)) return problems.push(`${lessonAt}: لازم يكون كائن`);
            if (text(lesson.title).length < 3) problems.push(`${lessonAt}.title: عنوان الدرس مطلوب`);
            const link = lesson.videoUrl || lesson.youtubeUrl || lesson.youtubeId || '';
            const parsed = parseVideo(link);
            if (link && !parsed.provider) {
              problems.push(`${lessonAt}.videoUrl: "${text(link)}" مش لينك يوتيوب ولا فيسبوك ولا فيميو`);
            }
            if (!parsed.provider && lesson.videoPending !== true) {
              problems.push(`${lessonAt}: لازم لينك فيديو مدعوم، أو videoPending: true لو الفيديو هيتسجل بعدين`);
            }

            // a lesson can carry its own quiz and homework, shown on that lesson only
            const own = Array.isArray(lesson.quizzes)
              ? lesson.quizzes
              : [lesson.quiz, lesson.homework].filter(Boolean);
            quizProblems(own, `${lessonAt}.quizzes`);
          });

          quizProblems(section.quizzes, `${sectionAt}.quizzes`);
        });
      });
    });
  });

  return problems;
}

function countContent(grades) {
  const counts = { grades: 0, subjects: 0, units: 0, sections: 0, lessons: 0, questions: 0, quizzes: 0 };
  for (const grade of grades) {
    counts.grades += 1;
    for (const subject of grade.subjects || []) {
      counts.subjects += 1;
      counts.questions += (subject.questions || []).length;
      counts.quizzes += (subject.exams || []).length;
      counts.questions += (subject.exams || []).reduce((sum, exam) => sum + (exam.questions || []).length, 0);
      for (const unit of subject.units || []) {
        counts.units += 1;
        for (const section of unit.sections || []) {
          counts.sections += 1;
          counts.quizzes += (section.quizzes || []).length;
          for (const lesson of section.lessons || []) {
            counts.lessons += 1;
            const own = Array.isArray(lesson.quizzes) ? lesson.quizzes : [lesson.quiz, lesson.homework].filter(Boolean);
            for (const quiz of own) {
              counts.quizzes += 1;
              counts.questions += (quiz.questions || []).length;
            }
          }
        }
      }
    }
  }
  return counts;
}

async function run() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const file = args.find((arg) => !arg.startsWith('-'));

  if (!file) {
    console.error('استخدم: node src/seed/import.js content.json [--dry-run]');
    process.exit(1);
  }

  const fullPath = path.resolve(process.cwd(), file);
  let raw;
  try {
    raw = fs.readFileSync(fullPath, 'utf8');
  } catch (err) {
    console.error(`[import] مش قادر أقرا الملف: ${fullPath} (${err.code || err.message})`);
    process.exit(1);
  }

  let parsedFile;
  try {
    parsedFile = JSON.parse(raw);
  } catch (err) {
    console.error(`[import] الملف مش JSON صحيح: ${err.message}`);
    process.exit(1);
  }

  const grades = Array.isArray(parsedFile) ? parsedFile : parsedFile && parsedFile.grades;
  const problems = validateFile(grades);
  if (problems.length) {
    console.error(`[import] الملف فيه ${problems.length} مشكلة، ومحصلش أي تغيير في الداتابيز:`);
    problems.slice(0, 40).forEach((problem) => console.error(`  • ${problem}`));
    if (problems.length > 40) console.error(`  … و${problems.length - 40} مشكلة كمان`);
    process.exit(1);
  }

  const counts = countContent(grades);
  console.log('[import] الملف سليم:', counts);

  if (dryRun) {
    console.log('[import] فحص بس (--dry-run) — مفيش أي حاجة اتغيرت');
    return;
  }

  await connect();
  console.log('[import] متوصل بالداتابيز');
  // which database is really being written: the URI can point at Atlas without anyone
  // noticing, and this command replaces the teaching content
  require('./target').printTarget('[import]');

  // remember which grade each student is in before the old grades go away
  const oldGrades = await Grade.find({}, 'slug').lean();
  const slugById = new Map(oldGrades.map((grade) => [String(grade._id), grade.slug]));
  const usersBefore = await User.countDocuments({});

  await Promise.all([
    Grade.deleteMany({}),
    Subject.deleteMany({}),
    Unit.deleteMany({}),
    Section.deleteMany({}),
    Lesson.deleteMany({}),
    Question.deleteMany({}),
    Quiz.deleteMany({}),
    Attempt.deleteMany({}),
    LessonProgress.deleteMany({}),
  ]);
  console.log('[import] المحتوى القديم اتشال (الحسابات زي ما هي)');

  await createContent(grades);
  // read the numbers back from the database: that is what the teacher will see
  const created = {
    grades: await Grade.countDocuments(),
    subjects: await Subject.countDocuments(),
    units: await Unit.countDocuments(),
    sections: await Section.countDocuments(),
    lessons: await Lesson.countDocuments(),
    questions: await Question.countDocuments(),
    quizzes: await Quiz.countDocuments(),
  };
  console.log('[import] المحتوى الجديد:', created);

  // students keep their account; their grade follows the slug of the new file
  const newGrades = await Grade.find({}, 'slug').lean();
  const idBySlug = new Map(newGrades.map((grade) => [grade.slug, String(grade._id)]));
  const students = await User.find({ grade: { $ne: null } }, 'name email grade').lean();
  const moved = [];
  const stranded = [];

  for (const student of students) {
    const slug = slugById.get(String(student.grade));
    const newId = slug ? idBySlug.get(slug) : null;
    if (newId) {
      if (String(student.grade) !== newId) await User.updateOne({ _id: student._id }, { $set: { grade: newId } });
      moved.push(student.email);
    } else {
      await User.updateOne({ _id: student._id }, { $set: { grade: null } });
      stranded.push(`${student.name} <${student.email}>${slug ? ` — كان في ${slug}` : ''}`);
    }
  }

  console.log(`[import] الحسابات: ${usersBefore} حساب زي ما هو (منهم ${moved.length} طالب اتظبط صفّه)`);
  if (stranded.length) {
    console.warn(`[import] ${stranded.length} طالب صفّه مش في الملف الجديد، فبقى فاضي (حدّده من الأدمن):`);
    stranded.forEach((row) => console.warn(`  • ${row}`));
  }
  console.log('[import] تم');

  await disconnect();
}

run().catch(async (err) => {
  console.error('[import] فشل:', err.message);
  await disconnect().catch(() => {});
  process.exit(1);
});
