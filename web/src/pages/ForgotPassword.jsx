import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { usePageMeta } from '../lib/meta';
import AuthPanel from '../components/AuthPanel';

export default function ForgotPassword() {
  usePageMeta('نسيت كلمة السر');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState('');

  async function submit(event) {
    event.preventDefault();
    const clean = email.trim();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setFieldError('اكتب بريد صحيح');
      return;
    }
    setBusy(true);
    setError('');
    setFieldError('');
    try {
      const data = await api('/auth/forgot-password', { method: 'POST', body: { email: clean } });
      setSent(data.message);
    } catch (err) {
      if (err.details && err.details.length) setFieldError(err.details[0].message);
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-split">
      <AuthPanel
        title="كلمة السر بتتنسى"
        body="اكتب بريدك اللي عملت بيه الحساب، وهنبعتلك لينك تغيّر بيه كلمة السر."
        points={['اللينك شغال ساعة واحدة', 'بيشتغل مرة واحدة بس', 'بريدك محفوظ ومش بيتشارك']}
      />

      <div className="auth-side">
        <div className="auth-card">
          {sent ? (
            <>
              <h1>شوف بريدك</h1>
              <p className="small muted">{sent}</p>
              <div className="reset-hint">
                <strong>مش لاقي الرسالة؟</strong>
                <span className="small muted">
                  بص في مجلد «الرسائل غير المرغوب فيها» (Spam) الأول، وبعد كده جرّب تطلب لينك تاني.
                </span>
              </div>
              <button className="btn btn-block" type="button" onClick={() => { setSent(''); setEmail(''); }}>
                اطلب لينك تاني
              </button>
              <p className="auth-alt">
                <Link to="/login" style={{ color: 'var(--primary)' }}>رجوع لتسجيل الدخول</Link>
              </p>
            </>
          ) : (
            <>
              <h1>نسيت كلمة السر</h1>
              <p className="small muted">اكتب بريدك وهنبعتلك لينك لإعادة تعيين كلمة السر.</p>
              {error ? <div className="form-error">{error}</div> : null}
              <form onSubmit={submit} noValidate>
                <div className="field">
                  <label htmlFor="email">البريد الإلكتروني</label>
                  <input
                    id="email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    value={email}
                    aria-invalid={fieldError ? 'true' : undefined}
                    onChange={(event) => { setEmail(event.target.value); setFieldError(''); }}
                    required
                  />
                  {fieldError ? <span className="field-error">{fieldError}</span> : null}
                </div>
                <button className="btn btn-block" type="submit" disabled={busy}>
                  {busy ? 'بنبعت…' : 'ابعتلي لينك'}
                </button>
              </form>
              <p className="auth-alt">
                فاكرها؟ <Link to="/login" style={{ color: 'var(--primary)' }}>سجّل دخول</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
