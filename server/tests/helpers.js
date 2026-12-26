const request = require('supertest');
const createApp = require('../src/app');
const User = require('../src/models/User');
const Grade = require('../src/models/Grade');
const Subject = require('../src/models/Subject');
const Unit = require('../src/models/Unit');
const Section = require('../src/models/Section');
const Lesson = require('../src/models/Lesson');
const Question = require('../src/models/Question');
const Quiz = require('../src/models/Quiz');
const { signToken } = require('../src/middleware/auth');

const app = createApp();
const api = () => request(app);

async function makeUser({ name = 'طالب تجريبي', email = 'student@test.dev', password = 'Password123', role = 'student', grade } = {}) {
  // a test that does not care about the grade gets the first one in the database, which is
  // the tree it just built. Pass grade: null on purpose to test a student with no grade.
  const resolved = grade === undefined ? (role === 'student' ? await Grade.findOne().sort({ _id: 1 }) : null) : grade;
  const user = new User({ name, email, role, grade: resolved ? resolved._id || resolved : null });
  await user.setPassword(password);
  await user.save();
  return { user, token: signToken(user), password };
}

async function makeAdmin(overrides = {}) {
  return makeUser({ name: 'المستر', email: 'admin@test.dev', password: 'Admin12345', role: 'admin', ...overrides });
}

async function makeGrade(slug = 'sec-2') {
  return Grade.create({ slug, title: 'الصف الثاني الثانوي', stage: 'secondary', stageTitle: 'المرحلة الثانوية', order: 1 });
}

async function makeSubject(grade, overrides = {}) {
  return Subject.create({ slug: `subject-${Math.random().toString(36).slice(2, 7)}`, title: 'الفيزياء', grade: grade._id, color: '#4C6FFF', ...overrides });
}

async function makeTree() {
  const grade = await makeGrade();
  const subject = await makeSubject(grade);
  const unit = await Unit.create({ subject: subject._id, title: 'الوحدة الأولى', order: 0 });
  const section = await Section.create({ unit: unit._id, subject: subject._id, kind: 'week', title: 'الأسبوع الأول', order: 0 });
  const lesson = await Lesson.create({
    subject: subject._id,
    unit: unit._id,
    section: section._id,
    title: 'الموقع والإزاحة',
    description: 'درس تجريبي',
    youtubeUrl: 'https://www.youtube.com/watch?v=kqRZv302PN4',
    youtubeId: 'kqRZv302PN4',
    durationMinutes: 40,
    order: 0,
  });
  return { grade, subject, unit, section, lesson };
}

async function makeQuestion(subject, overrides = {}) {
  return Question.create({
    subject: subject._id,
    type: 'mcq',
    text: 'الإزاحة كمية',
    options: ['قياسية', 'متجهة'],
    correctIndex: 1,
    explanation: 'لأنها بتتحدد بمقدار واتجاه',
    ...overrides,
  });
}

async function makeQuiz(subject, questions, overrides = {}) {
  return Quiz.create({
    title: 'كويز تجريبي',
    kind: 'quiz',
    subject: subject._id,
    questions: questions.map((question, order) => ({ question: question._id, points: 1, order })),
    durationMinutes: 10,
    ...overrides,
  });
}

module.exports = { app, api, makeUser, makeAdmin, makeGrade, makeSubject, makeTree, makeQuestion, makeQuiz };
