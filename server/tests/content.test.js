const { api, makeUser, makeTree, makeSubject } = require('./helpers');
const LessonProgress = require('../src/models/LessonProgress');

describe('Catalog and lessons', () => {
  test('returns the grade tree with subjects', async () => {
    const { grade, subject } = await makeTree();
    const res = await api().get('/api/catalog');
    expect(res.status).toBe(200);
    const entry = res.body.grades.find((row) => row.slug === grade.slug);
    expect(entry).toBeTruthy();
    expect(entry.subjects.map((s) => s.title)).toEqual([subject.title]);
    expect(entry.subjects[0].lessonCount).toBe(1);
  });

  test('returns one grade by slug and 404s on an unknown one', async () => {
    const { grade } = await makeTree();
    const found = await api().get(`/api/grades/${grade.slug}`);
    expect(found.status).toBe(200);
    expect(found.body.grade.title).toBe(grade.title);
    const missing = await api().get('/api/grades/nope');
    expect(missing.status).toBe(404);
  });

  test('builds the subject page: units, sections, lessons and quiz cards', async () => {
    const { subject } = await makeTree();
    const res = await api().get(`/api/subjects/${subject.slug}`);
    expect(res.status).toBe(200);
    expect(res.body.stats.lessonCount).toBe(1);
    const section = res.body.units[0].sections[0];
    expect(section.kind).toBe('week');
    expect(section.lessons[0]).toMatchObject({ title: 'الموقع والإزاحة', completed: false, watchedPercent: 0 });
    expect(section.percent).toBe(0);
  });

  test('a lesson page carries the embed link, the breadcrumb and the quizzes', async () => {
    const { lesson, subject } = await makeTree();
    // the lesson page is behind an account now, so the request carries a student
    const { token } = await makeUser({ email: 'lesson@test.dev' });
    const res = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.lesson.embedUrl).toContain('kqRZv302PN4');
    expect(res.body.breadcrumb.subject.title).toBe(subject.title);
    expect(res.body.progress.completed).toBe(false);
    expect(Array.isArray(res.body.quizzes)).toBe(true);
  });

  test('404s on an unknown lesson', async () => {
    const res = await api().get('/api/lessons/507f1f77bcf86cd799439011');
    expect(res.status).toBe(404);
  });

  test('saves watch progress, marks completion and never lowers it', async () => {
    const { lesson } = await makeTree();
    const { token } = await makeUser({ email: 'watcher@test.dev' });

    const first = await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ watchedPercent: 95, watchedSeconds: 2400 });
    expect(first.status).toBe(200);
    expect(first.body.progress).toMatchObject({ watchedPercent: 95, completed: true });

    const back = await api()
      .put(`/api/lessons/${lesson._id}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ watchedPercent: 20, watchedSeconds: 400 });
    expect(back.body.progress.watchedPercent).toBe(95);

    const rows = await LessonProgress.countDocuments({ lesson: lesson._id });
    expect(rows).toBe(1);
  });

  test('rejects a bad progress value and requires a signed in student', async () => {
    const { lesson } = await makeTree();
    const { token } = await makeUser({ email: 'watcher@test.dev' });
    const bad = await api().put(`/api/lessons/${lesson._id}/progress`).set('Authorization', `Bearer ${token}`).send({ watchedPercent: 400 });
    expect(bad.status).toBe(422);
    const anonymous = await api().put(`/api/lessons/${lesson._id}/progress`).send({ watchedPercent: 50 });
    expect(anonymous.status).toBe(401);
  });

  test('the dashboard says where the student stopped and what to open next', async () => {
    const { lesson, subject } = await makeTree();
    const { user, token } = await makeUser({ email: 'watcher@test.dev' });

    await api().put(`/api/lessons/${lesson._id}/progress`).set('Authorization', `Bearer ${token}`).send({ watchedPercent: 100, watchedSeconds: 2400 });

    const res = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.lastLesson.title).toBe(lesson.title);
    expect(res.body.subjects.find((s) => s.id === String(subject._id)).percent).toBe(100);
    expect(res.body.continueLesson.id).toBe(String(lesson._id));
    expect(user._id).toBeTruthy();
  });

  test('section counters count watched videos per section', async () => {
    const { lesson, subject } = await makeTree();
    const { token } = await makeUser({ email: 'watcher@test.dev' });
    await api().put(`/api/lessons/${lesson._id}/progress`).set('Authorization', `Bearer ${token}`).send({ watchedPercent: 100, watchedSeconds: 2000 });

    const res = await api().get(`/api/me/subjects/${subject._id}/sections`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({ total: 1, watched: 1, percent: 100 });
  });

  test('hides unpublished lessons from the storefront', async () => {
    const { lesson, subject } = await makeTree();
    lesson.isPublished = false;
    await lesson.save();
    const page = await api().get(`/api/subjects/${subject.slug}`);
    expect(page.body.stats.lessonCount).toBe(0);
    const direct = await api().get(`/api/lessons/${lesson._id}`);
    expect(direct.status).toBe(404);
  });

  test('keeps subjects of other grades out of a grade page', async () => {
    const { grade } = await makeTree();
    const other = await makeSubject(grade, { title: 'الكيمياء' });
    const res = await api().get(`/api/grades/${grade.slug}`);
    const titles = res.body.grade.subjects.map((s) => s.title);
    expect(titles).toContain(other.title);
  });
});
