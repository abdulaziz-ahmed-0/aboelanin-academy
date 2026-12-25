import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Badge, Empty, KIND_LABELS, KIND_TONE, formatDateTime } from '../../components/bits';
import { Skeleton } from '../../components/Skeleton';

function duration(seconds) {
  if (!seconds && seconds !== 0) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export default function AdminQuizResults() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/admin/quizzes/${id}/results`)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div>
        <Skeleton width="40%" height={22} />
        <div style={{ height: 14 }} />
        <Skeleton height={120} radius={14} />
      </div>
    );
  }

  if (error) return <div className="form-error">{error}</div>;
  if (!data) return null;

  const top = data.items.length ? data.items[0].percent : null;

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <div className="crumb">
            <Link to="/admin/quizzes">الكويزات والامتحانات</Link>
            <i>/</i>
            <span>النتايج</span>
          </div>
          <h2>نتايج: {data.quiz.title}</h2>
          <p className="small muted">
            <Badge tone={KIND_TONE[data.quiz.kind]}>{KIND_LABELS[data.quiz.kind]}</Badge>
            {' '}
            {data.quiz.questionCount} سؤال · {data.items.length} محاولة مسلّمة
            {data.average !== null ? ` · المتوسط ${data.average}%` : ''}
            {top !== null ? ` · أعلى درجة ${top}%` : ''}
          </p>
        </div>
        <Link className="btn btn-ghost" to={`/admin/quizzes/${id}`}>تعديل الكويز</Link>
      </div>

      <div className="card table-card">
        {data.items.length === 0 ? (
          <Empty title="لسه محدش سلّم" body="أول ما طالب يسلّم، درجته هتظهر هنا مرتبة من الأعلى للأقل." />
        ) : (
          <table className="lesson-table">
            <thead>
              <tr><th>#</th><th>الطالب</th><th>الدرجة</th><th>النسبة</th><th>الوقت</th><th>سلّم امتى</th></tr>
            </thead>
            <tbody>
              {data.items.map((row, index) => (
                <tr key={row.id}>
                  <td className="cell-index small muted">{index + 1}</td>
                  <td className="cell-main">
                    {row.student}
                    <div className="tiny muted">{row.email}</div>
                  </td>
                  <td className="small" data-label="الدرجة"><span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{row.score} / {row.totalPoints}</span></td>
                  <td data-label="النسبة"><Badge tone={row.percent >= 50 ? 'green' : 'rose'}>{row.percent}%</Badge></td>
                  <td className="small muted" data-label="الوقت">
                    {duration(row.secondsSpent)}
                    {row.autoSubmitted ? <span className="badge badge-amber" style={{ marginInlineStart: 6 }}>تلقائي</span> : null}
                  </td>
                  <td className="tiny muted" data-label="سلّم امتى"><span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatDateTime(row.submittedAt)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
