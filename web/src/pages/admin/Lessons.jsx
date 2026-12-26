import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { Badge } from '../../components/bits';
import { SkeletonRows } from '../../components/Skeleton';
import UnitsManager from './UnitsManager';
import CollapsibleRows from '../../components/CollapsibleRows';
import { readCollapse, writeCollapse } from '../../lib/collapse';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../components/ConfirmDialog';
import { subjectLabel } from '../../lib/subjectLabel';

const VIDEO_BADGE = { youtube: 'فيديو', facebook: 'فيديو فيسبوك', vimeo: 'فيديو فيميو' };

// a lesson saved before other providers existed only has youtubeId
function videoBadge(lesson) {
  const provider = lesson.videoProvider || (lesson.youtubeId ? 'youtube' : '');
  const hasVideo = provider === 'facebook' ? Boolean(lesson.videoUrl) : Boolean(provider && (lesson.videoId || lesson.youtubeId));
  if (hasVideo) return <Badge tone="teal">{VIDEO_BADGE[provider] || 'فيديو'}</Badge>;
  return lesson.videoPending ? <Badge tone="amber">هيتسجل بعدين</Badge> : <Badge tone="rose">بدون فيديو</Badge>;
}

export default function AdminLessons() {
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [lessons, setLessons] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [units, setUnits] = useState([]);
  const [sections, setSections] = useState([]);
  const [filters, setFilters] = useState({ q: '', grade: '', subject: '', section: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dragIndex, setDragIndex] = useState(null);
  const [dragGroup, setDragGroup] = useState('');
  const [groupState, setGroupState] = useState({});
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);

  const loadLessons = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.q) params.set('q', filters.q);
      if (filters.subject) params.set('subject', filters.subject);
      else if (filters.grade) params.set('grade', filters.grade);
      if (filters.section) params.set('section', filters.section);
      const res = await api(`/admin/lessons?${params.toString()}`);
      setLessons(res.items);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    Promise.all([api('/admin/grades'), api('/admin/subjects'), api('/admin/units'), api('/admin/sections')])
      .then(([gradeRes, subjectRes, unitRes, sectionRes]) => {
        setGrades(gradeRes.items);
        setSubjects(subjectRes.items);
        setUnits(unitRes.items);
        setSections(sectionRes.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadLessons, 220);
    return () => clearTimeout(timer);
  }, [loadLessons]);

  const gradeById = useMemo(() => new Map(grades.map((grade) => [grade._id, grade])), [grades]);
  const subjectById = useMemo(() => new Map(subjects.map((subject) => [subject._id, subject])), [subjects]);
  const unitById = useMemo(() => new Map(units.map((unit) => [unit._id, unit])), [units]);
  const sectionById = useMemo(() => new Map(sections.map((section) => [section._id, section])), [sections]);

  const visibleSubjects = filters.grade
    ? subjects.filter((subject) => String(subject.grade) === filters.grade || String(subject.grade._id) === filters.grade)
    : subjects;

  // drag-to-reorder inside the list the teacher is looking at
  function onDragStart(index) {
    setDragIndex(index);
  }

  async function onDrop(index) {
    if (dragIndex === null || dragIndex === index) {
      setDragIndex(null);
      return;
    }
    const next = [...lessons];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(index, 0, moved);
    setLessons(next);
    setDragIndex(null);

    const subjectId = String(moved.subject && moved.subject._id ? moved.subject._id : moved.subject);
    if (!subjectId) return;
    const sameSubject = next.filter((lesson) => String(lesson.subject && lesson.subject._id ? lesson.subject._id : lesson.subject) === subjectId);

    setSaving(true);
    try {
      await api('/admin/lessons/reorder', {
        method: 'PATCH',
        body: { orderedIds: sameSubject.map((lesson) => lesson._id), subject: subjectId },
      });
      toast.success('الترتيب اتحفظ');
    } catch (err) {
      toast.error(err.message);
      loadLessons();
    } finally {
      setSaving(false);
    }
  }

  async function remove(lesson) {
    const sure = await confirm({
      title: 'تحذف الدرس ده؟',
      body: `«${lesson.title}» هيتشال من المنصة. الكويزات اللي عليه هتفضل موجودة، بس مش هتكون مربوطة بيه.`,
      confirmLabel: 'أيوه، احذفه',
      danger: true,
    });
    if (!sure) return;
    try {
      await api(`/admin/lessons/${lesson._id}`, { method: 'DELETE' });
      setLessons((current) => current.filter((item) => item._id !== lesson._id));
      toast.success('الدرس اتشال');
    } catch (err) {
      toast.error(err.message);
    }
  }

  const groupKeyBase = `abn.collapse.${user ? user.email || user.id : 'guest'}.admin.lessons.${filters.subject || 'all'}`;
  const savedGroups = { ...(readCollapse(groupKeyBase) || {}), ...groupState };
  const groupOpen = (key) => (savedGroups[key] === undefined ? true : Boolean(savedGroups[key]));
  const toggleGroup = (key) => {
    const next = { ...savedGroups, [key]: !groupOpen(key) };
    setGroupState(next);
    writeCollapse(groupKeyBase, next);
  };
  // grouped by unit when a subject is chosen, by subject when the whole school is shown
  const groups = [];
  const seenGroup = new Map();
  for (const lesson of lessons) {
    const subjectId = String(lesson.subject && lesson.subject._id ? lesson.subject._id : lesson.subject || '');
    const key = filters.subject ? String(lesson.unit || 'no-unit') : subjectId || 'no-subject';
    if (!seenGroup.has(key)) {
      const unit = filters.subject ? unitById.get(key) : null;
      const subject = subjectById.get(key);
      const gradeOf = subject ? gradeById.get(String(subject.grade && subject.grade._id ? subject.grade._id : subject.grade)) : null;
      const title = filters.subject
        ? (unit ? unit.title : 'بدون وحدة')
        : (subject ? (gradeOf ? `${gradeOf.title} — ${subject.title}` : subject.title) : 'بدون مادة');
      const group = { key, title, items: [], unpublished: 0 };
      seenGroup.set(key, group);
      groups.push(group);
    }
    const group = seenGroup.get(key);
    group.items.push(lesson);
    if (!lesson.isPublished) group.unpublished += 1;
  }


  function renderRow(lesson, groupId) {
    const index = lessons.indexOf(lesson);
    const subject = subjectById.get(String(lesson.subject && lesson.subject._id ? lesson.subject._id : lesson.subject));
    const grade = subject ? gradeById.get(String(subject.grade && subject.grade._id ? subject.grade._id : subject.grade)) : null;
    const unit = lesson.unit ? unitById.get(String(lesson.unit)) : null;
    const section = lesson.section ? sectionById.get(String(lesson.section)) : null;
    return (
      <tr
        key={lesson._id}
        className={`drag-row ${dragIndex === index ? 'dragging' : ''}`}
        draggable
        onDragStart={() => { onDragStart(index); setDragGroup(groupId); }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={() => { if (dragGroup === groupId) onDrop(index); setDragGroup(''); }}
        onDragEnd={() => { setDragIndex(null); setDragGroup(''); }}
      >
        <td className="drag-handle" title="اسحب لتغيير الترتيب">⋮⋮</td>
        <td className="cell-main">
          <Link to={`/admin/lessons/${lesson._id}`} style={{ fontWeight: 500 }}>{lesson.title}</Link>
          <div className="tiny muted">
            {unit ? unit.title : 'بدون وحدة'}
            {lesson.isPublished ? '' : ' · مش منشور'}
          </div>
        </td>
        <td className="small muted" data-label="الصف">{grade ? grade.title : '—'}</td>
        <td className="small muted" data-label="المادة">
          {subject ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span className="subject-dot" style={{ background: subject.color }} />
              {subject.title}
            </span>
          ) : '—'}
        </td>
        <td className="small muted" data-label="القسم">{section ? section.title : '—'}</td>
        <td data-label="الفيديو">
          {videoBadge(lesson)}
        </td>
        <td className="cell-actions">
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <Link className="btn btn-ghost btn-sm" to={`/admin/lessons/${lesson._id}`}>تعديل</Link>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(lesson)}>حذف</button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <div>
      <UnitsManager
        subjects={subjects}
        units={units}
        sections={sections}
        subjectId={filters.subject}
        onChanged={async () => {
          const [unitRes, sectionRes] = await Promise.all([api('/admin/units'), api('/admin/sections')]);
          setUnits(unitRes.items);
          setSections(sectionRes.items);
          await loadLessons();
        }}
      />
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2>الدروس</h2>
          <p className="small muted">كل درس بكل حاجة تخصه: الفيديو، المذكرة، الكويز، وحل الكويز.</p>
        </div>
        <Link className="btn" to="/admin/lessons/new">درس جديد</Link>
      </div>

      <div className="filters-bar">
        <input
          value={filters.q}
          onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
          placeholder="دوّر بعنوان الدرس…"
          aria-label="بحث في الدروس"
        />
        <select
          value={filters.grade}
          onChange={(event) => setFilters((current) => ({ ...current, grade: event.target.value, subject: '', section: '' }))}
          aria-label="الصف"
        >
          <option value="">كل الصفوف</option>
          {grades.map((grade) => (
            <option key={grade._id} value={grade._id}>{grade.title}</option>
          ))}
        </select>
        <select
          value={filters.subject}
          onChange={(event) => setFilters((current) => ({ ...current, subject: event.target.value, section: '' }))}
          aria-label="المادة"
        >
          <option value="">كل المواد</option>
          {visibleSubjects.map((subject) => (
            <option key={subject._id} value={subject._id}>{subjectLabel(subject, grades)}</option>
          ))}
        </select>
        <select
          value={filters.section}
          onChange={(event) => setFilters((current) => ({ ...current, section: event.target.value }))}
          aria-label="القسم"
        >
          <option value="">كل الأقسام</option>
          {sections
            .filter((section) => !filters.subject || String(section.subject) === filters.subject)
            .map((section) => (
              <option key={section._id} value={section._id}>{section.title}</option>
            ))}
        </select>
      </div>

      {error ? <div className="form-error">{error}</div> : null}
      {saving ? <div className="form-ok">بيحفظ الترتيب…</div> : null}

      <div className="card table-card">
        {loading ? (
          <SkeletonRows count={7} />
        ) : lessons.length === 0 ? (
          <div className="empty" style={{ border: 0 }}>
            <h2>مفيش دروس بالفلتر ده</h2>
            <p>جرّب صف تاني، أو امسح البحث.</p>
            <Link className="btn btn-ghost btn-sm" to="/admin/lessons/new">أضف درس</Link>
          </div>
        ) : (
          <table className="lesson-table">
            <thead>
              <tr>
                <th style={{ width: 30 }} />
                <th>الدرس</th>
                <th>الصف</th>
                <th>المادة</th>
                <th>القسم</th>
                <th>الفيديو</th>
                <th />
              </tr>
            </thead>
            {groups.map((group) => (
              <CollapsibleRows
                key={group.key}
                id={group.key}
                title={group.title}
                meta={`${group.items.length} درس`}
                badge={group.unpublished ? <span className="badge badge-warn">فيه {group.unpublished} مش منشور</span> : null}
                open={groupOpen(group.key)}
                onToggle={() => toggleGroup(group.key)}
                colSpan={7}
              >
                {group.items.map((lesson) => renderRow(lesson, group.key))}
              </CollapsibleRows>
            ))}

          </table>
        )}
      </div>
      <p className="tiny muted" style={{ marginTop: 10 }}>
        اسحب أي درس من المقبض اللي على اليمين لتغيير ترتيبه في المنهج، والترتيب بيتحفظ لوحده.
      </p>
    </div>
  );
}
