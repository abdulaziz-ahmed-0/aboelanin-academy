/* Builds the teaching content from one plain structure:
   grade -> subject -> (question bank) -> unit -> section -> lessons + quizzes, plus the
   subject's exams.

   Both the demo seed (seed/run.js) and the JSON importer (seed/import.js) create their
   content through here, so a lesson saved from a JSON file behaves exactly like one saved
   from the admin area - including a Facebook or Vimeo video link.
*/
const Grade = require('../models/Grade');
const Subject = require('../models/Subject');
const Unit = require('../models/Unit');
const Section = require('../models/Section');
const Lesson = require('../models/Lesson');
const Question = require('../models/Question');
const Quiz = require('../models/Quiz');
const { parseVideo } = require('../utils/video');

const DAY = 24 * 60 * 60 * 1000;

/** The video fields of a lesson, from `videoUrl`, `youtubeUrl` or a bare `youtubeId`. */
function videoFields(lessonData) {
  const parsed = parseVideo(lessonData.videoUrl || lessonData.youtubeUrl || lessonData.youtubeId || '');
  return {
    videoUrl: parsed.url,
    videoProvider: parsed.provider,
    videoId: parsed.id,
    videoHash: parsed.hash,
    // the legacy pair follows a YouTube link only
    youtubeUrl: parsed.provider === 'youtube' ? parsed.url : '',
    youtubeId: parsed.provider === 'youtube' ? parsed.id : '',
  };
}

function questionFields(subjectId, question) {
  const type = question.type;
  return {
    subject: subjectId,
    type,
    text: question.text,
    options: type === 'truefalse' ? ['صح', 'غلط'] : question.options || [],
    correctIndex: type === 'mcq' ? question.correctIndex : null,
    correctBoolean: type === 'truefalse' ? question.correctBoolean : null,
    acceptedAnswers: type === 'fill' ? question.acceptedAnswers || [] : [],
    explanation: question.explanation || '',
    difficulty: question.difficulty || 'medium',
    images: Array.isArray(question.images) ? question.images.filter(Boolean).slice(0, 4) : [],
  };
}

/**
 * A quiz points at the subject's question bank with `q: [0, 2]` (or `[{ index: 0, points: 2 }]`),
 * and it may also carry the questions themselves: a full question object is created in the
 * subject's bank and used right away, so a file can ship a quiz without numbering the bank.
 */
async function quizQuestions(quizData, bank, subjectId) {
  const refs = Array.isArray(quizData.q) ? quizData.q : Array.isArray(quizData.questions) ? quizData.questions : [];
  const out = [];

  for (const [order, ref] of refs.entries()) {
    if (typeof ref === 'number' || (typeof ref === 'string' && /^\d+$/.test(ref))) {
      const entry = bank[Number(ref)];
      if (entry) out.push({ question: entry._id, points: 1, order });
      continue;
    }
    if (!ref || typeof ref !== 'object') continue;

    if (Number.isInteger(ref.index) && bank[ref.index]) {
      out.push({ question: bank[ref.index]._id, points: Number(ref.points) || 1, order });
      continue;
    }
    if (ref.text && ref.type) {
      const doc = await Question.create(questionFields(subjectId, ref));
      bank.push(doc);
      out.push({ question: doc._id, points: Number(ref.points) || 1, order });
    }
  }

  return out;
}

function solutionFields(quizData) {
  const parsed = parseVideo(quizData.solutionVideoUrl || quizData.solutionVideoId || '');
  return {
    solutionVideoId: parsed.provider === 'youtube' ? parsed.id : '',
    solutionVideoUrl: parsed.provider === 'youtube' ? parsed.url : '',
    solutionNote: quizData.solutionNote || '',
  };
}

async function quizFields(quizData, subjectId, extra, bank) {
  const free = Boolean(quizData.free || quizData.isFreeForAll);
  return {
    title: quizData.title,
    description: quizData.description || '',
    kind: quizData.kind,
    subject: subjectId,
    ...extra,
    questions: await quizQuestions(quizData, bank, subjectId),
    durationMinutes: quizData.durationMinutes || 0,
    attemptsAllowed: quizData.attemptsAllowed || 0,
    // a public trial exam usually should not count towards a student's grade
    countsTowardsGrade: quizData.countsTowardsGrade === undefined ? true : Boolean(quizData.countsTowardsGrade),
    showAnswers: quizData.showAnswers === undefined ? true : Boolean(quizData.showAnswers),
    ...solutionFields(quizData),
    isFreeForAll: free,
    // explicit dates win; a free exam with a windowDays opens now for that many days;
    // a free exam with neither stays open, so a public trial never closes by itself
    windowFrom: quizData.windowFrom ? new Date(quizData.windowFrom) : free && Number(quizData.windowDays) > 0 ? new Date() : null,
    windowTo: quizData.windowTo
      ? new Date(quizData.windowTo)
      : free && Number(quizData.windowDays) > 0
        ? new Date(Date.now() + Number(quizData.windowDays) * DAY)
        : null,
  };
}

async function createContent(grades) {
  const counters = { grades: 0, subjects: 0, units: 0, sections: 0, lessons: 0, questions: 0, quizzes: 0 };
  const subjectIndex = new Map();

  for (const gradeData of grades) {
    const grade = await Grade.create({
      slug: gradeData.slug,
      title: gradeData.title,
      stage: gradeData.stage,
      stageTitle: gradeData.stageTitle,
      description: gradeData.description || '',
      order: gradeData.order || 0,
    });
    counters.grades += 1;

    for (const [subjectOrder, subjectData] of (gradeData.subjects || []).entries()) {
      const subject = await Subject.create({
        slug: subjectData.slug,
        title: subjectData.title,
        grade: grade._id,
        color: subjectData.color || '#1F6F8B',
        description: subjectData.description || '',
        order: subjectOrder,
      });
      counters.subjects += 1;

      // the question bank for this subject, built once
      const bank = [];
      for (const question of subjectData.questions || []) {
        const doc = await Question.create(questionFields(subject._id, question));
        bank.push(doc);
        counters.questions += 1;
      }

      let lessonOrder = 0;
      for (const [unitOrder, unitData] of (subjectData.units || []).entries()) {
        const unit = await Unit.create({
          subject: subject._id,
          title: unitData.title,
          description: unitData.description || '',
          term: ['first', 'second'].includes(unitData.term) ? unitData.term : 'both',
          order: unitOrder,
        });
        counters.units += 1;

        for (const [sectionOrder, sectionData] of (unitData.sections || []).entries()) {
          const section = await Section.create({
            unit: unit._id,
            subject: subject._id,
            kind: sectionData.kind || 'week',
            title: sectionData.title,
            description: sectionData.description || '',
            order: sectionOrder,
          });
          counters.sections += 1;

          for (const lessonData of sectionData.lessons || []) {
            const lessonDoc = await Lesson.create({
              subject: subject._id,
              unit: unit._id,
              section: section._id,
              title: lessonData.title,
              description: lessonData.description || '',
              ...videoFields(lessonData),
              videoPending: Boolean(lessonData.videoPending),
              pdfUrl: lessonData.pdfUrl || '',
              pdf: lessonData.pdf || null,
              resources: (lessonData.resources || [])
                .filter((entry) => entry && String(entry.url || '').trim())
                .map((entry) => ({
                  label: String(entry.label || '').trim(),
                  url: String(entry.url).trim(),
                  type: ['link', 'image', 'pdf'].includes(entry.type) ? entry.type : 'link',
                  filename: String(entry.filename || '').slice(0, 200),
                  size: Math.max(0, Number(entry.size) || 0),
                })),
              durationMinutes: lessonData.durationMinutes || 0,
              order: lessonOrder,
              isPublished: lessonData.isPublished === undefined ? true : Boolean(lessonData.isPublished),
            });
            lessonOrder += 1;
            counters.lessons += 1;

            // a lesson can carry its own quiz and homework, shown on the lesson page only
            const lessonQuizzes = Array.isArray(lessonData.quizzes)
              ? lessonData.quizzes
              : [lessonData.quiz, lessonData.homework].filter(Boolean);
            for (const [quizOrder, quizData] of lessonQuizzes.entries()) {
              await Quiz.create(
                await quizFields(
                  { kind: 'quiz', ...quizData },
                  subject._id,
                  { unit: unit._id, section: section._id, lesson: lessonDoc._id, order: quizOrder },
                  bank
                )
              );
              counters.quizzes += 1;
            }
          }

          for (const [quizOrder, quizData] of (sectionData.quizzes || []).entries()) {
            await Quiz.create(
              await quizFields(quizData, subject._id, { unit: unit._id, section: section._id, order: quizOrder }, bank)
            );
            counters.quizzes += 1;
          }
        }
      }

      for (const [quizOrder, quizData] of (subjectData.exams || []).entries()) {
        await Quiz.create(
          await quizFields({ kind: 'exam', ...quizData }, subject._id, { order: quizOrder }, bank)
        );
        counters.quizzes += 1;
      }

      subjectIndex.set(subjectData.slug, { subject, grade, bank });
    }
  }

  return { counters, subjectIndex };
}

module.exports = { createContent, videoFields };
