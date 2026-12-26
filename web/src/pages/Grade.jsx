import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../api/client';
import { Crumb, Empty } from '../components/bits';
import { Skeleton, SkeletonCards } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/meta';

export default function Grade() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [grade, setGrade] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  usePageMeta(grade ? grade.title : 'الصف الدراسي');

  useEffect(() => {
    setLoading(true);
    api(`/grades/${slug}`)
      .then((data) => {
        setGrade(data.grade);
        setError('');
      })
      .catch((err) => {
        // a student who lands on another grade's page is sent to their own; the
        // skeleton stays up until the new page arrives, so nothing half-renders
        if (err.details && err.details.code === 'grade-mismatch' && err.details.slug) {
          // never move a student silently: say that the page was another grade's
          toast('الصف ده مش صفك — رجعناك لصفك');
          navigate(`/grade/${err.details.slug}`, { replace: true });
          return;
        }
        setError(err.message);
        setLoading(false);
      })
      .then(() => setLoading(false));
  }, [slug]);

  if (loading) {
    // same container, heading block and 3-column card grid as the loaded page,
    // so the swap from placeholder to content moves nothing
    return (
      <div className="container page" aria-busy="true">
        <Skeleton width="34%" height={12} />
        <div style={{ height: 16 }} />
        <Skeleton width="46%" height={26} />
        <div style={{ height: 12 }} />
        <Skeleton width="64%" height={14} />
        <div style={{ height: 24 }} />
        <div className="grid grid-3"><SkeletonCards count={3} /></div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="container page">
        <Empty title="الصف ده مش موجود" body={error} action={<Link className="btn" to="/">رجوع للرئيسية</Link>} />
      </div>
    );
  }
  // a redirect to the student's own grade is on its way: keep the skeleton
  if (!grade) {
    return (
      <div className="container page" aria-busy="true">
        <Skeleton width="34%" height={12} />
        <div style={{ height: 16 }} />
        <Skeleton width="46%" height={26} />
        <div style={{ height: 24 }} />
        <div className="grid grid-3"><SkeletonCards count={3} /></div>
      </div>
    );
  }

  return (
    <div className="container page">
      <Crumb items={[{ label: 'الرئيسية', to: '/' }, { label: grade.stageTitle }, { label: grade.title }]} />

      <div className="page-head">
        <div>
          <span className="eyebrow">{grade.stageTitle}</span>
          <h1>{grade.title}</h1>
          <p>{grade.description}</p>
        </div>
      </div>

      {grade.subjects.length === 0 ? (
        <Empty
          title="محتوى الصف لسه بيتنزل"
          body={
            user
              ? 'المستر بينزّل الدروس أول ما تجهز، وهتلاقيها هنا أول ما تنزل. لحد ساعتها تقدر تبص على باقي الصفوف.'
              : 'المستر بينزّل الدروس أول ما تجهز. سجّل حسابك وهتلاقي الجديد أول ما ينزل.'
          }
          action={
            user ? (
              <Link className="btn btn-ghost" to="/stages">شوف باقي الصفوف</Link>
            ) : (
              <Link className="btn" to="/register">اعمل حساب</Link>
            )
          }
        />
      ) : (
        <div className="grid grid-3">
          {grade.subjects.map((subject) => (
            <Link key={subject.id} to={`/subject/${subject.slug}`} className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <span className="subject-dot" style={{ background: subject.color }} />
                <h3 style={{ margin: 0 }}>{subject.title}</h3>
              </div>
              <p className="small muted" style={{ marginBottom: 12 }}>{subject.description}</p>
              <div className="small muted">
                {subject.lessonCount} درس · {subject.quizCount} كويز وامتحان
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
