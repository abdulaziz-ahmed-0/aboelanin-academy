import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/meta';
import AuthPanel from '../components/AuthPanel';
import PasswordField from '../components/PasswordField';

export default function Login() {
  usePageMeta('تسجيل الدخول');
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const target = (location.state && location.state.from) || '/account';

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      const user = await login(form.email.trim(), form.password);
      if (user.mustChangePassword) navigate('/change-password', { replace: true });
      else navigate(user.role === 'admin' ? '/admin' : target, { replace: true });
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
        title="كمّل من حيث وقفت"
        body="تقدمك، درجاتك، ومذكراتك محفوظة. سجّل دخولك وافتح الدرس اللي وقفت عنده."
        points={['كل درس فيه الفيديو والمذكرة والكويز', 'درجاتك ومحاولاتك محفوظة', 'تقرير لولي أمرك بلينك واحد']}
      />

      <div className="auth-side">
        <div className="auth-card">
          <h1>تسجيل الدخول</h1>
          <p className="small muted">ادخل بإيميلك وكلمة السر اللي عملت بيهم الحساب.</p>
          {error ? <div className="form-error">{error}</div> : null}
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="email">البريد الإلكتروني</label>
              <input
                id="email"
                type="email"
                dir="ltr"
                autoComplete="email"
                value={form.email}
                onChange={(event) => setForm((f) => ({ ...f, email: event.target.value }))}
                required
              />
              {fieldErrors.email ? <span className="field-error">{fieldErrors.email}</span> : null}
            </div>
            <div className="field">
              <div className="field-head">
                <label htmlFor="password">كلمة السر</label>
                <Link to="/forgot-password" className="field-link">نسيت كلمة السر؟</Link>
              </div>
              <PasswordField
                id="password"
                autoComplete="current-password"
                value={form.password}
                onChange={(event) => setForm((f) => ({ ...f, password: event.target.value }))}
                required
              />
              {fieldErrors.password ? <span className="field-error">{fieldErrors.password}</span> : null}
            </div>
            <button className="btn btn-block" type="submit" disabled={busy}>
              {busy ? 'بندخل…' : 'دخول'}
            </button>
          </form>
          <p className="auth-alt">
            معندكش حساب؟ <Link to="/register" style={{ color: 'var(--primary)' }}>اعمل حساب مجانًا</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
