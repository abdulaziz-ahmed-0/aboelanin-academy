import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { Badge } from '../components/bits';
import { SkeletonResult } from '../components/Skeleton';
import QuestionImages from '../components/QuestionImages';
import Confetti from '../components/Confetti';
import { usePageMeta } from '../lib/meta';

export default function Result() {
  const { attemptId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  usePageMeta('النتيجة');

  useEffect(() => {
    api(`/attempts/${attemptId}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [attemptId]);

  if (error) {
    return (
      <div className="container page">
        <div className="form-error">{error}</div>
        <Link className="btn btn-ghost" to="/account">حسابي</Link>
      </div>
    );
  }
  if (!data) return <SkeletonResult />;

  const { attempt, review } = data;
  const quiz = attempt.quiz || {};
  const correct = attempt.answers.filter((answer) => answer.isCorrect).length;

  return (
    <div className="container page">
      {Number(attempt.percent) === 100 ? <Confetti /> : null}
      <div className="quiz-shell">
        {attempt.trial ? (
          <div className="form-ok" style={{ marginBottom: 12 }}>
            محاولة تجربة (حساب المستر) — مش محسوبة في نتايج الطلبة ولا في أي متوسط.
          </div>
        ) : null}
        {attempt.needsReview ? (
          <div className="form-ok" style={{ marginBottom: 12 }}>
            تم التسليم — في انتظار تصحيح المستر. فيه <b dir="ltr">{attempt.pendingCount}</b> إجابة «أكمل» بتتراجع، والدرجة دي مبدئية.
          </div>
        ) : null}
        <div className="score-hero">
          <div className="small muted">{quiz.title}{attempt.needsReview ? ' · درجة مبدئية' : ''}</div>
          <div className="score-value">{attempt.percent}%</div>
          {Number(attempt.percent) === 100 ? <div className="perfect-line">١٠٠٪ — كامل!</div> : null}
          <p className="muted">
            <span dir="rtl">{attempt.score} من {attempt.totalPoints} درجة</span>
            {' · '}
            <span dir="rtl">{correct} إجابة صح من {attempt.answers.length}</span>
          </p>
          <div className="result-meta">
            {attempt.secondsSpent ? (
              <span className="chip">
                الوقت المستغرق <b dir="ltr">{Math.floor(attempt.secondsSpent / 60)}:{String(attempt.secondsSpent % 60).padStart(2, '0')}</b>
              </span>
            ) : null}
            {attempt.autoSubmitted ? <span className="chip is-bad">اتسلّم تلقائيًا بعد انتهاء الوقت</span> : null}
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 12 }}>
            <Link className="btn btn-ghost btn-sm" to={`/quiz/${quiz._id}`}>حاول تاني</Link>
            {quiz.solutionVideoId ? (
              <a className="btn btn-sm" href={`https://www.youtube.com/watch?v=${quiz.solutionVideoId}`} target="_blank" rel="noreferrer">
                شوف فيديو الحل
              </a>
            ) : null}
            <Link className="btn btn-ghost btn-sm" to="/account">كل درجاتي</Link>
          </div>
        </div>

        {review.map((row, index) => (
          <div className="question" key={`${row.questionId}-${index}`}>
            <div className="question-head">
              <span className="q-index">{index + 1}</span>
              {row.pending ? (
                <Badge tone="amber">في انتظار التصحيح</Badge>
              ) : (
                <Badge tone={row.isCorrect ? 'green' : 'rose'}>{row.isCorrect ? 'صح' : 'غلط'}</Badge>
              )}
              <span style={{ marginInlineStart: 'auto' }}>
                <span dir="rtl">{row.points} من {row.maxPoints} درجة</span>
              </span>
            </div>

            {row.text ? <h3>{row.text}</h3> : null}
            <QuestionImages images={row.images} />

            {row.type === 'mcq' && row.options.length ? (
              <div className="options">
                {row.options.map((option, optionIndex) => {
                  const chosen = String(row.given) === String(optionIndex);
                  const isRight = row.correctIndex === optionIndex;
                  const cls = row.correctIndex === null ? '' : isRight ? 'correct' : chosen ? 'wrong' : '';
                  return (
                    <div className={`option ${cls}`} key={optionIndex}>
                      {option}
                      {isRight ? <span className="tiny" style={{ marginInlineStart: 'auto' }}>الإجابة الصح</span> : null}
                      {chosen && !isRight ? <span className="tiny" style={{ marginInlineStart: 'auto' }}>إجابتك</span> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="small muted">
                إجابتك:{' '}
                <strong style={{ color: row.pending ? 'var(--muted)' : row.isCorrect ? 'var(--green)' : 'var(--rose)' }}>
                  {row.type === 'truefalse'
                    ? String(row.given) === 'true' ? 'صح' : String(row.given) === 'false' ? 'غلط' : '—'
                    : row.given || '—'}
                </strong>
                {!row.pending && row.correctIndex === null && row.acceptedAnswers && row.acceptedAnswers.length && !row.isCorrect ? (
                  <span> · الصح: {row.acceptedAnswers[0]}</span>
                ) : null}
              </div>
            )}

            {row.explanation ? <div className="explain">{row.explanation}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
