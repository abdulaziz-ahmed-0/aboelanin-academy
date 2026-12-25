import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Collapsible from '../components/Collapsible';
import { readCollapse, writeCollapse } from '../lib/collapse';
import { Progress } from '../components/bits';
import { SkeletonCards } from '../components/Skeleton';
import { usePageMeta } from '../lib/meta';

export default function Home() {
  usePageMeta('الرئيسية', 'منصة العلوم للأستاذ محمد أبوالعنين: شرح، مذكرات، واختبارات تفاعلية لطلاب الإعدادي والثانوي.');
  const { user } = useAuth();
  const [catalog, setCatalog] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState('');
  const [groupState, setGroupState] = useState({});

  useEffect(() => {
    api('/catalog')
      .then((data) => setCatalog(data.grades))
      .catch(() => setError('مش قادرين نجيب المحتوى، جرّب تحديث الصفحة.'));
  }, []);

  useEffect(() => {
    if (!user) {
      setDashboard(null);
      return;
    }
    api('/me/dashboard').then(setDashboard).catch(() => {});
  }, [user]);

  if (error) return <div className="container page"><div className="form-error">{error}</div></div>;
  if (!catalog) {
    return (
      <div className="container page">
        <div style={{ height: 28 }} />
        <SkeletonCards count={6} />
      </div>
    );
  }

  const homeKey = `abn.collapse.${user ? user.email || user.id : 'guest'}.home`;
  const savedGroups = { ...(readCollapse(homeKey) || {}), ...groupState };
  const groupOpen = (key) => (savedGroups[key] === undefined ? true : Boolean(savedGroups[key]));
  const toggleGroup = (key) => {
    const next = { ...savedGroups, [key]: !groupOpen(key) };
    setGroupState(next);
    writeCollapse(homeKey, next);
  };

  const prep = catalog.filter((grade) => grade.stage === 'prep');
  const secondary = catalog.filter((grade) => grade.stage === 'secondary');
  // every subject card carries its grade, so "العلوم" is never shown three times without a label
  const myGrade = dashboard && dashboard.grade ? dashboard.grade : null;
  const mySubjects = dashboard ? dashboard.subjects : [];

  return (
    <div className="container">
      <section className="hero">
        <div>
          <span className="eyebrow">منصة العلوم — إعدادي وثانوي</span>
          <h1>الدرس كله في صفحة واحدة: الفيديو، والمذكرة، والكويز، وحل الكويز.</h1>
          <p>
            علوم المرحلة الإعدادية، والعلوم المتكاملة والفيزياء والكيمياء للمرحلة الثانوية. تشرح، وتتحل معاك،
            وتقيس اللي فهمته — من غير ما تلف على عشر صفحات.
          </p>
          <div className="hero-actions">
            {user ? (
              <>
                <Link className="btn" to="/account">حسابي وتقدمي</Link>
                {dashboard && dashboard.continueLesson ? (
                  <Link className="btn btn-ghost" to={`/lesson/${dashboard.continueLesson.id}`}>
                    كمّل من حيث وقفت
                  </Link>
                ) : null}
              </>
            ) : (
              <>
                <Link className="btn" to="/register">اعمل حساب مجانًا</Link>
                <Link className="btn btn-ghost" to="/stages">شوف كل الصفوف</Link>
              </>
            )}
          </div>
        </div>

        <div className="hero-panel">
          <h3>اللي بيميز المنصة</h3>
          <ul className="hero-list">
            <li>فيديو يوتيوب، ومذكرة PDF، وكويز على نفس الدرس في شاشة واحدة.</li>
            <li>صف «حل» جنب كل كويز وواجب: فيديو المستر وهو بيحل الامتحان.</li>
            <li>نسبة مشاهدة لكل فيديو وعدّاد لكل قسم، فتعرف وقفت فين بالظبط.</li>
            <li>امتحان تجريبي مجاني مفتوح لكل الطلبة لمدة محدودة.</li>
          </ul>
        </div>
      </section>

      {dashboard ? (
        <section style={{ marginBottom: 26 }}>
          <div className="page-head">
            <div>
              <h2>أهلًا {myGrade ? `يا طالب ${myGrade.title}` : 'بيك'}</h2>
              <p>
                {dashboard.lastLesson
                  ? `آخر درس فتحته: ${dashboard.lastLesson.title} — شفت ${dashboard.lastLesson.watchedPercent}% منه.`
                  : 'لسه مفتحتش أي درس. ابدأ من مادتك تحت.'}
              </p>
            </div>
            {dashboard.continueLesson ? (
              <Link className="btn" to={`/lesson/${dashboard.continueLesson.id}`}>كمّل الدرس</Link>
            ) : null}
          </div>

          {mySubjects.length === 0 ? (
            <div className="card empty" style={{ border: '1px dashed var(--line-strong)' }}>
              <h2>مواد صفك لسه بتتنزل</h2>
              <p>المستر بينزّل الدروس أول ما تجهز، وأول ما تنزل هتلاقيها هنا.</p>
              <Link className="btn btn-ghost" to="/stages">شوف باقي الصفوف</Link>
            </div>
          ) : (
            <div className="grid grid-3">
              {mySubjects.map((subject) => (
                <Link key={subject.id} to={`/subject/${subject.slug}`} className="card subject-card">
                  <div className="subject-card-head">
                    <span className="subject-dot" style={{ background: subject.color }} />
                    <strong>{subject.title}</strong>
                    <span className="small muted" style={{ marginInlineStart: 'auto' }}>{subject.percent}%</span>
                  </div>
                  <div className="subject-card-grade">{myGrade ? myGrade.title : subject.gradeTitle}</div>
                  <Progress value={subject.percent} color={subject.color} />
                  <div className="small muted" style={{ marginTop: 8 }}>
                    <span className="count-pair" dir="rtl">
                      {subject.lessonCount === 0
                        ? 'الدروس لسه بتتنزل'
                        : `${subject.completedCount} من ${subject.lessonCount} درس مكتمل`}
                    </span>
                    {subject.averageQuizScore !== null ? <span> · متوسط الكويزات <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{subject.averageQuizScore}%</span></span> : ''}
                  </div>
                </Link>
              ))}
            </div>
          )}

          <p className="home-more">
            <Link to="/stages">شوف كل المراحل والصفوف ←</Link>
          </p>
        </section>
      ) : (
        <>
          {[
            { key: 'prep', title: 'المرحلة الإعدادية', items: prep },
            { key: 'secondary', title: 'المرحلة الثانوية', items: secondary },
          ].map((group) => (
            <Collapsible
              key={group.key}
              id={group.key}
              title={group.title}
              meta={`${group.items.length} صفوف`}
              open={groupOpen(group.key)}
              onToggle={() => toggleGroup(group.key)}
            >
              <div className="grid grid-3" style={{ marginTop: 12 }}>
                {group.items.map((grade) => (
                  <Link key={grade.slug} to={`/grade/${grade.slug}`} className="grade-card">
                    <h3>{grade.title}</h3>
                    <p className="small muted" style={{ margin: 0 }}>{grade.description}</p>
                    <div className="subject-row">
                      {grade.subjects.length === 0 ? (
                        <span className="subject-pill">المحتوى بيتنزل قريب</span>
                      ) : (
                        grade.subjects.map((subject) => (
                          <span className="subject-pill" key={subject.id}>
                            <span className="subject-dot" style={{ background: subject.color }} />
                            {subject.title} · {subject.lessonCount} درس
                          </span>
                        ))
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </Collapsible>
          ))}
          <p className="home-more">
            <Link to="/stages">شوف كل المراحل والصفوف في صفحة واحدة ←</Link>
          </p>
        </>
      )}
    </div>
  );
}
