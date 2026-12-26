import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { UNSUPPORTED_VIDEO_MESSAGE, parseVideoLink } from '../../lib/video';
import { Badge, KIND_LABELS, KIND_TONE } from '../../components/bits';
import { SingleFileUpload } from '../../components/Upload';
import { checkFile, kindFromFilename, uploadFile } from '../../lib/upload';
import { SkeletonForm } from '../../components/Skeleton';
import { useConfirm } from '../../components/ConfirmDialog';
import { subjectLabel } from '../../lib/subjectLabel';

const EMPTY = {
  title: '',
  description: '',
  subject: '',
  unit: '',
  section: '',
  videoUrl: '',
  videoPending: false,
  pdfUrl: '',
  pdf: null,
  durationMinutes: '',
  isPublished: true,
  resources: [],
};

export default function LessonEditor() {
  const confirm = useConfirm();
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [form, setForm] = useState(EMPTY);
  const [meta, setMeta] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [units, setUnits] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [quizDraft, setQuizDraft] = useState({ title: '', kind: 'quiz', durationMinutes: 10, solutionVideoUrl: '' });
  const [showQuizForm, setShowQuizForm] = useState(false);
  const [uploadsConfigured, setUploadsConfigured] = useState(null);
  const [unitDraft, setUnitDraft] = useState('');
  const [addingUnit, setAddingUnit] = useState(false);
  const [unitBusy, setUnitBusy] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [gradeRes, subjectRes, unitRes, sectionRes, uploadRes] = await Promise.all([
          api('/admin/grades'),
          api('/admin/subjects'),
          api('/admin/units'),
          api('/admin/sections'),
          api('/admin/uploads/status').catch(() => ({ configured: false })),
        ]);
        setUploadsConfigured(Boolean(uploadRes.configured));
        setGrades(gradeRes.items);
        setSubjects(subjectRes.items);
        setUnits(unitRes.items);
        setSections(sectionRes.items);

        if (editing) {
          const data = await api(`/admin/lessons/${id}/editor`);
          setMeta(data);
          setQuizzes(data.quizzes);
          setForm({
            title: data.lesson.title,
            description: data.lesson.description || '',
            subject: data.subject ? data.subject.id : '',
            unit: data.unit ? data.unit.id : '',
            section: data.section ? data.section.id : '',
            videoUrl:
              data.lesson.videoUrl ||
              data.lesson.youtubeUrl ||
              (data.lesson.youtubeId ? `https://www.youtube.com/watch?v=${data.lesson.youtubeId}` : ''),
            videoPending: Boolean(data.lesson.videoPending),
            pdfUrl: data.lesson.pdfUrl || '',
            pdf: data.lesson.pdf && data.lesson.pdf.url ? data.lesson.pdf : null,
            durationMinutes: data.lesson.durationMinutes || '',
            isPublished: data.lesson.isPublished,
            resources: data.lesson.resources || [],
          });
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [editing, id]);

  const gradeOfSubject = useMemo(() => {
    const subject = subjects.find((row) => row._id === form.subject);
    return subject ? String(subject.grade && subject.grade._id ? subject.grade._id : subject.grade) : '';
  }, [subjects, form.subject]);

  const visibleSubjects = subjects.filter((subject) => {
    if (!meta || !meta.subject || !meta.subject.grade) return true;
    return true;
  });

  const unitsForSubject = units.filter((unit) => String(unit.subject) === form.subject);

  async function addUnit() {
    if (unitDraft.trim().length < 2) {
      toast.error('اكتب اسم الوحدة');
      return;
    }
    setUnitBusy(true);
    try {
      const res = await api('/admin/units', {
        method: 'POST',
        body: { title: unitDraft.trim(), subject: form.subject, order: unitsForSubject.length },
      });
      setUnits((current) => [...current, res.item]);
      setSections((current) => [...current, res.section]);
      set('unit', res.item._id);
      if (res.section) set('section', res.section._id);
      setUnitDraft('');
      setAddingUnit(false);
      toast.success('الوحدة اتضافت، ومعاها قسم جاهز');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUnitBusy(false);
    }
  }
  const sectionsForSubject = sections.filter((section) => String(section.subject) === form.subject);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function setResource(index, key, value) {
    setForm((current) => {
      const resources = [...current.resources];
      resources[index] = { ...resources[index], [key]: value };
      return { ...current, resources };
    });
  }

  async function save(event) {
    event.preventDefault();
    const missing = {};
    if (String(form.title || '').trim().length < 3) missing.title = 'اكتب عنوان الدرس';
    if (!form.subject) missing.subject = 'اختار المادة';
    const videoLink = String(form.videoUrl || '').trim();
    if (!form.videoPending && !videoLink) {
      missing.videoUrl = 'حط لينك الفيديو، أو علّم على «الفيديو هيتسجل بعدين»';
    } else if (!form.videoPending && videoLink && !parseVideoLink(videoLink).provider) {
      missing.videoUrl = UNSUPPORTED_VIDEO_MESSAGE;
    }
    if (Object.keys(missing).length) {
      setFieldErrors(missing);
      setError('فيه حاجات ناقصة قبل الحفظ');
      return;
    }
    setSaving(true);
    setError('');
    setFieldErrors({});
    const payload = {
      title: form.title,
      description: form.description,
      subject: form.subject,
      unit: form.unit || null,
      section: form.section || null,
      videoUrl: form.videoPending ? '' : String(form.videoUrl || '').trim(),
      videoPending: Boolean(form.videoPending),
      pdfUrl: form.pdfUrl,
      pdf: form.pdf,
      durationMinutes: form.durationMinutes === '' ? 0 : Number(form.durationMinutes),
      isPublished: form.isPublished,
      resources: form.resources,
    };
    try {
      if (editing) {
        const res = await api(`/admin/lessons/${id}`, { method: 'PATCH', body: payload });
        setForm((current) => ({
          ...current,
          videoUrl: res.item.videoUrl || res.item.youtubeUrl || '',
          resources: res.item.resources || [],
        }));
        toast.success('الدرس اتحفظ');
      } else {
        const res = await api('/admin/lessons', { method: 'POST', body: payload });
        toast.success('الدرس اتضاف');
        navigate(`/admin/lessons/${res.item._id}`);
      }
    } catch (err) {
      if (err.details && err.details.length) {
        setFieldErrors(Object.fromEntries(err.details.map((detail) => [detail.field, detail.message])));
        setError('راجع الحقول اللي تحت');
      } else {
        setError(err.message);
      }
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function addQuiz(event) {
    event.preventDefault();
    try {
      const res = await api('/admin/quizzes', {
        method: 'POST',
        body: {
          title: quizDraft.title,
          kind: quizDraft.kind,
          subject: form.subject,
          lesson: id,
          section: form.section || null,
          durationMinutes: Number(quizDraft.durationMinutes) || 0,
          solutionVideoUrl: quizDraft.solutionVideoUrl,
        },
      });
      setQuizzes((current) => [
        ...current,
        {
          id: res.item._id,
          title: res.item.title,
          kind: res.item.kind,
          questionCount: 0,
          durationMinutes: res.item.durationMinutes,
          solutionVideoId: res.item.solutionVideoId,
        },
      ]);
      setQuizDraft({ title: '', kind: 'quiz', durationMinutes: 10, solutionVideoUrl: '' });
      setShowQuizForm(false);
      toast.success('الكويز اتضاف للدرس — ضيف أسئلته من بنك الأسئلة');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function removeLesson() {
    const sure = await confirm({
      title: 'تحذف الدرس ده؟',
      body: 'الدرس ومذكرته ومواده هيتشالوا من المنصة، ومش هينفع نرجّعهم.',
      confirmLabel: 'أيوه، احذفه',
      danger: true,
    });
    if (!sure) return;
    try {
      await api(`/admin/lessons/${id}`, { method: 'DELETE' });
      toast.success('الدرس اتشال');
      navigate('/admin/lessons');
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (loading) return <SkeletonForm />;

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <div className="crumb">
            <Link to="/admin/lessons">الدروس</Link>
            <i>/</i>
            <span>{editing ? form.title || 'تعديل درس' : 'درس جديد'}</span>
          </div>
          <h2>{editing ? 'تعديل الدرس' : 'درس جديد'}</h2>
          {meta && meta.position ? (
            <p className="small muted">
              <span dir="rtl">ترتيبه {meta.position.index} من {meta.position.total}</span> في {meta.subject ? meta.subject.title : 'المادة'}
            </p>
          ) : null}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {editing ? (
            <>
              <Link className="btn btn-ghost btn-sm" to={`/lesson/${id}`} target="_blank">معاينة الدرس</Link>
              <button type="button" className="btn btn-danger btn-sm" onClick={removeLesson}>حذف</button>
            </>
          ) : null}
        </div>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <form onSubmit={save}>
        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 12 }}>الدرس</h3>
          <div className="field">
            <label htmlFor="title">عنوان الدرس</label>
            <input id="title" value={form.title} onChange={(event) => set('title', event.target.value)} required minLength={3} aria-invalid={Boolean(fieldErrors.title)} />
            {fieldErrors.title ? <span className="field-error">{fieldErrors.title}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="description">وصف قصير</label>
            <textarea id="description" value={form.description} onChange={(event) => set('description', event.target.value)} />
          </div>

          <div className="grid grid-3">
            <div className="field">
              <label htmlFor="subject">المادة</label>
              <select id="subject" value={form.subject} onChange={(event) => set('subject', event.target.value)} required>
                <option value="">اختار المادة</option>
                {visibleSubjects.map((subject) => (
                  <option key={subject._id} value={subject._id}>{subjectLabel(subject, grades)}</option>
                ))}
              </select>
              {fieldErrors.subject ? <span className="field-error">{fieldErrors.subject}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="unit">الوحدة</label>
              <select id="unit" value={form.unit} onChange={(event) => set('unit', event.target.value)}>
                <option value="">بدون وحدة</option>
                {unitsForSubject.map((unit) => (
                  <option key={unit._id} value={unit._id}>{unit.title}</option>
                ))}
              </select>
              {/* a new unit arrives with a section ready, so the teacher never lands
                  on an empty section dropdown after creating one */}
              {addingUnit ? (
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <input
                    value={unitDraft}
                    onChange={(event) => setUnitDraft(event.target.value)}
                    placeholder="اسم الوحدة الجديدة"
                    aria-label="اسم الوحدة الجديدة"
                    style={{ flex: 1, minWidth: 180 }}
                  />
                  <button className="btn btn-sm" type="button" onClick={addUnit} disabled={unitBusy}>ضيف</button>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setAddingUnit(false); setUnitDraft(''); }}>إلغاء</button>
                </div>
              ) : (
                <button className="btn btn-ghost btn-sm" type="button" style={{ marginTop: 8 }} onClick={() => setAddingUnit(true)} disabled={!form.subject}>
                  + ضيف وحدة جديدة
                </button>
              )}
              {fieldErrors.unit ? <span className="field-error">{fieldErrors.unit}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="section">القسم</label>
              <select id="section" value={form.section} onChange={(event) => set('section', event.target.value)}>
                <option value="">بدون قسم</option>
                {sectionsForSubject.map((section) => (
                  <option key={section._id} value={section._id}>{section.title}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 12 }}>الفيديو والمذكرة</h3>
          <div className="field">
            <label htmlFor="video">لينك الفيديو (يوتيوب أو فيسبوك أو فيميو)</label>
            <input
              id="video"
              dir="ltr"
              value={form.videoUrl}
              disabled={form.videoPending}
              onChange={(event) => set('videoUrl', event.target.value)}
              placeholder="https://www.youtube.com/watch?v=… أو https://fb.watch/… أو https://vimeo.com/…"
            />
            <label className="check-line" style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={form.videoPending}
                onChange={(event) => set('videoPending', event.target.checked)}
              />
              <span>الفيديو هيتسجل بعدين — انشر الدرس بالمذكرة والكويز، والطلبة هيشوفوا «الفيديو هينزل قريب»</span>
            </label>
            {fieldErrors.videoUrl ? <span className="field-error">{fieldErrors.videoUrl}</span> : null}
            <span className="tiny muted">
              بيتقبل يوتيوب (watch أو youtu.be أو shorts)، وفيسبوك (videos أو watch أو fb.watch أو لينك المشاركة)، وفيميو — وبيتعرض في فريم جوه المنصة.
              تتبع وقت المشاهدة التلقائي على يوتيوب بس؛ على فيسبوك وفيميو الطالب بيعلّم الدرس كمكتمل بنفسه.
            </span>
          </div>
          <div className="field">
            <label>مذكرة الدرس — ارفع الملف</label>
            <SingleFileUpload
              configured={uploadsConfigured}
              value={form.pdf}
              onChange={(value) => set('pdf', value)}
              folder="memos"
              kind="memo"
              title="اسحب ملف المذكرة هنا أو اضغط للاختيار"
              hint="PDF · حتى 25 ميجا · تقدر تستبدله أو تحذفه في أي وقت"
            />
          </div>

          <div className="grid grid-2">
            <div className="field">
              <label htmlFor="pdf">أو لينك المذكرة (بديل)</label>
              <input id="pdf" dir="ltr" value={form.pdfUrl} onChange={(event) => set('pdfUrl', event.target.value)} placeholder="https://…/summary.pdf" />
              <span className="tiny muted">لو الملف على درايف أو أي مكان تاني، حط اللينك هنا — الطالب بيشوف الملف المرفوع الأول.</span>
            </div>
            <div className="field">
              <label htmlFor="duration">مدة الدرس بالدقايق</label>
              <input id="duration" type="number" min="0" value={form.durationMinutes} onChange={(event) => set('durationMinutes', event.target.value)} />
            </div>
          </div>

          <h3 style={{ margin: '8px 0 10px' }}>صور ولينكات إضافية</h3>
          {form.resources.length === 0 ? <p className="small muted">مفيش مواد إضافية على الدرس.</p> : null}
          {form.resources.map((resource, index) => (
            <div className="resource-row" key={index}>
              <input value={resource.label || ''} onChange={(event) => setResource(index, 'label', event.target.value)} placeholder="اسم المادة" />
              <input dir="ltr" value={resource.url || ''} onChange={(event) => setResource(index, 'url', event.target.value)} placeholder="https://…" />
              <select value={resource.type || 'link'} onChange={(event) => setResource(index, 'type', event.target.value)}>
                <option value="link">لينك</option>
                <option value="pdf">PDF</option>
                <option value="image">صورة</option>
              </select>
              <ResourceUpload
                configured={uploadsConfigured}
                onUploaded={(file) =>
                  setForm((current) => {
                    const resources = [...current.resources];
                    resources[index] = {
                      ...resources[index],
                      url: file.url,
                      label: resources[index].label || file.filename,
                      type: kindFromFilename(file.filename),
                      filename: file.filename,
                      size: file.size,
                    };
                    return { ...current, resources };
                  })
                }
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setForm((current) => ({ ...current, resources: current.resources.filter((_, i) => i !== index) }))}
              >
                حذف
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setForm((current) => ({ ...current, resources: [...current.resources, { label: '', url: '', type: 'link' }] }))}
          >
            أضف مادة
          </button>
        </div>

        <div className="card" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12 }}>
          <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={form.isPublished} onChange={(event) => set('isPublished', event.target.checked)} />
            منشور للطلبة
          </label>
          <button className="btn" type="submit" disabled={saving} style={{ marginInlineStart: 'auto' }}>
            {saving ? 'بيحفظ…' : editing ? 'حفظ التعديلات' : 'أضف الدرس'}
          </button>
        </div>
      </form>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>الكويز والواجب وحلهم</h3>
          {editing ? (
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginInlineStart: 'auto' }} onClick={() => setShowQuizForm((v) => !v)}>
              {showQuizForm ? 'إلغاء' : 'أضف كويز'}
            </button>
          ) : null}
        </div>

        {!editing ? <p className="small muted">احفظ الدرس الأول، وبعدها تقدر تضيف عليه كويز وحل.</p> : null}

        {showQuizForm ? (
          <form onSubmit={addQuiz} style={{ border: '1px dashed var(--line-strong)', borderRadius: 10, padding: 12, marginBottom: 12 }}>
            <div className="grid grid-3">
              <div className="field">
                <label htmlFor="quizTitle">عنوان الكويز</label>
                <input id="quizTitle" value={quizDraft.title} onChange={(event) => setQuizDraft((d) => ({ ...d, title: event.target.value }))} required minLength={3} />
              </div>
              <div className="field">
                <label htmlFor="quizKind">النوع</label>
                <select id="quizKind" value={quizDraft.kind} onChange={(event) => setQuizDraft((d) => ({ ...d, kind: event.target.value }))}>
                  <option value="quiz">كويز</option>
                  <option value="homework">واجب</option>
                  <option value="exam">امتحان</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="quizDuration">المدة بالدقايق</label>
                <input id="quizDuration" type="number" min="0" value={quizDraft.durationMinutes} onChange={(event) => setQuizDraft((d) => ({ ...d, durationMinutes: event.target.value }))} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="quizSolution">فيديو الحل (حل)</label>
              <input id="quizSolution" dir="ltr" value={quizDraft.solutionVideoUrl} onChange={(event) => setQuizDraft((d) => ({ ...d, solutionVideoUrl: event.target.value }))} placeholder="https://www.youtube.com/watch?v=…" />
              <span className="tiny muted">ده الفيديو اللي بيظهر في صف «حل» جنب الكويز.</span>
            </div>
            <button className="btn btn-sm" type="submit">أضف الكويز</button>
          </form>
        ) : null}

        {quizzes.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>مفيش كويز على الدرس ده.</p>
        ) : (
          quizzes.map((quiz) => (
            <div className="list-row" key={quiz.id}>
              <div className="grow">
                <strong>{quiz.title}</strong>
                <div className="tiny muted">
                  <Badge tone={KIND_TONE[quiz.kind]}>{KIND_LABELS[quiz.kind]}</Badge> {quiz.questionCount} سؤال
                  {quiz.durationMinutes ? ` · ${quiz.durationMinutes} دقيقة` : ''}
                  {quiz.solutionVideoId ? ' · فيه فيديو حل' : ' · بدون فيديو حل'}
                </div>
              </div>
              <Link className="btn btn-ghost btn-sm" to={`/admin/quizzes/${quiz.id}`}>تعديل الأسئلة والحل</Link>
            </div>
          ))
        )}
      </div>
    </div>
  );
}


/** Upload a resource file (PDF, Word or image) straight into the row's url field. */
function ResourceUpload({ configured, onUploaded }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  if (configured === false) return <span className="tiny muted">الرفع مش مفعّل</span>;

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => inputRef.current && inputRef.current.click()}>
        {busy ? 'بيرفع…' : 'ارفع ملف'}
      </button>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
        onChange={async (event) => {
          const file = event.target.files && event.target.files[0];
          event.target.value = '';
          if (!file) return;
          const problem = checkFile(file, 'resource');
          if (problem) {
            toast.error(problem);
            return;
          }
          setBusy(true);
          try {
            onUploaded(await uploadFile({ file, folder: 'resources', kind: 'resource' }));
            toast.success('الملف اترفع');
          } catch (err) {
            toast.error(err.message || 'الرفع فشل');
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
