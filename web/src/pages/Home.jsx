import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useCatalog } from '../lib/catalog';
import { useAuth } from '../context/AuthContext';
import Collapsible from '../components/Collapsible';
import { readCollapse, writeCollapse } from '../lib/collapse';
import { Progress } from '../components/bits';
import { Skeleton, SkeletonCards } from '../components/Skeleton';
import { usePageMeta } from '../lib/meta';

const FEATURES = [
  'فيديو يوتيوب، ومذكرة PDF، وكويز على نفس الدرس في شاشة واحدة.',
  'صف «حل» جنب كل كويز وواجب: فيديو المستر وهو بيحل الامتحان.',
  'نسبة مشاهدة لكل فيديو وعدّاد لكل قسم، فتعرف وقفت فين بالظبط.',
  'لينك لولي الأمر يتابع منه تقدّم ابنه.',
];

export default function Home() {
  usePageMeta('الرئيسية', 'منصة العلوم للأستاذ محمد أبوالعنين: شرح، مذكرات، واختبارات تفاعلية لطلاب الإعدادي والثانوي.');
  const { user, ready, isAdmin } = useAuth();
  const { grades: catalog, trialExams, failed: catalogFailed } = useCatalog();
  const [dashboard, setDashboard] = useState(null);
  const [dashboardDone, setDashboardDone] = useState(false);
  const [error, setError] = useState('');
  const [groupState, setGroupState] = useState({});

  useEffect(() => {
    if (catalogFailed) setError('مش قادرين نجيب المحتوى، جرّب تحديث الصفحة.');
  }, [catalogFailed]);

  // The student dashboard is only for students: a teacher account gets the public
  // home and a small teacher card, never a grid of subjects it does not own.
  useEffect(() => {
    let cancelled = false;
    setDashboard(null);
    setDashboardDone(false);
    if (!user || isAdmin) {
      setDashboardDone(true);
      return () => { cancelled = true; };
    }
    api('/me/dashboard')
      .then((data) => {
        if (!cancelled) setDashboard(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDashboardDone(true);
      });
    return () => { cancelled = true; };
  }, [user, isAdmin]);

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

  // a signed-in visitor starts with a skeleton in that section, so the page never
  // paints the public grade grid and then swaps it for the student dashboard
  const dashboardPending = !isAdmin && Boolean(user) && !(ready && dashboardDone);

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
        <div className="hero-art">
          <div className="disc" aria-hidden="true" />
          <div className="ring" aria-hidden="true" />
          <img
            src="/teacher-hero-cut.png"
            alt="المستر محمد أبوالعنين، مدرس العلوم للمرحلة الإعدادية والثانوية"
            width="688"
            height="860"
            loading="lazy"
            decoding="async"
          />
        </div>
      </section>

      <section className="features">
        <h2>اللي بيميز المنصة</h2>
        <div className="grid feat-grid">
          {FEATURES.map((line) => (
            <div className="f-card" key={line}>
              <span className="f-ico">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12.5 9.5 18 20 6.5" />
                </svg>
              </span>
              <p>{line}</p>
            </div>
          ))}
        </div>
      </section>

      {trialExams.length ? (
        <section className="trial-strip">
          <div className="trial-head">
            <h2>امتحان تجريبي مجاني</h2>
            <p className="small muted">مفتوح لأي حد من غير حساب — جرّب المنصة وشوف مستواك.</p>
          </div>
          <div className="trial-list">
            {trialExams.map((exam) => (
              <div className="trial-card" key={exam.id}>
                <div>
                  <strong>{exam.title}</strong>
                  <span className="small muted trial-meta">
                    <span dir="rtl">
                      {exam.questionCount} سؤال
                      {exam.durationMinutes ? ` · ${exam.durationMinutes} دقيقة` : ''}
                    </span>
                  </span>
                </div>
                <Link className="btn" to={`/quiz/${exam.id}`}>ابدأ الامتحان</Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {isAdmin ? (
        <section className="teacher-strip">
          <div>
            <strong>
              {'أهلًا يا مستر '}
              <bdi dir="auto" style={{ unicodeBidi: 'isolate' }}>{user ? user.name : ''}</bdi>
            </strong>
            <p className="small muted" style={{ margin: '4px 0 0' }}>
              انت داخل بحساب المستر، والصفحة دي للطلبة. الدروس والكويزات والطلاب كلهم في لوحة التحكم.
            </p>
          </div>
          <div className="teacher-strip-actions">
            <Link className="btn" to="/admin">لوحة التحكم</Link>
            <Link className="btn btn-ghost" to="/account">حسابي</Link>
          </div>
        </section>
      ) : null}

      {dashboardPending ? (
        <section style={{ marginBottom: 26 }} aria-busy="true">
          <div className="page-head">
            <div>
              <Skeleton width={200} height={24} />
              <Skeleton width={340} height={14} style={{ marginTop: 10 }} />
            </div>
          </div>
          <SkeletonCards count={3} />
        </section>
      ) : dashboard ? (
        <section style={{ marginBottom: 26 }}>
          <div className="page-head">
            <div>
              <h2>
                {user && user.name ? (
                  <>
                    {'أهلًا يا '}
                    <bdi dir="auto" style={{ unicodeBidi: 'isolate' }}>{user.name}</bdi>
                  </>
                ) : (
                  'أهلًا بيك'
                )}
              </h2>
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
