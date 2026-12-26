import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { Badge } from '../../components/bits';
import { ImageUploader } from '../../components/Upload';
import QuestionImages from '../../components/QuestionImages';
import QuestionImport from '../../components/QuestionImport';
import ImageBatch from '../../components/ImageBatch';
import CollapsibleRows from '../../components/CollapsibleRows';
import { readCollapse, writeCollapse } from '../../lib/collapse';
import { useAuth } from '../../context/AuthContext';
import { SkeletonRows } from '../../components/Skeleton';
import { subjectLabel } from '../../lib/subjectLabel';
import { useConfirm } from '../../components/ConfirmDialog';

const TYPE_LABELS = { mcq: 'اختر من متعدد', truefalse: 'صح وغلط', fill: 'أكمل' };

const EMPTY = {
  type: 'mcq',
  text: '',
  subject: '',
  lesson: '',
  options: ['', ''],
  correctIndex: 0,
  correctBoolean: true,
  acceptedAnswers: '',
  explanation: '',
  difficulty: 'medium',
  images: [],
};

export default function AdminQuestions() {
  const confirm = useConfirm();
  const [questions, setQuestions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [grades, setGrades] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [filter, setFilter] = useState({ subject: '', type: '', q: '' });
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [groupState, setGroupState] = useState({});
  const [loading, setLoading] = useState(true);
  const [uploadsConfigured, setUploadsConfigured] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter.subject) params.set('subject', filter.subject);
      if (filter.type) params.set('type', filter.type);
      const [questionRes, subjectRes, lessonRes, uploadRes, gradeRes] = await Promise.all([
        api(`/admin/questions?${params.toString()}`),
        subjects.length ? Promise.resolve({ items: subjects }) : api('/admin/subjects'),
        lessons.length ? Promise.resolve({ items: lessons }) : api('/admin/lessons'),
        api('/admin/uploads/status').catch(() => ({ configured: false })),
        api('/admin/grades').catch(() => ({ items: [] })),
      ]);
      setQuestions(questionRes.items);
      setSubjects(subjectRes.items);
      setGrades(gradeRes.items || []);
      setLessons(lessonRes.items);
      setUploadsConfigured(Boolean(uploadRes.configured));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter.subject, filter.type]);

  const visible = useMemo(() => {
    const term = filter.q.trim();
    if (!term) return questions;
    return questions.filter((question) => question.text.includes(term));
  }, [questions, filter.q]);

  function startNew() {
    setForm({ ...EMPTY, subject: filter.subject || '' });
    setEditingId(null);
    setOpen(true);
  }

  function startEdit(question) {
    setForm({
      type: question.type,
      text: question.text,
      subject: question.subject,
      lesson: question.lesson || '',
      options: question.options && question.options.length ? question.options : ['', ''],
      correctIndex: question.correctIndex || 0,
      correctBoolean: question.correctBoolean !== false,
      acceptedAnswers: (question.acceptedAnswers || []).join(', '),
      explanation: question.explanation || '',
      difficulty: question.difficulty || 'medium',
      images: question.images || [],
    });
    setEditingId(question._id);
    setOpen(true);
  }

  async function save(event) {
    event.preventDefault();
    const payload = {
      type: form.type,
      text: form.text,
      subject: form.subject,
      lesson: form.lesson || null,
      explanation: form.explanation,
      difficulty: form.difficulty,
      images: form.images,
    };
    if (form.type === 'mcq') {
      payload.options = form.options.filter((option) => option.trim());
      payload.correctIndex = Number(form.correctIndex);
    }
    if (form.type === 'truefalse') payload.correctBoolean = form.correctBoolean;
    if (form.type === 'fill') payload.acceptedAnswers = form.acceptedAnswers;

    try {
      if (editingId) {
        await api(`/admin/questions/${editingId}`, { method: 'PATCH', body: payload });
        toast.success('السؤال اتعدّل');
      } else {
        await api('/admin/questions', { method: 'POST', body: payload });
        toast.success('السؤال اتضاف للبنك');
      }
      setOpen(false);
      setForm(EMPTY);
      setEditingId(null);
      load();
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    }
  }

  async function remove(question) {
    const sure = await confirm({
      title: 'تحذف السؤال ده؟',
      body: 'هيتشال من بنك الأسئلة ومن كل الكويزات اللي فيه، ومش هينفع نرجّعه.',
      confirmLabel: 'أيوه، احذفه',
      danger: true,
    });
    if (!sure) return;
    try {
      await api(`/admin/questions/${question._id}`, { method: 'DELETE' });
      setQuestions((current) => current.filter((item) => item._id !== question._id));
      toast.success('السؤال اتشال');
    } catch (err) {
      toast.error(err.message);
    }
  }

  const { user } = useAuth();
  const savedGroups = { ...(readCollapse(`abn.collapse.${user ? user.email || user.id : 'guest'}.admin.questions`) || {}), ...groupState };
  const groupOpen = (key) => (savedGroups[key] === undefined ? true : Boolean(savedGroups[key]));
  const toggleGroup = (key) => {
    const next = { ...savedGroups, [key]: !groupOpen(key) };
    setGroupState(next);
    writeCollapse(`abn.collapse.${user ? user.email || user.id : 'guest'}.admin.questions`, next);
  };
  const groups = [];
  const seen = new Map();
  for (const item of visible) {
    const key = String(item.subject || 'none');
    if (!seen.has(key)) { const subj = (subjects || []).find((entry) => String(entry._id) === String(item.subject));
    const gradeOf = subj ? (grades || []).find((entry) => String(entry._id) === String(subj.grade && subj.grade._id ? subj.grade._id : subj.grade)) : null;
    const g = { key, title: subj ? (gradeOf ? `${gradeOf.title} — ${subj.title}` : subj.title) : 'بدون مادة', items: [], unpublished: 0 }; seen.set(key, g); groups.push(g); }
    const g = seen.get(key); g.items.push(item);
    if (item.isPublished === false) g.unpublished += 1;
  }

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2>بنك الأسئلة</h2>
          <p className="small muted">اكتب السؤال مرة واحدة، واستخدمه في أي كويز أو واجب أو امتحان.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" type="button" onClick={startNew}>سؤال جديد</button>
        </div>
      </div>

      <QuestionImport
        subjects={subjects}
        grades={grades}
        lessons={lessons}
        configured={uploadsConfigured}
        defaultSubject={filter.subject}
        onSaved={load}
      />
      <ImageBatch subjects={subjects} grades={grades} lessons={lessons} configured={uploadsConfigured} onSaved={load} />

      <div className="filters-bar">
        <input value={filter.q} onChange={(event) => setFilter((current) => ({ ...current, q: event.target.value }))} placeholder="دوّر في نص الأسئلة…" aria-label="بحث في الأسئلة" />
        <select value={filter.subject} onChange={(event) => setFilter((current) => ({ ...current, subject: event.target.value }))} aria-label="المادة">
          <option value="">كل المواد</option>
          {subjects.map((subject) => (
            <option key={subject._id} value={subject._id}>{subjectLabel(subject, grades)}</option>
          ))}
        </select>
        <select value={filter.type} onChange={(event) => setFilter((current) => ({ ...current, type: event.target.value }))} aria-label="النوع">
          <option value="">كل الأنواع</option>
          <option value="mcq">اختر من متعدد</option>
          <option value="truefalse">صح وغلط</option>
          <option value="fill">أكمل</option>
        </select>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      {open ? (
        <form className="card" onSubmit={save} style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 12 }}>{editingId ? 'تعديل سؤال' : 'سؤال جديد'}</h3>
          <div className="grid grid-3">
            <div className="field">
              <label htmlFor="qType">النوع</label>
              <select id="qType" value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))}>
                <option value="mcq">اختر من متعدد</option>
                <option value="truefalse">صح وغلط</option>
                <option value="fill">أكمل</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="qSubject">المادة</label>
              <select id="qSubject" value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} required>
                <option value="">اختار المادة</option>
                {subjects.map((subject) => (
                  <option key={subject._id} value={subject._id}>{subjectLabel(subject, grades)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="qLesson">الدرس (اختياري)</label>
              <select id="qLesson" value={form.lesson} onChange={(event) => setForm((current) => ({ ...current, lesson: event.target.value }))}>
                <option value="">بدون درس</option>
                {lessons
                  .filter((lesson) => !form.subject || String(lesson.subject && lesson.subject._id ? lesson.subject._id : lesson.subject) === form.subject)
                  .map((lesson) => (
                    <option key={lesson._id} value={lesson._id}>{lesson.title}</option>
                  ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="qText">نص السؤال</label>
            <textarea id="qText" value={form.text} onChange={(event) => setForm((current) => ({ ...current, text: event.target.value }))} required minLength={5} />
            <span className="tiny muted">لو السؤال نفسه صورة، ارفعها تحت وسيب النص قصير زي «بص على الصورة واحسب».</span>
          </div>

          <div className="field">
            <label>صورة السؤال (اختياري)</label>
            <ImageUploader
              configured={uploadsConfigured}
              images={form.images}
              onChange={(images) => setForm((current) => ({ ...current, images }))}
            />
          </div>

          {form.type === 'mcq' ? (
            <div className="field">
              <label>الاختيارات (علّم على الصح)</label>
              {form.options.map((option, index) => (
                <div key={index} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                  <input type="radio" name="correct" checked={Number(form.correctIndex) === index} onChange={() => setForm((current) => ({ ...current, correctIndex: index }))} aria-label="الإجابة الصحيحة" />
                  <input
                    value={option}
                    onChange={(event) => setForm((current) => {
                      const options = [...current.options];
                      options[index] = event.target.value;
                      return { ...current, options };
                    })}
                    placeholder={`الاختيار ${index + 1}`}
                    style={{ flex: 1, height: 38, border: '1px solid var(--line-strong)', borderRadius: 9, paddingInline: 10, background: 'var(--card)' }}
                  />
                  {form.options.length > 2 ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm((current) => ({ ...current, options: current.options.filter((_, i) => i !== index) }))}>حذف</button>
                  ) : null}
                </div>
              ))}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm((current) => ({ ...current, options: [...current.options, ''] }))}>أضف اختيار</button>
            </div>
          ) : null}

          {form.type === 'truefalse' ? (
            <div className="field">
              <label>الإجابة الصحيحة</label>
              <div style={{ display: 'flex', gap: 16 }}>
                <label className="small"><input type="radio" checked={form.correctBoolean} onChange={() => setForm((current) => ({ ...current, correctBoolean: true }))} /> صح</label>
                <label className="small"><input type="radio" checked={!form.correctBoolean} onChange={() => setForm((current) => ({ ...current, correctBoolean: false }))} /> غلط</label>
              </div>
            </div>
          ) : null}

          {form.type === 'fill' ? (
            <div className="field">
              <label htmlFor="qAnswers">الإجابات المقبولة (بينهم فاصلة)</label>
              <input id="qAnswers" value={form.acceptedAnswers} onChange={(event) => setForm((current) => ({ ...current, acceptedAnswers: event.target.value }))} placeholder="نيوتن, Newton" />
              <span className="tiny muted">أي إجابة منهم تتقبل، والقارن بيتجاهل التشكيل والهمزات.</span>
            </div>
          ) : null}

          <div className="grid grid-2">
            <div className="field">
              <label htmlFor="qExplain">شرح الإجابة (بيظهر للطالب بعد التسليم)</label>
              <textarea id="qExplain" value={form.explanation} onChange={(event) => setForm((current) => ({ ...current, explanation: event.target.value }))} />
            </div>
            <div className="field">
              <label htmlFor="qDiff">الصعوبة</label>
              <select id="qDiff" value={form.difficulty} onChange={(event) => setForm((current) => ({ ...current, difficulty: event.target.value }))}>
                <option value="easy">سهل</option>
                <option value="medium">متوسط</option>
                <option value="hard">صعب</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" type="submit">حفظ السؤال</button>
            <button className="btn btn-ghost" type="button" onClick={() => { setOpen(false); setEditingId(null); }}>إلغاء</button>
          </div>
        </form>
      ) : null}

      <div className="card table-card">
        {loading ? (
          <SkeletonRows count={6} />
        ) : visible.length === 0 ? (
          <div className="empty" style={{ border: 0 }}>
            <h2>مفيش أسئلة</h2>
            <p>ابدأ بإضافة سؤال، وهيتاح تستخدمه في أي كويز بعد كده.</p>
            <button className="btn btn-ghost btn-sm" type="button" onClick={startNew}>سؤال جديد</button>
          </div>
        ) : (
          <table className="lesson-table">
            <thead>
              <tr><th>السؤال</th><th>النوع</th><th>الصعوبة</th><th>اتجاوب</th><th /></tr>
            </thead>
            {groups.map((group) => (
              <CollapsibleRows
                key={group.key}
                id={group.key}
                title={group.title}
                meta={`${group.items.length} سؤال`}
                badge={group.unpublished ? <span className="badge badge-warn">فيه {group.unpublished} مش منشور</span> : null}
                open={groupOpen(group.key)}
                onToggle={() => toggleGroup(group.key)}
                colSpan={5}
              >
              {group.items.map((question) => (
                <tr key={question._id}>
                  <td className="cell-main">
                    <div className="q-cell">
                      {question.images && question.images.length ? <QuestionImages images={question.images} size="sm" /> : null}
                      <div>
                        {question.text}
                        {question.explanation ? <div className="tiny muted">{question.explanation}</div> : null}
                      </div>
                    </div>
                  </td>
                  <td data-label="النوع"><Badge tone="teal">{TYPE_LABELS[question.type]}</Badge></td>
                  <td className="small muted" data-label="الصعوبة">{question.difficulty === 'easy' ? 'سهل' : question.difficulty === 'hard' ? 'صعب' : 'متوسط'}</td>
                  <td className="small muted" data-label="اتجاوب">
                    {question.timesAnswered ? (
                      <span>
                        <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{question.timesAnswered} · {Math.round((question.timesCorrect / question.timesAnswered) * 100)}%</span>
                        {' '}صح
                      </span>
                    ) : '—'}
                  </td>
                  <td className="cell-actions">
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(question)}>تعديل</button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(question)}>حذف</button>
                    </div>
                  </td>
                </tr>
              ))}
              </CollapsibleRows>
            ))}
          </table>
        )}
      </div>
    </div>
  );
}
