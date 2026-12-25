import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { SkeletonCards } from '../../components/Skeleton';
import { formatDate } from '../../components/bits';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/admin/stats').then(setStats).catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="form-error">{error}</div>;
  if (!stats) return <SkeletonCards count={4} />;

  return (
    <div>
      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        {[
          { label: 'الطلبة', value: stats.students },
          { label: 'الدروس المنشورة', value: stats.lessons },
          { label: 'الأسئلة في البنك', value: stats.questions },
          { label: 'متوسط درجات الكويزات', value: stats.averageScore !== null ? `${stats.averageScore}%` : '—' },
        ].map((card) => (
          <div className="card" key={card.label}>
            <div className="small muted">{card.label}</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{card.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>أصعب الأسئلة</h3>
          {stats.hardestQuestions.length === 0 ? (
            <p className="small muted" style={{ margin: 0 }}>لسه مفيش بيانات كفاية من إجابات الطلبة.</p>
          ) : (
            <table className="data">
              <thead>
                <tr><th>السؤال</th><th>نسبة الصح</th></tr>
              </thead>
              <tbody>
                {stats.hardestQuestions.map((question) => (
                  <tr key={question.id}>
                    <td>{question.text}</td>
                    <td><span className="badge badge-rose">{question.percentCorrect}%</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 10 }}>آخر الطلبة</h3>
          <table className="data">
            <thead>
              <tr><th>الاسم</th><th>التسجيل</th></tr>
            </thead>
            <tbody>
              {stats.recentStudents.map((student) => (
                <tr key={student._id}>
                  <td>{student.name}<div className="tiny muted">{student.email}</div></td>
                  <td className="tiny muted"><span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatDate(student.createdAt)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Link className="btn btn-ghost btn-sm" to="/admin/lessons" style={{ marginTop: 12 }}>إدارة الدروس</Link>
        </div>
      </div>
    </div>
  );
}
