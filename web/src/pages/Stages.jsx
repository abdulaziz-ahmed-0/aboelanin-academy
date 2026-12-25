import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Crumb, Empty } from '../components/bits';
import { SkeletonCards } from '../components/Skeleton';
import { usePageMeta } from '../lib/meta';

const STAGES = [
  { key: 'prep', title: 'المرحلة الإعدادية', hint: 'علوم أول وتانية وتالتة إعدادي' },
  { key: 'secondary', title: 'المرحلة الثانوية', hint: 'العلوم المتكاملة، الفيزياء، والكيمياء' },
];

/** Every stage and grade on one page, including grades that have no content yet. */
export default function Stages() {
  usePageMeta('كل الصفوف', 'كل مراحل وصفوف أبوالعنين أكاديمي: إعدادي وثانوي، بكل المواد والدروس المتاحة.');
  const { user } = useAuth();
  const [grades, setGrades] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/catalog')
      .then((data) => setGrades(data.grades))
      .catch(() => setError('مش قادرين نجيب الصفوف دلوقتي، جرّب تحديث الصفحة.'));
  }, []);

  if (error) {
    return (
      <div className="container page">
        <Empty title="حصلت مشكلة" body={error} action={<Link className="btn" to="/">رجوع للرئيسية</Link>} />
      </div>
    );
  }

  return (
    <div className="container page">
      <Crumb items={[{ label: 'الرئيسية', to: '/' }, { label: 'كل الصفوف' }]} />
      <div className="page-head">
        <div>
          <span className="eyebrow">المنهج كله</span>
          <h1>كل المراحل والصفوف</h1>
          <p>اختار صفك، وبعدها المادة اللي عايز تبدأ بيها. الصفوف اللي لسه بتتنزل بيظهر عليها إن المحتوى جاي.</p>
        </div>
      </div>

      {!grades ? (
        <div className="grid grid-3"><SkeletonCards count={6} /></div>
      ) : (
        STAGES.map((stage) => {
          const items = grades.filter((grade) => grade.stage === stage.key);
          if (!items.length) return null;
          return (
            <section key={stage.key} className="stage-block">
              <div className="stage-head">
                <h2>{stage.title}</h2>
                <span className="small muted">{stage.hint}</span>
              </div>
              <div className="stage-grid">
                {items.map((grade) => {
                  const lessons = grade.subjects.reduce((sum, subject) => sum + subject.lessonCount, 0);
                  const empty = grade.subjects.length === 0 || lessons === 0;
                  return (
                    <div className={`stage-card ${empty ? 'is-empty' : ''}`} key={grade.slug}>
                      <div className="stage-card-head">
                        <h3>{grade.title}</h3>
                        {empty ? (
                          <span className="badge">قريب</span>
                        ) : (
                          <span className="badge badge-teal">{lessons} درس</span>
                        )}
                      </div>
                      {empty ? (
                        <>
                          <p className="small muted">
                            {user
                              ? 'المحتوى بيتنزل أول ما يجهز، وهتلاقيه هنا أول ما ينزل.'
                              : 'المحتوى بيتنزل أول ما يجهز. سجّل حسابك وهتلاقيه أول ما ينزل.'}
                          </p>
                          <div className="stage-card-actions">
                            <Link className="btn btn-ghost btn-sm" to={`/grade/${grade.slug}`}>شوف الصف</Link>
                          </div>
                        </>
                      ) : (
                        <>
                          <ul className="stage-subjects">
                            {grade.subjects.map((subject) => (
                              <li key={subject.id}>
                                <Link to={`/subject/${subject.slug}`}>
                                  <span className="subject-dot" style={{ background: subject.color }} />
                                  <span>{subject.title}</span>
                                  <span className="small muted">{subject.lessonCount} درس</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                          <div className="stage-card-actions">
                            <Link className="btn btn-sm" to={`/grade/${grade.slug}`}>افتح الصف</Link>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
