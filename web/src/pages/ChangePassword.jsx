import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/meta';
import AuthPanel from '../components/AuthPanel';

/** Where a student lands after signing in with a temporary password. */
export default function ChangePassword() {
  usePageMeta('كلمة سر جديدة');
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: '', password: '', confirm: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const errors = {};
    if (!form.currentPassword) errors.currentPassword = 'اكتب كلمة السر المؤقتة اللي جاتلك';
    if (!form.password) errors.password = 'اكتب كلمة السر الجديدة';
    else if (form.password.length < 8) errors.password = 'كلمة السر الجديدة ٨ حروف على الأقل';
    if (form.confirm !== form.password) errors.confirm = 'التأكيد مش مطابق لكلمة السر الجديدة';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/password', {
        method: 'PATCH',
        body: { currentPassword: form.currentPassword, newPassword: form.password },
      });
      if (data.token) setToken(data.token);
      await refresh();
      navigate('/', { replace: true });
    } catch (err) {
      if (err.details && err.details.length) {
        setFieldErrors(Object.fromEntries(err.details.map((detail) => [detail.field, detail.message])));
      }
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-split">
      <AuthPanel
        title="خطوة واحدة كمان"
        body="دخلت بكلمة سر مؤقتة من المستر. اختار كلمة سر خاصة بيك، وبعد كده هتقدر تستخدم المنصة عادي."
        points={['٨ حروف على الأقل', 'متشاركهاش مع حد', 'بعد الحفظ بتدخل على حسابك']}
      />

      <div className="auth-side">
        <div className="auth-card">
          <h1>غيّر كلمة السر</h1>
          <p className="small muted">
            {user && user.name ? `أهلاً ${user.name}. ` : ''}لازم تغيّر الكلمة المؤقتة قبل ما تبدأ.
          </p>
          {error ? <div className="form-error">{error}</div> : null}
          <form onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="currentPassword">كلمة السر المؤقتة</label>
              <input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                value={form.currentPassword}
                aria-invalid={fieldErrors.currentPassword ? 'true' : undefined}
                onChange={(event) => {
                  setForm((f) => ({ ...f, currentPassword: event.target.value }));
                  setFieldErrors((e) => ({ ...e, currentPassword: '' }));
                }}
                required
              />
              {fieldErrors.currentPassword ? <span className="field-error">{fieldErrors.currentPassword}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="password">كلمة السر الجديدة</label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                aria-invalid={fieldErrors.password ? 'true' : undefined}
                onChange={(event) => {
                  setForm((f) => ({ ...f, password: event.target.value }));
                  setFieldErrors((e) => ({ ...e, password: '' }));
                }}
                required
              />
              {fieldErrors.password ? <span className="field-error">{fieldErrors.password}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="confirm">تأكيد كلمة السر</label>
              <input
                id="confirm"
                type="password"
                autoComplete="new-password"
                value={form.confirm}
                aria-invalid={fieldErrors.confirm ? 'true' : undefined}
                onChange={(event) => {
                  setForm((f) => ({ ...f, confirm: event.target.value }));
                  setFieldErrors((e) => ({ ...e, confirm: '' }));
                }}
                required
              />
              {fieldErrors.confirm ? <span className="field-error">{fieldErrors.confirm}</span> : null}
            </div>
            <button className="btn btn-block" type="submit" disabled={busy}>
              {busy ? 'بنحفظ…' : 'احفظ وابدأ'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
