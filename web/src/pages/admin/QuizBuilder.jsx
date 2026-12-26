import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { Badge, KIND_LABELS, KIND_TONE, formatDate } from '../../components/bits';
import { SkeletonForm } from '../../components/Skeleton';
import { useConfirm } from '../../components/ConfirmDialog';
import { subjectLabel } from '../../lib/subjectLabel';

const EMPTY = {
  title: '',
  description: '',
  kind: 'quiz',
  subject: '',
  section: '',
  lesson: '',
  durationMinutes: 10,
  attemptsAllowed: 0,
  showAnswers: true,
  countsTowardsGrade: true,
  solutionVideoUrl: '',
  solutionNote: '',
  isPublished: true,
  isFreeForAll: false,
  windowFrom: '',
  windowTo: '',
  questions: [],
};

export default function QuizBuilder() {
  const confirm = useConfirm();
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [form, setForm] = useState(EMPTY);
  const [bank, setBank] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [grades, setGrades] = useState([]);
  const [sections, setSections] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [bankFilter, setBankFilter] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const [subjectRes, sectionRes, lessonRes, gradeRes] = await Promise.all([
          api('/admin/subjects'),
          api('/admin/sections'),
          api('/admin/lessons'),
          api('/admin/grades').catch(() => ({ items: [] })),
        ]);
        setGrades(gradeRes.items || []);
        setSubjects(subjectRes.items);
        setSections(sectionRes.items);
        setLessons(lessonRes.items);

        if (editing) {
          const quizRes = await api(`/admin/quizzes?limit=300`);
          const quiz = quizRes.items.find((item) => item._id === id);
          if (!quiz) throw new Error('الكويز ده مش موجود');
          setForm({
            title: quiz.title,
            description: quiz.description || '',
            kind: quiz.kind,
            subject: String(quiz.subject),
            section: quiz.section ? String(quiz.section) : '',
            lesson: quiz.lesson ? String(quiz.lesson) : '',
            durationMinutes: quiz.durationMinutes || 0,
            attemptsAllowed: quiz.attemptsAllowed || 0,
            showAnswers: quiz.showAnswers !== false,
            countsTowardsGrade: quiz.countsTowardsGrade !== false,
            solutionVideoUrl: quiz.solutionVideoUrl || (quiz.solutionVideoId ? `https://www.youtube.com/watch?v=${quiz.solutionVideoId}` : ''),
            solutionNote: quiz.solutionNote || '',
            isPublished: quiz.isPublished !== false,
            isFreeForAll: Boolean(quiz.isFreeForAll),
            windowFrom: quiz.windowFrom ? quiz.windowFrom.slice(0, 10) : '',
            windowTo: quiz.windowTo ? quiz.windowTo.slice(0, 10) : '',
            questions: (quiz.questions || []).map((entry) => ({ question: String(entry.question), points: entry.points || 1 })),
          });
          const resultsRes = await api(`/admin/quizzes/${id}/results`).catch(() => null);
          setResults(resultsRes);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [editing, id]);

  useEffect(() => {
    const params = new URLSearchParams({ limit: '300' });
    if (form.subject) params.set('subject', form.subject);
    api(`/admin/questions?${params.toString()}`)
      .then((res) => setBank(res.items))
      .catch(() => {});
  }, [form.subject]);

  const chosen = useMemo(() => new Set(form.questions.map((entry) => entry.question)), [form.questions]);
  const filteredBank = useMemo(() => {
    const term = bankFilter.trim();
    if (!term) return bank;
    return bank.filter((question) => question.text.includes(term));
  }, [bank, bankFilter]);

  const totalPoints = form.questions.reduce((sum, entry) => sum + Number(entry.points || 0), 0);

  function toggleQuestion(question) {
    setForm((current) => {
      const exists = current.questions.some((entry) => entry.question === question._id);
      return {
        ...current,
        questions: exists
          ? current.questions.filter((entry) => entry.question !== question._id)
          : [...current.questions, { question: question._id, points: question.points || 1 }],
      };
    });
  }

  function setPoints(questionId, points) {
    setForm((current) => ({
      ...current,
      questions: current.questions.map((entry) => (entry.question === questionId ? { ...entry, points: Number(points) || 0 } : entry)),
    }));
  }

  function move(index, direction) {
    setForm((current) => {
      const next = [...current.questions];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, questions: next };
    });
  }

  async function save(event) {
    event.preventDefault();
    const missing = {};
    if (String(form.title || '').trim().length < 3) missing.title = 'اكتب عنوان الكويز';
    if (!form.subject) missing.subject = 'اختار المادة';
    if (!form.questions.length) missing.questions = 'اختار سؤال واحد على الأقل للكويز';
    if (Object.keys(missing).length) {
      setFieldErrors(missing);
      setError('فيه حاجات ناقصة قبل الحفظ');
      toast.error(missing.questions || missing.title || missing.subject);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setError('');
    const payload = {
      title: form.title,
      description: form.description,
      kind: form.kind,
      subject: form.subject,
      section: form.section || null,
      lesson: form.lesson || null,
      durationMinutes: Number(form.durationMinutes) || 0,
      attemptsAllowed: Number(form.attemptsAllowed) || 0,
      showAnswers: form.showAnswers,
      countsTowardsGrade: form.countsTowardsGrade,
      solutionVideoUrl: form.solutionVideoUrl,
      solutionNote: form.solutionNote,
      isPublished: form.isPublished,
      isFreeForAll: form.isFreeForAll,
      windowFrom: form.windowFrom || null,
      windowTo: form.windowTo || null,
      questions: form.questions,
    };
    try {
      if (editing) {
        await api(`/admin/quizzes/${id}`, { method: 'PATCH', body: payload });
        toast.success('الكويز اتحفظ');
      } else {
        const res = await api('/admin/quizzes', { method: 'POST', body: payload });
        toast.success('الكويز اتعمل');
        navigate(`/admin/quizzes/${res.item._id}`);
      }
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    const sure = await confirm({
      title: 'تحذف الكويز ده؟',
      body: 'كل محاولات الطلبة عليه هتتمسح معاه، ومش هينفع نرجّعه.',
      confirmLabel: 'أيوه، احذفه',
      danger: true,
    });
    if (!sure) return;
    try {
      await api(`/admin/quizzes/${id}`, { method: 'DELETE' });
      toast.success('الكويز اتشال');
      navigate('/admin/quizzes');
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (loading) return <SkeletonForm />;
  if (error && !form.subject) return <div className="form-error">{error}</div>;

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <div className="crumb">
            <Link to="/admin/quizzes">الكويزات والامتحانات</Link>
            <i>/</i>
            <span>{editing ? form.title || 'تعديل' : 'كويز جديد'}</span>
          </div>
          <h2>{editing ? 'تعديل الكويز' : 'كويز جديد'}</h2>
        </div>
        {editing ? <button type="button" className="btn btn-danger btn-sm" onClick={remove}>حذف</button> : null}
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <form onSubmit={save}>
        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 12 }}>بيانات الكويز</h3>
          <div className="field">
            <label htmlFor="title">العنوان</label>
            <input id="title" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} required minLength={3} />
            {fieldErrors.title ? <span className="field-error">{fieldErrors.title}</span> : null}
          </div>
          <div className="grid grid-3">
            <div className="field">
              <label htmlFor="kind">النوع</label>
              <select id="kind" value={form.kind} onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value }))}>
                <option value="quiz">كويز</option>
                <option value="homework">واجب</option>
                <option value="exam">امتحان</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="subject">المادة</label>
              <select id="subject" value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value, section: '', lesson: '' }))} required>
                <option value="">اختار المادة</option>
                {subjects.map((subject) => (
                  <option key={subject._id} value={subject._id}>{subjectLabel(subject, grades)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="duration">المدة بالدقايق</label>
              <input id="duration" type="number" min="0" value={form.durationMinutes} onChange={(event) => setForm((current) => ({ ...current, durationMinutes: event.target.value }))} />
            </div>
            <div className="field">
              <label htmlFor="section">القسم</label>
              <select id="section" value={form.section} onChange={(event) => setForm((current) => ({ ...current, section: event.target.value }))}>
                <option value="">بدون قسم</option>
                {sections.filter((section) => !form.subject || String(section.subject) === form.subject).map((section) => (
                  <option key={section._id} value={section._id}>{section.title}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="lesson">الدرس</label>
              <select id="lesson" value={form.lesson} onChange={(event) => setForm((current) => ({ ...current, lesson: event.target.value }))}>
                <option value="">بدون درس</option>
                {lessons
                  .filter((lesson) => !form.subject || String(lesson.subject && lesson.subject._id ? lesson.subject._id : lesson.subject) === form.subject)
                  .map((lesson) => (
                    <option key={lesson._id} value={lesson._id}>{lesson.title}</option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="attempts">عدد المحاولات (٠ = مفتوح)</label>
              <input id="attempts" type="number" min="0" value={form.attemptsAllowed} onChange={(event) => setForm((current) => ({ ...current, attemptsAllowed: event.target.value }))} />
            </div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 12 }}>فيديو الحل (حل)</h3>
          <div className="field">
            <label htmlFor="solution">لينك فيديو الحل</label>
            <input id="solution" dir="ltr" value={form.solutionVideoUrl} onChange={(event) => setForm((current) => ({ ...current, solutionVideoUrl: event.target.value }))} placeholder="https://www.youtube.com/watch?v=…" />
            <span className="tiny muted">بيظهر في صف «حل» جنب الكويز عند الطالب.</span>
          </div>
          <div className="field">
            <label htmlFor="solutionNote">ملاحظة على الحل</label>
            <input id="solutionNote" value={form.solutionNote} onChange={(event) => setForm((current) => ({ ...current, solutionNote: event.target.value }))} />
          </div>
          <div className="grid grid-2">
            <div className="field">
              <label htmlFor="from">متاح من</label>
              <input id="from" type="date" value={form.windowFrom} onChange={(event) => setForm((current) => ({ ...current, windowFrom: event.target.value }))} />
            </div>
            <div className="field">
              <label htmlFor="to">متاح لحد</label>
              <input id="to" type="date" value={form.windowTo} onChange={(event) => setForm((current) => ({ ...current, windowTo: event.target.value }))} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <label className="small"><input type="checkbox" checked={form.showAnswers} onChange={(event) => setForm((current) => ({ ...current, showAnswers: event.target.checked }))} /> إظهار الإجابات والشرح بعد التسليم</label>
            <label className="small"><input type="checkbox" checked={form.countsTowardsGrade} onChange={(event) => setForm((current) => ({ ...current, countsTowardsGrade: event.target.checked }))} /> يحسب في الدرجة</label>
            <label className="small"><input type="checkbox" checked={form.isFreeForAll} onChange={(event) => setForm((current) => ({ ...current, isFreeForAll: event.target.checked }))} /> مفتوح للجميع (امتحان مجاني)</label>
            <label className="small"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm((current) => ({ ...current, isPublished: event.target.checked }))} /> منشور</label>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>الأسئلة</h3>
            <span className="small muted">{form.questions.length} سؤال · {totalPoints} درجة</span>
            <button className="btn" type="submit" disabled={saving} style={{ marginInlineStart: 'auto' }}>
              {saving ? 'بيحفظ…' : editing ? 'حفظ التعديلات' : 'أنشئ الكويز'}
            </button>
          </div>

          {form.questions.length === 0 ? (
            <p className={fieldErrors.questions ? 'field-error' : 'small muted'}>
              {fieldErrors.questions || 'لسه مختارتش أسئلة من البنك — الكويز مش هيتحفظ من غير سؤال واحد على الأقل.'}
            </p>
          ) : null}
          {form.questions.map((entry, index) => {
            const question = bank.find((item) => item._id === entry.question);
            return (
              <div className="list-row" key={entry.question}>
                <div className="grow">
                  <strong>{question ? question.text : 'سؤال من مادة تانية'}</strong>
                  <div className="tiny muted">{question ? ({ mcq: 'اختر من متعدد', truefalse: 'صح وغلط', fill: 'أكمل' }[question.type] || '') : ''}</div>
                </div>
                <input
                  type="number"
                  min="0"
                  value={entry.points}
                  onChange={(event) => setPoints(entry.question, event.target.value)}
                  style={{ width: 70, height: 36, border: '1px solid var(--line-strong)', borderRadius: 8, paddingInline: 8, background: 'var(--card)' }}
                  aria-label="درجة السؤال"
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(index, -1)}>↑</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(index, 1)}>↓</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => toggleQuestion({ _id: entry.question })}>شيل</button>
              </div>
            );
          })}
        </div>
      </form>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>بنك الأسئلة</h3>
          <input
            value={bankFilter}
            onChange={(event) => setBankFilter(event.target.value)}
            placeholder="دوّر في البنك…"
            style={{ marginInlineStart: 'auto', height: 36, border: '1px solid var(--line-strong)', borderRadius: 9, paddingInline: 10, background: 'var(--card)' }}
            aria-label="بحث في البنك"
          />
        </div>
        {!form.subject ? <p className="small muted">اختار المادة الأول عشان تشوف أسئلتها.</p> : null}
        {form.subject && filteredBank.length === 0 ? (
          <p className="small muted">مفيش أسئلة في المادة دي. ضيفها من بنك الأسئلة.</p>
        ) : null}
        {filteredBank.map((question) => (
          <label className="list-row" key={question._id} style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={chosen.has(question._id)} onChange={() => toggleQuestion(question)} />
            <div className="grow">
              <strong>{question.text}</strong>
              <div className="tiny muted">
                {question.type === 'mcq' ? 'اختر من متعدد' : question.type === 'truefalse' ? 'صح وغلط' : 'أكمل'}
                {question.timesAnswered ? <span> · <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{Math.round((question.timesCorrect / question.timesAnswered) * 100)}%</span> صح</span> : ''}
              </div>
            </div>
          </label>
        ))}
      </div>

      {results ? (
        <div className="card" style={{ marginTop: 14 }}>
          <h3 style={{ marginBottom: 10 }}>نتايج الطلبة</h3>
          {results.items.length === 0 ? (
            <p className="small muted" style={{ margin: 0 }}>لسه محدش سلّم.</p>
          ) : (
            <table className="data">
              <thead>
                <tr><th>الطالب</th><th>الدرجة</th><th>التاريخ</th></tr>
              </thead>
              <tbody>
                {results.items.map((row) => (
                  <tr key={row.id}>
                    <td>{row.student}</td>
                    <td><Badge tone={row.percent >= 50 ? 'green' : 'rose'}>{row.percent}%</Badge></td>
                    <td className="tiny muted"><span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatDate(row.submittedAt)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
    </div>
  );
}
