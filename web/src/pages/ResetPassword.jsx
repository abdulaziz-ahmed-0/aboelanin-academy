import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { usePageMeta } from '../lib/meta';
import AuthPanel from '../components/AuthPanel';

const REASON_TITLE = {
  expired: 'اللينك انتهت مدته',
  used: 'اللينك اتستخدم قبل كده',
  unknown: 'اللينك مش صحيح',
  missing: 'اللينك ناقص',
};

export default function ResetPassword() {
  usePageMeta('كلمة سر جديدة');
  const [params] = useSearchParams();
  const token = params.get('token') || '';

  const [checking, setChecking] = useState(true);
  const [problem, setProblem] = useState(null);
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!token) {
        if (!cancelled) {
          setProblem({ reason: 'missing', message: 'اللينك اللي فتحته ناقص. اطلب لينك جديد من صفحة «نسيت كلمة السر».' });
          setChecking(false);
        }
        return;
      }
      try {
        const data = await api(`/auth/reset-password/check?token=${encodeURIComponent(token)}`);
        if (cancelled) return;
        if (!data.valid) setProblem({ reason: data.reason, message: data.message });
      } catch (err) {
        if (!cancelled) setProblem({ reason: 'unknown', message: err.message });
      } finally {
        if (!cancelled) setChecking(false);
      }
    }
    check();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submit(event) {
    event.preventDefault();
    const errors = {};
    if (!form.password) errors.password = 'اكتب كلمة السر الجديدة';
    else if (form.password.length < 8) errors.password = 'كلمة السر الجديدة ٨ حروف على الأقل';
    if (form.confirm !== form.password) errors.confirm = 'التأكيد مش مطابق لكلمة السر الجديدة';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    setError('');
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password: form.password } });
      setDone(true);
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
        title="كلمة سر جديدة"
        body="اختار كلمة سر قوية ومتشاركهاش مع حد. بعد ما تحفظها، كل الأجهزة التانية هتحتاج تسجّل دخول تاني."
        points={['٨ حروف على الأقل', 'الأجهزة القديمة بتخرج لوحدها', 'اللينك بيتحرق بعد الاستخدام']}
      />

      <div className="auth-side">
        <div className="auth-card">
          {checking ? (
            <>
              <h1>بنتأكد من اللينك…</h1>
              <p className="small muted">لحظة واحدة.</p>
            </>
          ) : done ? (
            <>
              <h1>تم بنجاح</h1>
              <p className="small muted">كلمة السر اتغيرت. سجّل دخول بكلمة السر الجديدة.</p>
              <Link className="btn btn-block" to="/login">سجّل دخول</Link>
            </>
          ) : problem ? (
            <>
              <h1>{REASON_TITLE[problem.reason] || 'اللينك مش صحيح'}</h1>
              <div className="form-error">{problem.message}</div>
              <Link className="btn btn-block" to="/forgot-password">اطلب لينك جديد</Link>
              <p className="auth-alt">
                <Link to="/login" style={{ color: 'var(--primary)' }}>رجوع لتسجيل الدخول</Link>
              </p>
            </>
          ) : (
            <>
              <h1>كلمة سر جديدة</h1>
              <p className="small muted">اكتب كلمة السر الجديدة مرتين.</p>
              {error ? <div className="form-error">{error}</div> : null}
              <form onSubmit={submit} noValidate>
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
                  {busy ? 'بنحفظ…' : 'احفظ كلمة السر'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
