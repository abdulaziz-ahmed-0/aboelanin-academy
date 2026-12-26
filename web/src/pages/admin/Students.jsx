import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { Badge, Empty } from '../../components/bits';
import { Skeleton } from '../../components/Skeleton';
import { useConfirm } from '../../components/ConfirmDialog';

export default function AdminStudents() {
  const confirm = useConfirm();
  const [students, setStudents] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  // the temporary password is shown once, then only exists in the teacher's hands
  const [temp, setTemp] = useState(null);
  const [tempBusy, setTempBusy] = useState(null);
  // deleting an account is permanent, so it asks twice: a confirm box, then the name
  const [deleteBusy, setDeleteBusy] = useState(null);

  async function load(term = '') {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (term.trim()) params.set('q', term.trim());
      const res = await api(`/admin/students?${params.toString()}`);
      setStudents(res.items);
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
  }, []);

  const totals = useMemo(() => {
    const withAttempts = students.filter((student) => student.attempts > 0);
    const average = withAttempts.length
      ? Math.round(withAttempts.reduce((sum, student) => sum + (student.averageScore || 0), 0) / withAttempts.length)
      : null;
    return { count: students.length, active: students.filter((student) => student.isActive !== false).length, average };
  }, [students]);

  async function makeTempPassword(student) {
    const sure = await confirm({
      title: `هتعمل باسورد مؤقت لـ ${student.name}؟`,
      body: 'كلمة السر القديمة هتبطل، وأي جلسة مفتوحة هتخرج، والطالب لازم يغيّرها أول ما يدخل.',
      confirmLabel: 'أيوه، اعمل باسورد مؤقت',
    });
    if (!sure) return;
    setTempBusy(student.id);
    try {
      const data = await api(`/admin/students/${student.id}/temp-password`, { method: 'POST' });
      setTemp({ name: student.name, email: student.email, password: data.password });
      setStudents((current) =>
        current.map((row) => (row.id === student.id ? { ...row, mustChangePassword: true } : row))
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTempBusy(null);
    }
  }

  async function copyTemp() {
    if (!temp) return;
    try {
      await navigator.clipboard.writeText(temp.password);
      toast.success('اتنسخ');
    } catch (err) {
      toast.error('مقدرناش ننسخ، اكتبها بإيدك');
    }
  }

  async function toggle(student) {
    setBusyId(student.id);
    const next = student.isActive === false;
    try {
      await api(`/admin/students/${student.id}`, { method: 'PATCH', body: { isActive: next } });
      setStudents((current) => current.map((row) => (row.id === student.id ? { ...row, isActive: next } : row)));
      toast.success(next ? `فتحنا حساب ${student.name}` : `قفلنا حساب ${student.name}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function removeStudent(student) {
    // one dialog asks the question and takes the typed name: no native confirm,
    // and no second native prompt after it
    const sure = await confirm({
      title: `هتحذف حساب ${student.name} نهائيًا؟`,
      body: `${student.email}\n\nده مش هيرجع: الحساب ومحاولات الكويزات وتقدمه في الدروس وروابط ولي الأمر بتاعته هتتمسح كلها.`,
      confirmLabel: 'أيوه، احذف الحساب',
      danger: true,
      requireText: student.name,
    });
    if (!sure) return;
    setDeleteBusy(student.id);
    try {
      const res = await api(`/admin/students/${student.id}`, { method: 'DELETE' });
      setStudents((current) => current.filter((row) => row.id !== student.id));
      const counts = res.deleted || {};
      toast.success(`اتحذف ${student.name} — ${counts.attempts || 0} محاولة و${counts.progress || 0} تقدم اتشالوا معاه`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleteBusy(null);
    }
  }

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2>الطلاب</h2>
          <p className="small muted">
            {totals.count} طالب · {totals.active} حساب مفتوح
            {totals.average !== null ? ` · متوسط الدرجات ${totals.average}%` : ''}
          </p>
        </div>
      </div>

      <div className="filters-bar">
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') load(event.currentTarget.value);
          }}
          placeholder="دوّر بالاسم أو الإيميل أو الموبايل… واضغط Enter"
          aria-label="بحث في الطلاب"
        />
        <button className="btn btn-ghost btn-sm" type="button" onClick={() => load(q)}>بحث</button>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <div className="card table-card">
        {loading ? (
          <div style={{ padding: 12 }}>
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} style={{ marginBottom: 12 }}>
                <Skeleton height={16} width={`${64 - index * 5}%`} />
              </div>
            ))}
          </div>
        ) : students.length === 0 ? (
          <Empty
            title="مفيش طلاب هنا"
            body={q ? 'مفيش حد بالاسم ده. جرّب تدوّر بالإيميل أو الموبايل.' : 'أول ما طالب يعمل حساب، هيتكتب هنا لوحده.'}
          />
        ) : (
          <table className="lesson-table">
            <thead>
              <tr><th>الطالب</th><th>الصف</th><th>دروس خلّصها</th><th>محاولات</th><th>المتوسط</th><th>الحالة</th><th /></tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td className="cell-main">
                    {student.name}
                    <div className="tiny muted">{student.email}{student.phone ? ` · ${student.phone}` : ''}</div>
                  </td>
                  <td className="small muted" data-label="الصف">{student.grade || '—'}</td>
                  <td className="small muted" data-label="دروس خلّصها">{student.completedLessons}</td>
                  <td className="small muted" data-label="محاولات">{student.attempts}</td>
                  <td data-label="المتوسط">
                    {student.averageScore === null ? <span className="small muted">—</span> : (
                      <Badge tone={student.averageScore >= 50 ? 'green' : 'rose'}>{student.averageScore}%</Badge>
                    )}
                  </td>
                  <td data-label="الحالة">
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Badge tone={student.isActive === false ? 'rose' : 'green'}>{student.isActive === false ? 'مقفول' : 'مفتوح'}</Badge>
                      {student.mustChangePassword ? <Badge tone="amber">باسورد مؤقت</Badge> : null}
                    </div>
                  </td>
                  <td className="cell-actions">
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          disabled={tempBusy === student.id}
                          onClick={() => makeTempPassword(student)}
                          title="باسورد مؤقت تتقوله للطالب بنفسك"
                        >
                          {tempBusy === student.id ? '…' : 'باسورد مؤقت'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busyId === student.id}
                          onClick={() => toggle(student)}
                        >
                          {student.isActive === false ? 'افتح الحساب' : 'اقفل الحساب'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm danger"
                          disabled={deleteBusy === student.id}
                          onClick={() => removeStudent(student)}
                          title="حذف الحساب نهائيًا"
                        >
                          {deleteBusy === student.id ? '…' : 'حذف'}
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {temp ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="باسورد مؤقت">
          <div className="modal-card">
            <h3 style={{ marginTop: 0 }}>باسورد مؤقت لـ {temp.name}</h3>
            <p className="small muted">
              الكلمة دي بتظهر مرة واحدة بس. ابعتها للطالب (واتساب أو كلام)، وهو لازم يغيّرها أول ما يدخل.
            </p>
            <div className="temp-password" dir="ltr">{temp.password}</div>
            <p className="tiny muted" dir="ltr">{temp.email}</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-soft" onClick={copyTemp}>انسخ الكلمة</button>
              <button type="button" className="btn" onClick={() => setTemp(null)}>قفل</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
