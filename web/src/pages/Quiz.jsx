import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api, apiKeepalive } from '../api/client';
import { Badge, KIND_LABELS, KIND_TONE } from '../components/bits';
import { useAuth } from '../context/AuthContext';
import { SkeletonQuiz } from '../components/Skeleton';
import QuestionImages from '../components/QuestionImages';
import { usePageMeta } from '../lib/meta';

const AUTOSAVE_EVERY_MS = 15000;

function clockOf(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export default function Quiz() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [needAccount, setNeedAccount] = useState(false);
  const [attempt, setAttempt] = useState(null);
  const [paper, setPaper] = useState([]);
  const [answers, setAnswers] = useState({});
  const { isAdmin } = useAuth();
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(null);
  const [autoNote, setAutoNote] = useState('');
  const [savedAt, setSavedAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const answersRef = useRef({});
  const savedJsonRef = useRef('{}');
  const savingRef = useRef(false);
  const attemptRef = useRef(null);
  const submitRef = useRef(null);
  usePageMeta(data && data.quiz ? data.quiz.title : 'كويز');

  const isExam = Boolean(data && data.quiz && data.quiz.kind === 'exam');

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  useEffect(() => {
    api(`/quizzes/${id}`)
      .then((payload) => {
        setData(payload);
        setPaper(payload.questions || []);

        // the deadline passed while the student was away: the server handed the
        // paper in with the answers it had saved, so the result is what to show
        if (payload.autoSubmitted) {
          toast('الوقت كان خلص — الامتحان اتسلّم لوحده بالإجابات المحفوظة');
          navigate(`/result/${payload.autoSubmitted.id}`, { replace: true });
          return;
        }

        // a refresh in the middle of a timed attempt picks the same attempt, the
        // same deadline, and the answers that were already saved
        if (payload.openAttempt) {
          setAttempt({
            _id: payload.openAttempt.id,
            startedAt: payload.openAttempt.startedAt,
            expiresAt: payload.openAttempt.expiresAt,
          });
          setRemaining(payload.openAttempt.remainingSeconds);
          const restored = {};
          (payload.openAttempt.answers || []).forEach((row) => {
            restored[row.questionId] = row.value;
          });
          setAnswers(restored);
          answersRef.current = restored;
          savedJsonRef.current = JSON.stringify(restored);
          if (payload.openAttempt.savedAt) setSavedAt(payload.openAttempt.savedAt);
        }
      })
      .catch((err) => {
        setNeedAccount(err.status === 401);
        setError(err.message);
      });
  }, [id, navigate]);

  const submit = useCallback(async (auto = false) => {
    if (!attempt || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError('');
    if (auto) setAutoNote('الوقت خلص — بنسلّم اللي جاوبته.');
    try {
      const payload = {
        answers: Object.entries(answersRef.current).map(([questionId, value]) => ({ questionId, value: String(value) })),
      };
      const res = await api(`/attempts/${attempt._id}/submit`, { method: 'POST', body: payload });
      // the server owns the verdict: it marks autoSubmitted only when the deadline
      // passed, so an early submit never reads "الوقت خلص"
      const late = Boolean(res.autoSubmitted);
      const percent = res.attempt.percent;
      const kind = (data && data.quiz && data.quiz.kind) || 'quiz';
      let message;
      if (late) message = `الوقت خلص — نتيجتك \u200e${percent}%\u200e`;
      else if (kind === 'homework') message = `خلصت الواجب — نتيجتك \u200e${percent}%\u200e`;
      else if (kind === 'exam') message = `سلّمت الامتحان — نتيجتك \u200e${percent}%\u200e`;
      else message = `خلصت الكويز — نتيجتك \u200e${percent}%\u200e`;
      toast.success(message);
      navigate(`/result/${res.attempt._id}`);
    } catch (err) {
      setError(err.message);
      submittingRef.current = false;
      setBusy(false);
    }
  }, [attempt, navigate, data]);

  submitRef.current = submit;

  // Autosave on every quiz kind: the answer sheet goes to the server while the paper is
  // open, so a closed tab or a dropped connection does not lose the work. Nothing
  // is graded and nothing is submitted here.
  const autosave = useCallback(async () => {
    const current = attemptRef.current;
    if (!current || savingRef.current) return;
    const json = JSON.stringify(answersRef.current || {});
    if (json === savedJsonRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const rows = Object.entries(answersRef.current || {}).map(([questionId, value]) => ({ questionId, value: String(value) }));
      const res = await api(`/attempts/${current._id}/answers`, { method: 'PATCH', body: { answers: rows } });
      savedJsonRef.current = json;
      setSavedAt(res.savedAt || new Date().toISOString());
    } catch (err) {
      // the deadline passed while the page was still open: hand the paper in
      if (err.status === 400) {
        setAutoNote('الوقت خلص — بنسلّم اللي اتحفظ.');
        submitRef.current(true);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, []);

  // the last save when the page is going away: keepalive lets the request finish
  const flush = useCallback(() => {
    const current = attemptRef.current;
    if (!current) return;
    const json = JSON.stringify(answersRef.current || {});
    if (json === savedJsonRef.current) return;
    savedJsonRef.current = json;
    const rows = Object.entries(answersRef.current || {}).map(([questionId, value]) => ({ questionId, value: String(value) }));
    apiKeepalive(`/attempts/${current._id}/answers`, { answers: rows });
  }, []);

  useEffect(() => {
    if (!attempt) return undefined;
    const timer = setInterval(autosave, AUTOSAVE_EVERY_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') autosave();
    };
    const onHide = () => flush();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
    };
  }, [attempt, autosave, flush]);

  // one tick a second; at zero the paper is handed in by itself
  useEffect(() => {
    if (remaining === null) return undefined;
    if (remaining <= 0) {
      submit(true);
      return undefined;
    }
    const timer = setTimeout(() => setRemaining((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [remaining, submit]);

  // Leaving on purpose: the half attempt is removed on the server, so the quiz
  // intro comes back and nothing is recorded. An exam never gets this button.
  async function cancel() {
    if (!attempt || busy || isExam) return;
    setBusy(true);
    try {
      await api(`/attempts/${attempt._id}`, { method: 'DELETE' });
      setAttempt(null);
      setAnswers({});
      answersRef.current = {};
      savedJsonRef.current = '{}';
      setRemaining(null);
      setAutoNote('');
      const payload = await api(`/quizzes/${id}`);
      setData(payload);
      setPaper(payload.questions || []);
      toast('اتلغى، ومفيش محاولة اتسجّلت');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    setBusy(true);
    setError('');
    try {
      const res = await api(`/quizzes/${id}/start`, { method: 'POST' });
      setAttempt(res.attempt);
      if (Array.isArray(res.questions) && res.questions.length) setPaper(res.questions);
      setAnswers({});
      answersRef.current = {};
      savedJsonRef.current = '{}';
      setSavedAt(null);
      const expiresAt = res.attempt && res.attempt.expiresAt;
      if (expiresAt) setRemaining(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)));
      else setRemaining(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) {
    // a guest opening a paper that is not the free trial exam is asked to register
    if (needAccount) {
      return (
        <div className="container page">
          <div className="card gate-card">
            <h1>سجّل حسابك تكمل</h1>
            <p className="muted">
              الكويزات والواجبات والامتحانات للطلبة المسجلين. الحساب مجاني، وبيفتح لك مواد صفك كلها.
            </p>
            <div className="gate-actions">
              <Link className="btn" to="/register">اعمل حساب مجانًا</Link>
              <Link className="btn btn-ghost" to="/login">عندك حساب؟ سجّل دخول</Link>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="container page">
        <div className="form-error">{error}</div>
        <Link className="btn btn-ghost" to="/">رجوع</Link>
      </div>
    );
  }
  if (!data) return <SkeletonQuiz />;

  const { quiz, myAttempts, bestScore, averageScore } = data;
  const questionCount = data.questionCount || paper.length;
  const answered = Object.keys(answers).length;

  if (!attempt) {
    return (
      <div className="container page">
        <div className="quiz-shell">
          {isAdmin ? (
            <div className="form-ok" style={{ marginBottom: 12 }}>
              وضع التجربة — انت بتجرّب الكويز زي الطالب. المحاولة دي مش هتظهر في نتايج الطلبة ولا في متوسطاتهم.
            </div>
          ) : null}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Badge tone={KIND_TONE[quiz.kind]}>{KIND_LABELS[quiz.kind]}</Badge>
              {quiz.lesson ? <span className="small muted">على درس: {quiz.lesson.title}</span> : null}
            </div>
            <h1 style={{ marginBottom: 8 }}>{quiz.title}</h1>
            <p className="muted">{quiz.description}</p>

            <div className="grid grid-3" style={{ marginBlock: 18 }}>
              <div className="card" style={{ boxShadow: 'none', padding: 14 }}>
                <div className="small muted">عدد الأسئلة</div>
                <strong style={{ fontSize: 20 }}>{questionCount}</strong>
              </div>
              <div className="card" style={{ boxShadow: 'none', padding: 14 }}>
                <div className="small muted">المدة</div>
                <strong style={{ fontSize: 20 }}>{quiz.durationMinutes ? `${quiz.durationMinutes} دقيقة` : 'مفتوح'}</strong>
              </div>
              <div className="card" style={{ boxShadow: 'none', padding: 14 }}>
                <div className="small muted">
                  {quiz.attemptsAllowed ? 'محاولاتك من المسموح' : 'محاولاتك'}
                </div>
                <strong style={{ fontSize: 20 }} dir="ltr">{myAttempts}{quiz.attemptsAllowed ? ` / ${quiz.attemptsAllowed}` : ''}</strong>
                {!quiz.attemptsAllowed ? <div className="small muted">من غير حد</div> : null}
              </div>
            </div>

            {isExam ? (
              <div className="form-note">
                الامتحان بوقت: أول ما تضغط «ابدأ الامتحان» العدّاد بيمشي، ولو خرجت من الصفحة أو قفلت المتصفح الوقت
                بيكمل والمحاولة مش بتتلغي. إجاباتك بتتحفظ تلقائيًا كل شوية، ولما ترجع بتكمل من نفس المكان بالوقت الباقي.
                الأسئلة بتظهر بعد ما تبدأ بس.
              </div>
            ) : null}

            {bestScore !== null ? (
              <div className="form-ok">
                أفضل درجة لك {bestScore}% · متوسط درجاتك {averageScore}%
              </div>
            ) : null}

            {error ? <div className="form-error">{error}</div> : null}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="button" onClick={start} disabled={busy}>
                {busy ? 'لحظة…' : isExam ? 'ابدأ الامتحان' : myAttempts ? 'ابدأ محاولة جديدة' : 'ابدأ'}
              </button>
              {quiz.hasSolution && quiz.solutionVideoId ? (
                <a
                  className="btn btn-ghost"
                  href={`https://www.youtube.com/watch?v=${quiz.solutionVideoId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  شوف الحل
                </a>
              ) : null}
            </div>
            {quiz.solutionNote ? <p className="small muted" style={{ marginTop: 12 }}>{quiz.solutionNote}</p> : null}
            {!myAttempts ? (
              <p className="small muted" style={{ marginTop: 12 }}>فيديو الحل وملاحظات المستر بيظهروا بعد ما تسلّم أول محاولة.</p>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="quiz-shell">
        <div className="page-head">
          <div>
            <h1>{quiz.title}</h1>
            <p className="small muted">
              <span dir="rtl">جاوبت {answered} من {questionCount}</span>
              {' · '}
              {quiz.durationMinutes ? <span dir="rtl">المدة {quiz.durationMinutes} دقيقة</span> : 'من غير وقت محدد'}
            </p>
          </div>
          <div className="quiz-actions">
            {remaining !== null ? (
              <div className={`quiz-timer ${remaining <= 60 ? 'is-low' : ''}`} role="timer" aria-live="off">
                <span className="quiz-timer-label">الوقت الباقي</span>
                <span className="quiz-timer-value" dir="ltr">
                  {String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}
                </span>
              </div>
            ) : null}
            {attempt ? (
              <span className={`quiz-saved ${saving ? 'is-saving' : ''}`}>
                <span className="dot" />
                {saving
                  ? 'بيتحفظ…'
                  : savedAt
                    ? <span dir="rtl">إجاباتك محفوظة · {clockOf(savedAt)}</span>
                    : 'الحفظ التلقائي شغال'}
              </span>
            ) : null}
            <button className="btn" type="button" onClick={() => submit(false)} disabled={busy || answered === 0}>
              {busy ? 'بنصحّح…' : 'سلّم الإجابات'}
            </button>
          </div>
        </div>

        {isExam ? (
          <div className="form-note">
            الوقت بيمشي والمحاولة مش بتتلغي — لو قفلت الصفحة ارجع تاني وهتكمل من نفس المكان بالوقت الباقي.
          </div>
        ) : null}

        {error ? <div className="form-error">{error}</div> : null}
        {autoNote ? <div className="form-ok">{autoNote}</div> : null}

        {paper.map((question, index) => (
          <div className="question" key={question.id}>
            <div className="question-head">
              <span className="q-index">{index + 1}</span>
              <span>
                {question.type === 'mcq' ? 'اختر من متعدد' : question.type === 'truefalse' ? 'صح أو غلط' : 'أكمل'}
              </span>
              <span style={{ marginInlineStart: 'auto' }}>{question.points} درجة</span>
            </div>
            <h3>{question.text}</h3>
            <QuestionImages images={question.images} />

            {question.type === 'mcq' ? (
              <div className="options">
                {question.options.map((option, optionIndex) => (
                  <label
                    key={optionIndex}
                    className={`option ${String(answers[question.id]) === String(optionIndex) ? 'selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name={question.id}
                      checked={String(answers[question.id]) === String(optionIndex)}
                      onChange={() => setAnswers((current) => ({ ...current, [question.id]: String(optionIndex) }))}
                    />
                    {option}
                  </label>
                ))}
              </div>
            ) : null}

            {question.type === 'truefalse' ? (
              <div className="options">
                {[
                  { value: 'true', label: 'صح' },
                  { value: 'false', label: 'غلط' },
                ].map((option) => (
                  <label
                    key={option.value}
                    className={`option ${answers[question.id] === option.value ? 'selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name={question.id}
                      checked={answers[question.id] === option.value}
                      onChange={() => setAnswers((current) => ({ ...current, [question.id]: option.value }))}
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            ) : null}

            {question.type === 'fill' ? (
              <input
                className="answer-input"
                value={answers[question.id] || ''}
                onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
                placeholder="اكتب إجابتك"
              />
            ) : null}
          </div>
        ))}

        <div style={{ display: 'flex', justifyContent: isExam ? 'flex-end' : 'space-between', marginTop: 8 }}>
          {isExam ? null : (
            <button className="btn btn-ghost" type="button" onClick={cancel} disabled={busy}>
              إلغاء
            </button>
          )}
          <button className="btn" type="button" onClick={() => submit(false)} disabled={busy || answered === 0}>
            {busy ? 'بنصحّح…' : 'سلّم الإجابات'}
          </button>
        </div>
      </div>
    </div>
  );
}
