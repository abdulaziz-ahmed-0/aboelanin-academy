const { api, makeUser, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const ParentLink = require('../src/models/ParentLink');

describe('Parent link', () => {
  test('a student creates a link and a parent reads it with no account', async () => {
    const { lesson } = await makeTree();
    const student = await makeUser({ email: 'student@test.dev', name: 'مريم أحمد' });
    await api().put(`/api/lessons/${lesson._id}/progress`).set('Authorization', `Bearer ${student.token}`).send({ watchedPercent: 100, watchedSeconds: 2000 });

    const created = await api().post('/api/parent-links').set('Authorization', `Bearer ${student.token}`).send({ label: 'والد مريم' });
    expect(created.status).toBe(201);
    const token = created.body.link.token;
    expect(token.length).toBeGreaterThan(20);

    const report = await api().get(`/api/parent/${token}`);
    expect(report.status).toBe(200);
    expect(report.body.student.name).toBe('مريم أحمد');
    expect(report.body.summary.subjects.length).toBeGreaterThan(0);
    expect(report.body).toHaveProperty('attempts');
    // nothing private travels with the link
    expect(JSON.stringify(report.body)).not.toContain('@');
    expect(report.body.student.email).toBeUndefined();
  });

  test('the report shows scores for submitted attempts', async () => {
    const { subject } = await makeTree();
    const student = await makeUser({ email: 'student@test.dev' });
    const question = await makeQuestion(subject);
    const quiz = await makeQuiz(subject, [question], { title: 'كويز الحركة' });
    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    await api()
      .post(`/api/attempts/${started.body.attempt._id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: '1' }] });

    const created = await api().post('/api/parent-links').set('Authorization', `Bearer ${student.token}`).send({});
    const report = await api().get(`/api/parent/${created.body.link.token}`);
    expect(report.body.attempts[0]).toMatchObject({ quiz: 'كويز الحركة', percent: 100 });
  });

  test('an unknown token and a revoked token both 404', async () => {
    const student = await makeUser({ email: 'student@test.dev' });
    const unknown = await api().get('/api/parent/this-token-is-not-real');
    expect(unknown.status).toBe(404);

    const created = await api().post('/api/parent-links').set('Authorization', `Bearer ${student.token}`).send({});
    const id = created.body.link._id;
    const token = created.body.link.token;
    await api().delete(`/api/parent-links/${id}`).set('Authorization', `Bearer ${student.token}`);

    const revoked = await api().get(`/api/parent/${token}`);
    expect(revoked.status).toBe(404);
  });

  test('a student cannot revoke another student link', async () => {
    const owner = await makeUser({ email: 'owner@test.dev' });
    const stranger = await makeUser({ email: 'stranger@test.dev' });
    const created = await api().post('/api/parent-links').set('Authorization', `Bearer ${owner.token}`).send({});
    const res = await api().delete(`/api/parent-links/${created.body.link._id}`).set('Authorization', `Bearer ${stranger.token}`);
    expect(res.status).toBe(404);
    expect(await ParentLink.countDocuments({ revokedAt: null })).toBe(1);
  });

  test('viewing a link counts the visit', async () => {
    const student = await makeUser({ email: 'student@test.dev' });
    const created = await api().post('/api/parent-links').set('Authorization', `Bearer ${student.token}`).send({});
    await api().get(`/api/parent/${created.body.link.token}`);
    await api().get(`/api/parent/${created.body.link.token}`);
    const link = await ParentLink.findById(created.body.link._id);
    expect(link.views).toBe(2);
    expect(link.lastViewedAt).toBeTruthy();
  });
});
