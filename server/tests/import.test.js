const XLSX = require('xlsx');
const { api, makeUser, makeAdmin, makeTree, makeQuestion, makeQuiz } = require('./helpers');
const questionImport = require('../src/services/questionImport');
const uploads = require('../src/services/upload.service');
const Question = require('../src/models/Question');
const Lesson = require('../src/models/Lesson');

const PASTED = `ما هي وحدة قياس القوة؟
- نيوتن *
- جول
- واط
الدرجة: 2
الشرح: القوة بتتقاس بالنيوتن

السرعة كمية متجهة.
- صح *
- غلط

القانون التاني لنيوتن: القوة = الكتلة × ......
الإجابة: العجلة | التسارع
النوع: أكمل`;

describe('question import: parsing', () => {
  test('the downloadable template has the documented columns and parses back', () => {
    expect(questionImport.TEMPLATE_HEADERS[0]).toBe('السؤال');
    expect(questionImport.TEMPLATE_HEADERS).toContain('الإجابة الصحيحة');

    const buffer = questionImport.buildTemplateBuffer();
    const parsed = questionImport.rowsFromSheet(buffer);
    expect(parsed.headerMissing).toBeUndefined();
    expect(parsed.rows.length).toBe(3);

    const checked = questionImport.validateRows(parsed.rows);
    expect(checked.map((row) => row.type)).toEqual(['mcq', 'truefalse', 'fill']);
    expect(checked.every((row) => row.ok)).toBe(true);
  });

  test('pasted text: options with *, a true/false pair, and a fill-in answer', () => {
    const rows = questionImport.validateRows(questionImport.parsePastedText(PASTED));
    expect(rows).toHaveLength(3);

    expect(rows[0]).toMatchObject({ type: 'mcq', correctIndex: 0, points: 2, ok: true });
    expect(rows[0].options).toEqual(['نيوتن', 'جول', 'واط']);
    expect(rows[0].explanation).toBe('القوة بتتقاس بالنيوتن');

    expect(rows[1]).toMatchObject({ type: 'truefalse', correctBoolean: true, ok: true });
    expect(rows[2]).toMatchObject({ type: 'fill', ok: true });
    expect(rows[2].acceptedAnswers).toEqual(['العجلة', 'التسارع']);
  });

  test('malformed rows come back with an Arabic error and are not marked ready', () => {
    const rows = questionImport.validateRows([
      { text: 'سؤال قصير', options: ['أ'], correct: '' },
      { text: 'سؤال نوعه غريب', type: 'essay', options: [], correct: 'أي حاجة' },
      { text: 'سؤال اختيار من متعدد من غير إجابة', options: ['أ', 'ب'], correct: '' },
    ]);
    expect(rows[0].ok).toBe(false);
    expect(rows[0].errors).toEqual(expect.arrayContaining(['لازم اختيارين على الأقل']));
    expect(rows[1].ok).toBe(false);
    expect(rows[1].errors.join(' ')).toContain('نوع السؤال مش معروف');
    expect(rows[2].ok).toBe(false);
    expect(rows[2].errors.join(' ')).toContain('مفيش إجابة صحيحة');
  });

  test('the correct answer can be given as the option text, its number or its letter', () => {
    expect(questionImport.resolveCorrectIndex(['نيوتن', 'جول'], 'جول')).toBe(1);
    expect(questionImport.resolveCorrectIndex(['نيوتن', 'جول'], '2')).toBe(1);
    expect(questionImport.resolveCorrectIndex(['نيوتن', 'جول'], 'ب')).toBe(1);
    expect(questionImport.resolveCorrectIndex(['نيوتن', 'جول'], 'واط')).toBeNull();
  });
});

describe('question import: endpoints', () => {
  test('the preview reads an uploaded spreadsheet without saving anything', async () => {
    const admin = await makeAdmin();
    const buffer = questionImport.buildTemplateBuffer();

    const res = await api()
      .post('/api/admin/questions/import/preview')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ kind: 'file', filename: 'questions.xlsx', base64: buffer.toString('base64') });

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ total: 3, ok: 3, failed: 0 });
    expect(await Question.countDocuments()).toBe(0);
  });

  test('the preview rejects a file without the template headers', async () => {
    const admin = await makeAdmin();
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['اسم', 'رقم'], ['أ', '1']]), 'Sheet1');
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    const res = await api()
      .post('/api/admin/questions/import/preview')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ kind: 'file', filename: 'wrong.xlsx', base64: buffer.toString('base64') });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('عمود «السؤال»');
  });

  test('the preview parses pasted text through the same validator', async () => {
    const admin = await makeAdmin();
    const res = await api()
      .post('/api/admin/questions/import/preview')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ kind: 'text', text: PASTED });

    expect(res.status).toBe(200);
    expect(res.body.summary.total).toBe(3);
    expect(res.body.rows[0].source).toBe('سؤال 1');
  });

  test('saving the reviewed rows adds the valid ones and reports the broken ones', async () => {
    const admin = await makeAdmin();
    const { subject } = await makeTree();
    const rows = questionImport.validateRows(
      questionImport.parsePastedText(`${PASTED}\n\nسؤال ناقص من غير إجابة\n- أ\n- ب`)
    );

    const res = await api()
      .post('/api/admin/questions/bulk')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ subject: String(subject._id), rows });

    expect(res.status).toBe(201);
    expect(res.body.added).toBe(3);
    expect(res.body.failed).toHaveLength(1);
    expect(res.body.failed[0].errors.join(' ')).toContain('مفيش إجابة صحيحة');

    const saved = await Question.find({ subject: subject._id }).sort({ createdAt: 1 });
    expect(saved).toHaveLength(3);
    expect(saved.map((question) => question.type)).toEqual(['mcq', 'truefalse', 'fill']);
    expect(saved[2].acceptedAnswers).toEqual(['العجلة', 'التسارع']);
  });

  test('bulk save needs a subject and at least one valid row', async () => {
    const admin = await makeAdmin();
    const noSubject = await api()
      .post('/api/admin/questions/bulk')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ rows: [{ text: 'سؤال كويس', type: 'truefalse', correct: 'صح' }] });
    expect(noSubject.status).toBe(400);
    expect(noSubject.body.error.message).toContain('المادة');

    const { subject } = await makeTree();
    const allBroken = await api()
      .post('/api/admin/questions/bulk')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ subject: String(subject._id), rows: [{ text: '', type: 'mcq', options: [] }] });
    expect(allBroken.status).toBe(400);
  });

  test('the template downloads as a real xlsx file', async () => {
    const admin = await makeAdmin();
    const res = await api()
      .get('/api/admin/questions/template')
      .set('Authorization', `Bearer ${admin.token}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    const workbook = XLSX.read(res.body, { type: 'buffer' });
    expect(workbook.SheetNames).toContain('الأسئلة');
  });
});

describe('uploads', () => {
  const original = process.env.BLOB_READ_WRITE_TOKEN;

  afterEach(() => {
    if (original === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = original;
  });

  test('without a blob token the status says so and the token route refuses cleanly', async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const admin = await makeAdmin();

    const status = await api().get('/api/admin/uploads/status').set('Authorization', `Bearer ${admin.token}`);
    expect(status.status).toBe(200);
    expect(status.body.configured).toBe(false);
    expect(status.body.maxSizeMb).toBe(25);

    const token = await api().post('/api/admin/uploads').set('Authorization', `Bearer ${admin.token}`).send({});
    expect(token.status).toBe(400);
    expect(token.body.error.message).toContain('الرفع مش مفعّل');
  });

  test('with a blob token configured, the upload route still requires the teacher', async () => {
    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test_token';
    const status = await api().get('/api/admin/uploads/status');
    expect(status.status).toBe(401);

    const student = await makeUser({ email: 'uploader@test.dev' });
    const res = await api().post('/api/admin/uploads').set('Authorization', `Bearer ${student.token}`).send({});
    expect(res.status).toBe(403);

    expect(uploads.configured()).toBe(true);
  });

  test('file names are made safe for a storage path', () => {
    expect(uploads.safeFilename('مذكرة الوحدة 1.pdf')).toBe('مذكرة-الوحدة-1.pdf');
    expect(uploads.safeFilename('../../etc/passwd')).toBe('etc-passwd');
  });
});

describe('the lesson memo file', () => {
  test('an uploaded memo is stored with its name and size and reaches the student page', async () => {
    const admin = await makeAdmin();
    const { lesson } = await makeTree();

    const patched = await api()
      .patch(`/api/admin/lessons/${lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        pdf: {
          url: 'https://store.public.blob.vercel-storage.com/memos/مذكرة.pdf',
          filename: 'مذكرة الوحدة الأولى.pdf',
          size: 4300800,
          contentType: 'application/pdf',
        },
        resources: [{ label: 'ورقة عمل', url: 'https://store.public.blob.vercel-storage.com/resources/worksheet.pdf', type: 'pdf', filename: 'worksheet.pdf', size: 210000 }],
      });

    expect(patched.status).toBe(200);
    expect(patched.body.item.pdf.filename).toBe('مذكرة الوحدة الأولى.pdf');
    expect(patched.body.item.pdf.size).toBe(4300800);

    const stored = await Lesson.findById(lesson._id);
    expect(stored.pdf.url).toContain('blob.vercel-storage.com');
    expect(stored.resources[0].size).toBe(210000);

    const student = await makeUser({ email: 'memo@test.dev' });
    const detail = await api().get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(detail.body.lesson.pdf.filename).toBe('مذكرة الوحدة الأولى.pdf');
    expect(detail.body.lesson.resources[0].filename).toBe('worksheet.pdf');
  });

  test('a memo url that is not http is refused', async () => {
    const admin = await makeAdmin();
    const { lesson } = await makeTree();
    const res = await api()
      .patch(`/api/admin/lessons/${lesson._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ pdf: { url: 'javascript:alert(1)', filename: 'x.pdf' } });
    expect(res.status).toBe(400);
  });
});

describe('image questions', () => {
  const images = [
    'https://store.public.blob.vercel-storage.com/resources/q1.png',
    'https://store.public.blob.vercel-storage.com/resources/q1b.png',
  ];

  test('the teacher saves images with a question and junk urls are dropped', async () => {
    const admin = await makeAdmin();
    const { subject } = await makeTree();

    const res = await api()
      .post('/api/admin/questions')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        subject: String(subject._id),
        type: 'mcq',
        text: 'بص على الصورة: قيمة العجلة كام؟',
        options: ['2', '4'],
        correctIndex: 1,
        images: [...images, 'not-a-url', 'https://x.dev/a.png', 'https://x.dev/b.png', 'https://x.dev/c.png'],
      });

    expect(res.status).toBe(201);
    expect(res.body.item.images).toHaveLength(4);
    expect(res.body.item.images[0]).toBe(images[0]);
    expect(res.body.item.images).not.toContain('not-a-url');
  });

  test('the student quiz and the review both carry the question images', async () => {
    const { subject } = await makeTree();
    const question = await makeQuestion(subject, { images });
    const quiz = await makeQuiz(subject, [question]);
    const student = await makeUser({ email: 'image@test.dev' });

    const detail = await api().get(`/api/quizzes/${quiz._id}`).set('Authorization', `Bearer ${student.token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.questions[0].images).toEqual(images);

    const started = await api().post(`/api/quizzes/${quiz._id}/start`).set('Authorization', `Bearer ${student.token}`);
    const attemptId = started.body.attempt._id;
    await api()
      .post(`/api/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers: [{ questionId: String(question._id), value: '1' }] });

    const review = await api().get(`/api/attempts/${attemptId}`).set('Authorization', `Bearer ${student.token}`);
    expect(review.body.review[0].images).toEqual(images);
  });
});
