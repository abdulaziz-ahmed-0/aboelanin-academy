/**
 * v44: replacing or removing a lesson's uploaded file deletes the old blob from the
 * store, so nothing keeps costing space. Files we did not upload are never touched,
 * and a failed delete never fails the save.
 */
const { api, makeAdmin, makeTree } = require('./helpers');
const uploads = require('../src/services/upload.service');
const Lesson = require('../src/models/Lesson');

const BLOB_A = 'https://store1.public.blob.vercel-storage.com/memos/old-memo.pdf';
const BLOB_B = 'https://store1.public.blob.vercel-storage.com/memos/new-memo.pdf';
const OUTSIDE = 'https://example.com/memos/teacher-own-file.pdf';

function memo(url, filename = 'ملزمة.pdf') {
  return { url, filename, size: 1234, contentType: 'application/pdf' };
}

async function lessonWith(admin, tree, overrides = {}) {
  const res = await api()
    .patch(`/api/admin/lessons/${tree.lesson._id}`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ title: 'الموقع والإزاحة', pdf: memo(BLOB_A), ...overrides });
  return res;
}

describe('which urls are ours to delete', () => {
  test('only our own blob store', () => {
    expect(uploads.isOurBlob(BLOB_A)).toBe(true);
    expect(uploads.isOurBlob('https://abc.public.blob.vercel-storage.com/resources/x.png')).toBe(true);
    expect(uploads.isOurBlob(OUTSIDE)).toBe(false);
    expect(uploads.isOurBlob('https://www.youtube.com/watch?v=kqRZv302PN4')).toBe(false);
    expect(uploads.isOurBlob('')).toBe(false);
    expect(uploads.isOurBlob(null)).toBe(false);
  });
});

describe('the old file goes when it is replaced or removed', () => {
  beforeEach(() => uploads.resetDeleteFactory());
  afterAll(() => uploads.resetDeleteFactory());

  test('replacing the memo deletes the previous one only', async () => {
    const tree = await makeTree();
    const admin = await makeAdmin({ email: 'v44-a@test.dev' });
    await lessonWith(admin, tree);

    const deleted = [];
    uploads.setDeleteFactory(async (url) => { deleted.push(url); });

    const res = await api()
      .patch(`/api/admin/lessons/${tree.lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'الموقع والإزاحة', pdf: memo(BLOB_B, 'الملزمة-الجديدة.pdf') });
    expect(res.status).toBe(200);
    expect(res.body.item.pdf.url).toBe(BLOB_B);
    expect(deleted).toEqual([BLOB_A]);
  });

  test('clearing the memo deletes its file', async () => {
    const tree = await makeTree();
    const admin = await makeAdmin({ email: 'v44-b@test.dev' });
    await lessonWith(admin, tree);

    const deleted = [];
    uploads.setDeleteFactory(async (url) => { deleted.push(url); });

    const res = await api()
      .patch(`/api/admin/lessons/${tree.lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'الموقع والإزاحة', pdf: null });
    expect(res.status).toBe(200);
    expect(res.body.item.pdf).toBeNull();
    expect(deleted).toEqual([BLOB_A]);
  });

  test('a file the teacher hosts elsewhere is never deleted', async () => {
    const tree = await makeTree();
    const admin = await makeAdmin({ email: 'v44-c@test.dev' });
    await lessonWith(admin, tree, { pdf: memo(OUTSIDE, 'من-عندي.pdf') });

    const deleted = [];
    uploads.setDeleteFactory(async (url) => { deleted.push(url); });

    const res = await api()
      .patch(`/api/admin/lessons/${tree.lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'الموقع والإزاحة', pdf: memo(BLOB_B) });
    expect(res.status).toBe(200);
    expect(deleted).toEqual([]);
  });

  test('deleting the lesson deletes the files it still points at', async () => {
    const tree = await makeTree();
    const admin = await makeAdmin({ email: 'v44-d@test.dev' });
    await lessonWith(admin, tree);

    const deleted = [];
    uploads.setDeleteFactory(async (url) => { deleted.push(url); });

    const res = await api()
      .delete(`/api/admin/lessons/${tree.lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(deleted).toEqual([BLOB_A]);
    expect(await Lesson.findById(tree.lesson._id)).toBeNull();
  });

  test('a failed delete does not fail the save, and it is logged', async () => {
    const tree = await makeTree();
    const admin = await makeAdmin({ email: 'v44-e@test.dev' });
    await lessonWith(admin, tree);

    const errors = [];
    const spy = jest.spyOn(console, 'error').mockImplementation((...args) => errors.push(args.join(' ')));
    uploads.setDeleteFactory(async () => { throw new Error('store said no'); });

    const res = await api()
      .patch(`/api/admin/lessons/${tree.lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ title: 'الموقع والإزاحة', pdf: memo(BLOB_B) });

    expect(res.status).toBe(200);
    expect(res.body.item.pdf.url).toBe(BLOB_B);
    const saved = await Lesson.findById(tree.lesson._id);
    expect(saved.pdf.url).toBe(BLOB_B);
    expect(errors.join('\n')).toContain('could not delete the old file');
    spy.mockRestore();
  });
});
