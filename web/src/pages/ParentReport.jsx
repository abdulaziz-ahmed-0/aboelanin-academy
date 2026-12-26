import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { Badge, Empty, Progress, formatDate } from '../components/bits';
import { SkeletonResult } from '../components/Skeleton';
import { usePageMeta } from '../lib/meta';

export default function ParentReport() {
  usePageMeta('تقرير ولي الأمر');
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    api(`/parent/${token}`)
      .then(setData)
      .catch((err) => {
        setExpired(Boolean(err.details && err.details.code === 'link-expired') || err.status === 410);
        setError(err.message);
      });
  }, [token]);

  if (error) {
    return (
      <div className="container page">
        <Empty
          title={expired ? 'اللينك ده انتهى' : 'اللينك ده مش شغال'}
          body={expired
            ? 'اللينك ده انتهى — اطلب من ابنك يعمل لينك جديد من صفحة «حسابي» ويبعتهولك.'
            : 'ممكن يكون اتلغى أو اتغيّر. اطلب من ابنك يبعتلك لينك جديد.'}
          action={<Link className="btn" to="/">الرئيسية</Link>}
        />
      </div>
    );
  }
  if (!data) return <SkeletonResult />;

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <span className="eyebrow">تقرير ولي الأمر</span>
          <h1>{data.student.name}</h1>
          <p>{data.student.grade}</p>
        </div>
        <div className="card" style={{ minWidth: 190 }}>
          <div className="small muted">متوسط الدرجات</div>
          <div className="score-value" style={{ fontSize: 30 }}>
            {data.summary.averageScore !== null ? `${data.summary.averageScore}%` : '—'}
          </div>
          {data.summary.averageScore === null ? <div className="small muted">لسه مفيش درجات</div> : null}
        </div>
      </div>

      {data.summary.lastLesson ? (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="small muted">آخر درس فتحه</div>
          <strong>{data.summary.lastLesson.title}</strong>
          <div style={{ marginTop: 8, maxWidth: 320 }}>
            <Progress value={data.summary.lastLesson.watchedPercent} />
          </div>
        </div>
      ) : null}

      <h2 style={{ marginBottom: 10 }}>التقدم في المواد</h2>
      <div className="grid grid-3" style={{ marginBottom: 20 }}>
        {data.summary.subjects.map((subject) => (
          <div className="card" key={subject.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className="subject-dot" style={{ background: subject.color }} />
              <strong>{subject.title}</strong>
              <span className="small muted" style={{ marginInlineStart: 'auto' }}>{subject.percent}%</span>
            </div>
            <Progress value={subject.percent} color={subject.color} />
            <div className="small muted" style={{ marginTop: 8 }}>
              <span dir="rtl">
                {subject.lessonCount === 0
                  ? 'الدروس لسه بتتنزل'
                  : `${subject.completedCount} من ${subject.lessonCount} درس`}
              </span>
              {subject.averageQuizScore !== null ? ` · متوسط ${subject.averageQuizScore}%` : ''}
            </div>
          </div>
        ))}
      </div>

      <h2 style={{ marginBottom: 10 }}>آخر النتايج</h2>
      <div className="card">
        {data.attempts.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>مفيش كويزات متسلّمة لسه.</p>
        ) : (
          <table className="data">
            <thead>
              <tr>
                <th>الكويز</th>
                <th>النوع</th>
                <th>الدرجة</th>
                <th>التاريخ</th>
              </tr>
            </thead>
            <tbody>
              {data.attempts.map((attempt) => (
                <tr key={attempt.id}>
                  <td>{attempt.quiz}</td>
                  <td>{attempt.kind === 'exam' ? 'امتحان' : attempt.kind === 'homework' ? 'واجب' : 'كويز'}</td>
                  <td>
                    <Badge tone={attempt.percent >= 50 ? 'green' : 'rose'}>{attempt.percent}%</Badge>
                  </td>
                  <td className="small muted"><span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatDate(attempt.submittedAt)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="tiny muted" style={{ marginTop: 14 }}>
        التقرير ده للعرض بس، ومفيهوش أي بيانات خاصة بالطالب.
      </p>
    </div>
  );
}
