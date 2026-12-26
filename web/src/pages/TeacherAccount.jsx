import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, setToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/bits';
import { SkeletonForm } from '../components/Skeleton';
import { usePageMeta } from '../lib/meta';
import PasswordField from '../components/PasswordField';

const KIND_LABEL = { quiz: 'كويز', homework: 'واجب', exam: 'امتحان' };

/**
 * The teacher's own account page.
 *
 * A teacher has no lessons to finish, no grades to collect and no parent to send
 * a report to, so those tabs are not rendered at all rather than shown empty.
 * What he does need is a way to open a published quiz and take it exactly as a
 * student would, before students see it. Those attempts are stored with
 * trial: true and never counted in student results, averages or parent reports.
 */
export default function TeacherAccount() {
  usePageMeta('حساب المستر');
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('trial');
  const [quizzes, setQuizzes] = useState(null);
  const [error, setError] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    api('/admin/quizzes?limit=100')
      .then((res) => setQuizzes((res.items || []).filter((quiz) => quiz.isPublished)))
      .catch((err) => setError(err.message));
  }, []);

  async function changePassword(event) {
    event.preventDefault();
    const next = {};
    if (!pw.currentPassword) next.currentPassword = 'اكتب كلمة السر الحالية';
    if (!pw.newPassword) next.newPassword = 'اكتب كلمة السر الجديدة';
    else if (pw.newPassword.length < 8) next.newPassword = 'كلمة السر الجديدة ٨ حروف على الأقل';
    if (pw.confirm !== pw.newPassword) next.confirm = 'التأكيد مش مطابق لكلمة السر الجديدة';
    setPwErrors(next);
    if (Object.keys(next).length) return;
    setPwBusy(true);
    try {
      const data = await api('/auth/password', { method: 'PATCH', body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      // changing the password ends the old session, so keep the fresh token
      if (data && data.token) setToken(data.token);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('كلمة السر اتغيرت');
    } catch (err) {
      setPwErrors({ currentPassword: err.message });
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div className="container page">
      <div className="profile-head">
        <div className="profile-id">
          <span className="avatar profile-avatar" style={{ background: user ? user.avatarColor : 'var(--primary)' }}>
            {user ? user.name.trim().charAt(0) : '؟'}
          </span>
          <div>
            <span className="eyebrow">حساب المستر</span>
            <h1>{user ? user.name : 'حسابك'}</h1>
            <p className="small muted">
              <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{user ? user.email : ''}</span>
              <span> · حساب تدريس</span>
            </p>
          </div>
        </div>
        <div className="profile-actions">
          <Link className="btn" to="/admin">لوحة المستر</Link>
          <button type="button" className="btn btn-ghost" onClick={() => { logout(); navigate('/'); }}>
            خروج
          </button>
        </div>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <div className="tabs">
        <button type="button" className={tab === 'trial' ? 'active' : ''} onClick={() => setTab('trial')}>جرّب الكويزات</button>
        <button type="button" className={tab === 'security' ? 'active' : ''} onClick={() => setTab('security')}>الأمان</button>
      </div>

      {tab === 'trial' ? (
        <div className="card">
          <h2 style={{ marginBottom: 6 }}>جرّب الكويز قبل الطلبة</h2>
          <p className="small muted" style={{ marginBottom: 14 }}>
            افتح أي كويز منشور وحلّه زي الطالب. محاولتك بتتحفظ كتجربة: مش بتظهر في نتايج الطلبة، ولا في متوسطاتهم، ولا في تقرير ولي الأمر.
          </p>
          {!quizzes ? (
            <SkeletonForm />
          ) : quizzes.length === 0 ? (
            <div className="empty">
              <h2>لسه مفيش كويزات منشورة</h2>
              <p>أول ما تنشر كويز من اللوحة، هيتعرض هنا تجرّبه قبل الطلبة.</p>
              <Link className="btn btn-ghost" to="/admin/quizzes">كويزات اللوحة</Link>
            </div>
          ) : (
            <div className="grid grid-2">
              {quizzes.map((quiz) => (
                <div className="card" key={quiz._id} style={{ boxShadow: 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <Badge tone={quiz.kind === 'exam' ? 'rose' : quiz.kind === 'homework' ? 'amber' : 'blue'}>
                      {KIND_LABEL[quiz.kind] || 'كويز'}
                    </Badge>
                    <span className="small muted" style={{ marginInlineStart: 'auto' }}>
                      <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{quiz.questionCount || 0}</span> سؤال
                    </span>
                  </div>
                  <strong>{quiz.title}</strong>
                  <div className="small muted" style={{ marginTop: 4 }}>
                    {quiz.durationMinutes ? `${quiz.durationMinutes} دقيقة` : 'من غير مؤقت'}
                  </div>
                  <Link className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} to={`/quiz/${quiz._id}`}>
                    جرّب الكويز
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'security' ? (
        <div className="card" style={{ maxWidth: 520 }}>
          <h2>تغيير كلمة السر</h2>
          <p className="small muted">اختار كلمة سر جديدة ٨ حروف على الأقل، ومتشاركهاش مع حد.</p>
          <form onSubmit={changePassword} noValidate>
            <div className="field">
              <label htmlFor="currentPassword">كلمة السر الحالية</label>
              <PasswordField id="currentPassword" autoComplete="current-password" value={pw.currentPassword} onChange={(event) => setPw((current) => ({ ...current, currentPassword: event.target.value }))} />
              {pwErrors.currentPassword ? <span className="field-error">{pwErrors.currentPassword}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="newPassword">كلمة السر الجديدة</label>
              <PasswordField id="newPassword" autoComplete="new-password" value={pw.newPassword} onChange={(event) => setPw((current) => ({ ...current, newPassword: event.target.value }))} />
              {pwErrors.newPassword ? <span className="field-error">{pwErrors.newPassword}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="confirmPassword">تأكيد كلمة السر</label>
              <PasswordField id="confirmPassword" autoComplete="new-password" value={pw.confirm} onChange={(event) => setPw((current) => ({ ...current, confirm: event.target.value }))} />
              {pwErrors.confirm ? <span className="field-error">{pwErrors.confirm}</span> : null}
            </div>
            <button className="btn" type="submit" disabled={pwBusy}>{pwBusy ? 'بيتحفظ…' : 'غيّر كلمة السر'}</button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
