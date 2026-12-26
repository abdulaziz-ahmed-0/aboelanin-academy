const { api, makeUser, makeAdmin, makeTree, makeSubject, makeGrade } = require('./helpers');
const Subject = require('../src/models/Subject');

describe('The home dashboard', () => {
  test('a teacher account is never handed the whole catalogue as its own subjects', async () => {
    const { grade, subject } = await makeTree();
    const admin = await makeAdmin();

    const res = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.subjects).toEqual([]);
    expect(res.body.grade).toBeNull();
    // the catalogue really does exist, so an empty list is a decision and not an empty database
    expect(await Subject.countDocuments({})).toBeGreaterThan(0);
    expect(String(subject.grade)).toBe(String(grade._id));
  });

  test('a student with no grade still gets every subject', async () => {
    const { subject } = await makeTree();
    const student = await makeUser({ email: 'nograde@test.dev', grade: null });

    const res = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${student.token}`);
    expect(res.status).toBe(200);
    expect(res.body.subjects.map((row) => String(row.id))).toContain(String(subject._id));
  });

  test('a student with a grade gets only that grade subjects', async () => {
    const { grade, subject } = await makeTree();
    const otherGrade = await makeGrade('sec-3');
    const otherSubject = await makeSubject(otherGrade, { title: 'الكيمياء' });
    const student = await makeUser({ email: 'graded@test.dev', grade: grade._id });

    const res = await api().get('/api/me/dashboard').set('Authorization', `Bearer ${student.token}`);
    const ids = res.body.subjects.map((row) => String(row.id));
    expect(ids).toContain(String(subject._id));
    expect(ids).not.toContain(String(otherSubject._id));
    expect(res.body.grade.title).toBe(grade.title);
  });
});
