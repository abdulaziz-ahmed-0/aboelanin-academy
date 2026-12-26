import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, setToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Badge, Progress, formatDate } from '../components/bits';
import { SkeletonAccount } from '../components/Skeleton';
import TeacherAccount from './TeacherAccount';
import { usePageMeta } from '../lib/meta';
import PasswordField from '../components/PasswordField';

function Stat({ label, value, hint, ltr = false }) {
  return (
    <div className="stat-tile">
      <span className="stat-label">{label}</span>
      <strong className="stat-value" {...(ltr ? { dir: 'ltr', style: { unicodeBidi: 'isolate', textAlign: 'start' } } : {})}>
        {value}
      </strong>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </div>
  );
}

export default function Account() {
  usePageMeta('حسابي');
  const { user, logout, refresh } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('progress');
  const [dashboard, setDashboard] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [links, setLinks] = useState([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [grades, setGrades] = useState([]);
  const [gradeValue, setGradeValue] = useState('');
  const [gradeBusy, setGradeBusy] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwBusy, setPwBusy] = useState(false);

  async function loadAll() {
    try {
      const [dash, tries, parentLinks] = await Promise.all([api('/me/dashboard'), api('/attempts'), api('/parent-links')]);
      setDashboard(dash);
      setAttempts(tries.items);
      setLinks(parentLinks.items);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  // the full grade list: the catalog is filtered for a student, this one is not
  useEffect(() => {
    if (tab !== 'profile' || grades.length) return;
    api('/grades?scope=picker')
      .then((data) => setGrades(data.grades || []))
      .catch(() => setGrades([]));
  }, [tab, grades.length]);

  // the saved grade is an id, so pick the matching slug once the list is here
  useEffect(() => {
    if (!user || !grades.length) return;
    const mine = grades.find((grade) => String(grade.id) === String(user.grade));
    if (mine) setGradeValue(mine.slug);
  }, [user, grades]);

  async function changeGrade(event) {
    event.preventDefault();
    if (!gradeValue) return;
    setGradeBusy(true);
    try {
      await api('/auth/me', { method: 'PATCH', body: { gradeSlug: gradeValue } });
      // the new grade has to reach the header, the footer and the catalog, so the
      // signed-in user is refreshed in place; the catalog refetches on the change
      await refresh();
      const fresh = await api('/me/dashboard');
      setDashboard(fresh);
      toast.success('صفك اتغيّر — المواد والصفوف اتحدّثت');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGradeBusy(false);
    }
  }

  async function createLink() {
    try {
      const res = await api('/parent-links', { method: 'POST', body: { label: 'ولي الأمر' } });
      setLinks((current) => [res.link, ...current]);
      toast.success('اللينك جاهز، ابعت لولي أمرك');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function revoke(id) {
    try {
      await api(`/parent-links/${id}`, { method: 'DELETE' });
      setLinks((current) => current.filter((link) => link.id !== id));
      toast.success('اللينك اتلغى');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    const errors = {};
    if (!pw.currentPassword) errors.currentPassword = 'اكتب كلمة السر الحالية';
    if (!pw.newPassword) errors.newPassword = 'اكتب كلمة السر الجديدة';
    else if (pw.newPassword.length < 8) errors.newPassword = 'كلمة السر الجديدة ٨ حروف على الأقل';
    if (pw.confirm !== pw.newPassword) errors.confirm = 'التأكيد مش مطابق لكلمة السر الجديدة';
    setPwErrors(errors);
    if (Object.keys(errors).length) return;

    setPwBusy(true);
    try {
      const data = await api('/auth/password', { method: 'PATCH', body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      // changing the password ends the old session, so keep the fresh token
      if (data && data.token) setToken(data.token);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('كلمة السر اتغيرت');
    } catch (err) {
      if (err.details && err.details.length) {
        setPwErrors(Object.fromEntries(err.details.map((detail) => [detail.field, detail.message])));
      } else {
        setPwErrors({ currentPassword: err.message });
      }
    } finally {
      setPwBusy(false);
    }
  }

  const isTeacher = user && user.role === 'admin';
  if (isTeacher) return <TeacherAccount />;

  if (!dashboard) return <SkeletonAccount />;

  const lessonsWatched = dashboard.subjects.reduce((sum, subject) => sum + subject.completedCount, 0);
  const lessonsTotal = dashboard.subjects.reduce((sum, subject) => sum + subject.lessonCount, 0);
  const average = attempts.length ? Math.round(attempts.reduce((sum, row) => sum + row.percent, 0) / attempts.length) : null;
  const joined = user && user.createdAt ? formatDate(user.createdAt) : null;
  const isAdmin = user && user.role === 'admin';

  return (
    <div className="container page">
      <div className="profile-head">
        <div className="profile-id">
          <span className="avatar profile-avatar" style={{ background: user ? user.avatarColor : 'var(--primary)' }}>
            {user ? user.name.trim().charAt(0) : '؟'}
          </span>
          <div>
            <span className="eyebrow">{isAdmin ? 'حساب المستر' : 'حسابي'}</span>
            <h1>{user ? user.name : 'حسابك'}</h1>
            <p className="small muted">
              <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{user ? user.email : ''}</span>
              {dashboard.grade ? ` · ${dashboard.grade.title}` : ''}
              {joined ? ` · معانا من ${joined}` : ''}
            </p>
          </div>
        </div>
        <div className="profile-actions">
          {isAdmin ? <Link className="btn" to="/admin">لوحة المستر</Link> : null}
          {dashboard.continueLesson ? (
            <Link className="btn btn-ghost" to={`/lesson/${dashboard.continueLesson.id}`}>كمّل من حيث وقفت</Link>
          ) : null}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => { logout(); navigate('/'); }}
          >
            خروج
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <Stat label="دروس خلّصتها" value={`${lessonsWatched} / ${lessonsTotal}`} hint="من مواد صفك" ltr />
        <Stat label="كويزات سلّمتها" ltr value={attempts.length} hint={attempts.length ? `آخرها ${formatDate(attempts[0].submittedAt)}` : 'لسه ماتسلّمتش كويز'} />
        <Stat label="متوسط الدرجات" ltr value={average === null ? '—' : `${average}%`} hint={average === null ? 'بعد أول كويز' : 'على كل المحاولات'} />
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <div className="tabs">
        <button type="button" className={tab === 'progress' ? 'active' : ''} onClick={() => setTab('progress')}>تقدمي</button>
        <button type="button" className={tab === 'attempts' ? 'active' : ''} onClick={() => setTab('attempts')}>درجاتي</button>
        <button type="button" className={tab === 'parent' ? 'active' : ''} onClick={() => setTab('parent')}>ولي الأمر</button>
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>بياناتي</button>
        <button type="button" className={tab === 'security' ? 'active' : ''} onClick={() => setTab('security')}>الأمان</button>
      </div>

      {tab === 'progress' ? (
        dashboard.subjects.length === 0 ? (
          <div className="empty">
            <h2>لسه مفيش مواد لصفك</h2>
            <p>المستر بينزّل الدروس أول ما تجهز. جرّب تبص على باقي الصفوف.</p>
            <Link className="btn btn-ghost" to="/stages">كل الصفوف</Link>
          </div>
        ) : (
          <div className="grid grid-3">
            {dashboard.subjects.map((subject) => (
              <Link key={subject.id} to={`/subject/${subject.slug}`} className="card subject-card">
                <div className="subject-card-head">
                  <span className="subject-dot" style={{ background: subject.color }} />
                  <strong>{subject.title}</strong>
                  <span className="small muted" style={{ marginInlineStart: 'auto' }}>{subject.percent}%</span>
                </div>
                <div className="subject-card-grade">{dashboard.grade ? dashboard.grade.title : ''}</div>
                <Progress value={subject.percent} color={subject.color} />
                <div className="small muted" style={{ marginTop: 8 }}>
                  <span dir="rtl">
                    {subject.lessonCount === 0
                      ? 'الدروس لسه بتتنزل'
                      : `${subject.completedCount} من ${subject.lessonCount} درس مكتمل`}
                  </span>
                  {subject.averageQuizScore !== null ? ` · متوسط الكويزات ${subject.averageQuizScore}%` : ''}
                </div>
              </Link>
            ))}
          </div>
        )
      ) : null}

      {tab === 'attempts' ? (
        attempts.length === 0 ? (
          <div className="empty">
            <h2>لسه ماسلّمتش كويز</h2>
            <p>أول ما تخلّص كويز، درجتك هتظهر هنا.</p>
            <Link className="btn btn-ghost" to="/stages">اختار مادة</Link>
          </div>
        ) : (
          <div className="card table-card">
            <table className="lesson-table">
              <thead>
                <tr><th>الكويز</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th><th /></tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => (
                  <tr key={attempt._id}>
                    <td className="cell-main">{attempt.quiz ? attempt.quiz.title : 'كويز'}</td>
                    <td className="small" data-label="الدرجة">
                      <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{attempt.score} / {attempt.totalPoints}</span>
                    </td>
                    <td data-label="النسبة">
                      {attempt.needsReview ? <Badge tone="amber">في انتظار التصحيح</Badge> : <Badge tone={attempt.percent >= 50 ? 'green' : 'rose'}>{attempt.percent}%</Badge>}
                    </td>
                    <td className="small muted" data-label="التاريخ">{formatDate(attempt.submittedAt)}</td>
                    <td className="cell-actions">
                      <Link className="btn btn-ghost btn-sm" to={`/result/${attempt._id}`}>المراجعة</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === 'parent' ? (
        <div className="card">
          <h2 style={{ marginBottom: 6 }}>لينك ولي الأمر</h2>
          <p className="small muted" style={{ marginBottom: 14 }}>
            ابعت اللينك لولي أمرك، وهيشوف تقدمك ودرجاتك من غير ما يعمل حساب. تقدر تلغيه في أي وقت.
          </p>
          {notice ? <div className="form-ok">{notice}</div> : null}
          {links.length === 0 ? (
            <button className="btn" type="button" onClick={createLink}>اعمل لينك</button>
          ) : (
            links.map((link) => (
              <div key={link.id}>
                <div className="token-box">
                  <input readOnly dir="ltr" value={`${window.location.origin}/parent/${link.token}`} onFocus={(event) => event.target.select()} />
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/parent/${link.token}`);
                      toast.success('اتنسخ');
                    }}
                  >
                    انسخ
                  </button>
                  <button className="btn btn-ghost" type="button" onClick={() => revoke(link.id)}>إلغاء</button>
                </div>
                <p className={`small ${link.expired ? 'form-error' : 'muted'}`} style={{ margin: '6px 2px 14px' }}>
                  {link.expired
                    ? `اللينك ده انتهى${link.expiresAt ? ` في ${formatDate(link.expiresAt)}` : ''} — اعمل لينك جديد تحت`
                    : link.expiresAt
                      ? <span dir="rtl">بينتهي في {formatDate(link.expiresAt)} — بعد كده محتاج تعمل لينك جديد</span>
                      : null}
                </p>
              </div>
            ))
          )}
          {links.length > 0 ? (
            <button className="btn btn-ghost" type="button" onClick={createLink}>اعمل لينك جديد</button>
          ) : null}
        </div>
      ) : null}

      {tab === 'profile' ? (
        <div className="card profile-security">
          <h2>بياناتي</h2>
          <p className="small muted">
            الصف هو اللي بيحدد المواد اللي بتشوفها. لو اخترت صف غلط وقت التسجيل، غيّره من هنا.
          </p>
          <form onSubmit={changeGrade}>
            <div className="field">
              <label htmlFor="grade">الصف الدراسي</label>
              <select id="grade" value={gradeValue} onChange={(event) => setGradeValue(event.target.value)}>
                <option value="">اختار صفك</option>
                {grades.map((grade) => (
                  <option key={grade.slug} value={grade.slug}>{grade.title}</option>
                ))}
              </select>
            </div>
            <button className="btn" type="submit" disabled={gradeBusy || !gradeValue}>
              {gradeBusy ? 'بيتحفظ…' : 'غيّر الصف'}
            </button>
          </form>
        </div>
      ) : null}

      {tab === 'security' ? (
        <div className="card profile-security">
          <h2>تغيير كلمة السر</h2>
          <p className="small muted">اختار كلمة سر جديدة ٨ حروف على الأقل، ومتشاركهاش مع حد.</p>
          <form onSubmit={changePassword}>
            <div className="field">
              <label htmlFor="currentPassword">كلمة السر الحالية</label>
              <PasswordField
                id="currentPassword"
                autoComplete="current-password"
                value={pw.currentPassword}
                onChange={(event) => setPw((f) => ({ ...f, currentPassword: event.target.value }))}
              />
              {pwErrors.currentPassword ? <span className="field-error">{pwErrors.currentPassword}</span> : null}
            </div>
            <div className="auth-row">
              <div className="field">
                <label htmlFor="newPassword">كلمة السر الجديدة</label>
                <PasswordField
                  id="newPassword"
                  autoComplete="new-password"
                  value={pw.newPassword}
                  onChange={(event) => setPw((f) => ({ ...f, newPassword: event.target.value }))}
                />
                {pwErrors.newPassword ? <span className="field-error">{pwErrors.newPassword}</span> : null}
              </div>
              <div className="field">
                <label htmlFor="confirmPassword">تأكيد كلمة السر</label>
                <PasswordField
                  id="confirmPassword"
                  autoComplete="new-password"
                  value={pw.confirm}
                  onChange={(event) => setPw((f) => ({ ...f, confirm: event.target.value }))}
                />
                {pwErrors.confirm ? <span className="field-error">{pwErrors.confirm}</span> : null}
              </div>
            </div>
            <button className="btn" type="submit" disabled={pwBusy}>{pwBusy ? 'بيتحفظ…' : 'غيّر كلمة السر'}</button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
