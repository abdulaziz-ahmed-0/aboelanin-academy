import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/meta';
import AuthPanel from '../components/AuthPanel';
import PasswordField from '../components/PasswordField';

export default function Register() {
  usePageMeta('إنشاء حساب');
  const { register } = useAuth();
  const navigate = useNavigate();
  const [grades, setGrades] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', gradeSlug: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/catalog').then((data) => setGrades(data.grades)).catch(() => {});
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      await register({ ...form, email: form.email.trim() });
      navigate('/account', { replace: true });
    } catch (err) {
      if (err.details && err.details.length) {
        setFieldErrors(Object.fromEntries(err.details.map((detail) => [detail.field, detail.message])));
        setError('راجع الحقول اللي تحت');
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-split">
      <AuthPanel
        title="حسابك بيبدأ من هنا"
        body="سجّل مرة واحدة، وهتلاقي كل دروس صفك ودرجاتك في مكان واحد."
        points={['مجاني بالكامل دلوقتي', 'درس فيه فيديو ومذكرة وكويز', 'تقرير لولي أمرك بلينك واحد']}
      />

      <div className="auth-side">
        <div className="auth-card">
          <h1>إنشاء حساب</h1>
          <p className="small muted">الحساب مجاني، وبيحفظ تقدمك ودرجاتك.</p>
          {error ? <div className="form-error">{error}</div> : null}
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="name">الاسم بالكامل</label>
              <input id="name" value={form.name} onChange={(event) => setForm((f) => ({ ...f, name: event.target.value }))} required minLength={3} autoComplete="name" />
              {fieldErrors.name ? <span className="field-error">{fieldErrors.name}</span> : null}
            </div>
            <div className="auth-row">
              <div className="field">
                <label htmlFor="email">البريد الإلكتروني</label>
                <input id="email" type="email" dir="ltr" autoComplete="email" value={form.email} onChange={(event) => setForm((f) => ({ ...f, email: event.target.value }))} required />
                {fieldErrors.email ? <span className="field-error">{fieldErrors.email}</span> : null}
              </div>
              <div className="field">
                <label htmlFor="phone">رقم الموبايل</label>
                <input
                  id="phone"
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="01012345678"
                  value={form.phone}
                  aria-invalid={fieldErrors.phone ? 'true' : undefined}
                  onChange={(event) => setForm((f) => ({ ...f, phone: event.target.value }))}
                  required
                />
                {fieldErrors.phone ? <span className="field-error">{fieldErrors.phone}</span> : null}
              </div>
            </div>
            <div className="field">
              <label htmlFor="grade">الصف الدراسي</label>
              <select id="grade" value={form.gradeSlug} onChange={(event) => setForm((f) => ({ ...f, gradeSlug: event.target.value }))} required>
                <option value="">اختار صفك</option>
                {grades.map((grade) => (
                  <option key={grade.slug} value={grade.slug}>{grade.title}</option>
                ))}
              </select>
              {fieldErrors.gradeSlug ? <span className="field-error">{fieldErrors.gradeSlug}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="password">كلمة السر</label>
              <PasswordField id="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm((f) => ({ ...f, password: event.target.value }))} required minLength={8} />
              <span className="tiny muted">٨ حروف على الأقل.</span>
              {fieldErrors.password ? <span className="field-error">{fieldErrors.password}</span> : null}
            </div>
            <button className="btn btn-block" type="submit" disabled={busy}>
              {busy ? 'بنعمل الحساب…' : 'اعمل الحساب'}
            </button>
          </form>
          <p className="auth-alt">
            عندك حساب؟ <Link to="/login" style={{ color: 'var(--primary)' }}>سجّل دخول</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
