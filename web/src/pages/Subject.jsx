import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { Badge, Crumb, Empty, KIND_LABELS, KIND_TONE, Progress, SECTION_LABELS } from '../components/bits';
import { SkeletonSubject } from '../components/Skeleton';
import { usePageMeta } from '../lib/meta';
import { readCollapse, writeCollapse, defaultOpenId } from '../lib/collapse';
import { useAuth } from '../context/AuthContext';

function QuizRow({ quiz, color }) {
  return (
    <div className="quiz-row">
      <div className="quiz-main">
        <strong>{quiz.title}</strong>
        <span className="meta">
          <Badge tone={KIND_TONE[quiz.kind]}>{KIND_LABELS[quiz.kind]}</Badge>{' '}
          {quiz.questionCount} سؤال
          {quiz.durationMinutes ? ` · ${quiz.durationMinutes} دقيقة` : ''}
          {quiz.myAttempts ? ` · ${quiz.myAttempts} محاولة` : ' · لسه مجرّبتهوش'}
          {quiz.bestScore !== null && quiz.bestScore !== undefined ? ` · أفضل درجة ${quiz.bestScore}%` : ''}
          {quiz.averageScore !== null && quiz.averageScore !== undefined ? ` · المتوسط ${quiz.averageScore}%` : ''}
        </span>
      </div>
      {quiz.hasSolution && quiz.solutionVideoId ? (
        <a
          className="solution"
          href={`https://www.youtube.com/watch?v=${quiz.solutionVideoId}`}
          target="_blank"
          rel="noreferrer"
          title="فيديو حل الكويز"
        >
          حل
        </a>
      ) : null}
      <Link className="btn btn-sm" to={`/quiz/${quiz.id}`} style={{ background: color, color: '#fff' }}>
        ابدأ
      </Link>
    </div>
  );
}

export default function Subject() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [openUnits, setOpenUnits] = useState({});
  const [openSections, setOpenSections] = useState({});
  const { user } = useAuth();
  const storageKey = `abn.collapse.${user ? user.id || user._id || user.email : 'guest'}.${slug}`;
  usePageMeta(data && data.subject ? data.subject.title : 'المادة');

  useEffect(() => {
    setData(null);
    api(`/subjects/${slug}`)
      .then((payload) => {
        setData(payload);
        const saved = readCollapse(storageKey) || {};
        const firstOpen = defaultOpenId(payload.units);
        const unitState = {};
        for (const unit of payload.units) {
          if (Object.prototype.hasOwnProperty.call(saved.units || {}, unit.id)) unitState[unit.id] = Boolean(saved.units[unit.id]);
          else unitState[unit.id] = unit.id === firstOpen && unit.percent < 100;
        }
        const sectionState = { ...(saved.sections || {}) };
        setOpenUnits(unitState);
        setOpenSections(sectionState);
        writeCollapse(storageKey, { units: unitState, sections: sectionState });
      })
      .catch((err) => setError({ message: err.message, code: err.details && err.details.code, slug: err.details && err.details.slug }));
  }, [slug, storageKey]);

  if (error) {
    const offGrade = error.code === 'grade-mismatch';
    return (
      <div className="container page">
        <Empty
          title={offGrade ? 'المادة دي مش لصفك' : 'المادة دي مش موجودة'}
          body={error.message}
          action={<Link className="btn" to={offGrade && error.slug ? `/grade/${error.slug}` : '/'}>{offGrade ? 'روح لصفك' : 'رجوع للرئيسية'}</Link>}
        />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="container page">
        <SkeletonSubject />
      </div>
    );
  }

  const { subject, stats, units } = data;
  const standaloneQuizzes = data.standaloneQuizzes || [];
  const color = subject.color;

  return (
    <div className="container page">
      <Crumb
        items={[
          { label: 'الرئيسية', to: '/' },
          { label: 'الصف', to: `/grade/${slug.split('-').slice(0, 2).join('-')}` },
          { label: subject.title },
        ]}
      />

      <div className="subject-head" style={{ '--subject-color': color }}>
        <span className="subject-dot" style={{ background: color, width: 14, height: 14 }} />
        <div style={{ flex: 1 }}>
          <h1>{subject.title}</h1>
          <p className="small muted" style={{ margin: 0 }}>{subject.description}</p>
          <div className="stats-row">
            <span>{stats.lessonCount} درس</span>
            <span>{stats.quizCount} كويز وامتحان</span>
            <span>شفت {stats.watchedCount} من {stats.lessonCount}</span>
          </div>
        </div>
        <div style={{ minWidth: 140 }}>
          <Progress value={stats.percent} color={color} />
          <div className="small muted" style={{ marginTop: 6 }}>{stats.percent}% مكتمل</div>
        </div>
      </div>

      {units.length === 0 ? (
        <Empty title="الوحدات بتنزل قريب" body="المستر بينزّل كل وحدة بدروسها وأقسامها أول ما تخلص." />
      ) : null}

      {units.map((unit) => {
        const isOpen = Boolean(openUnits[unit.id]);
        const done = unit.percent >= 100 && unit.lessonCount > 0;
        const pendingQuiz = unit.sections.some((section) => section.quizzes.some((quiz) => !quiz.myAttempts));
        function toggleUnit() {
          const next = { ...openUnits, [unit.id]: !isOpen };
          setOpenUnits(next);
          writeCollapse(storageKey, { units: next, sections: openSections });
        }
        return (
        <div className="unit" key={unit.id}>
          <button
            type="button"
            className="unit-head"
            onClick={toggleUnit}
            aria-expanded={isOpen}
            aria-controls={`unit-body-${unit.id}`}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className={`chev ${isOpen ? 'is-open' : ''}`} aria-hidden="true">▾</span>
              <h3>{unit.title}</h3>
              <span className="badge">{unit.lessonCount} درس</span>
              {done ? <Badge tone="green">{unit.lessonCount} من {unit.lessonCount} مكتمل</Badge> : null}
              {pendingQuiz ? <Badge tone="amber">فيه كويز لسه</Badge> : null}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 130 }}>
              <Progress value={unit.percent} color={color} />
              <span className="small muted" dir="ltr" style={{ unicodeBidi: 'isolate' }}>{unit.percent}%</span>
            </div>
          </button>

          <div className="collapse-wrap" data-open={isOpen} id={`unit-body-${unit.id}`}>
            <div>
              <div className="unit-body">
                {unit.sections.length === 0 ? (
                  <p className="small muted" style={{ padding: '8px 4px' }}>لسه مفيش أقسام في الوحدة دي.</p>
                ) : null}

                {unit.sections.map((section) => {
                  const sectionOpen = openSections[section.id] === undefined ? true : Boolean(openSections[section.id]);
                  const toggleSection = () => {
                    const next = { ...openSections, [section.id]: !sectionOpen };
                    setOpenSections(next);
                    writeCollapse(storageKey, { units: openUnits, sections: next });
                  };
                  return (
                  <div className="section" key={section.id}>
                    <button
                      type="button"
                      className="section-head section-toggle"
                      onClick={toggleSection}
                      aria-expanded={sectionOpen}
                      aria-controls={`section-body-${section.id}`}
                    >
                      <span className={`chev ${sectionOpen ? 'is-open' : ''}`} aria-hidden="true">▾</span>
                      <Badge tone={section.kind === 'exam' ? 'rose' : section.kind === 'summary' ? 'amber' : 'teal'}>
                        {SECTION_LABELS[section.kind] || section.kind}
                      </Badge>
                      <h4>{section.title}</h4>
                      <span className="section-count">
                        {section.lessonCount ? `${section.watchedCount}/${section.lessonCount} فيديو · ${section.percent}%` : 'بدون فيديوهات'}
                      </span>
                    </button>

                    <div className="collapse-wrap" data-open={sectionOpen} id={`section-body-${section.id}`}>
                      <div>
                        {section.lessons.map((lesson) => (
                          <Link key={lesson.id} to={`/lesson/${lesson.id}`} className={`lesson-row ${lesson.completed ? 'done' : ''}`}>
                            <span className="play">{lesson.completed ? '✓' : '▶'}</span>
                            <span className="lesson-title">
                              <strong>{lesson.title}</strong>
                              <span>
                                {lesson.videoPending && !lesson.watchedPercent && !lesson.completed
                                  ? 'الفيديو هينزل قريب'
                                  : lesson.durationMinutes ? `${lesson.durationMinutes} دقيقة` : 'فيديو'}
                                {lesson.watchedPercent > 0 && !lesson.completed ? ` · شفت ${lesson.watchedPercent}%` : ''}
                                {lesson.completed ? ' · خلصته' : ''}
                              </span>
                            </span>
                            {lesson.watchedPercent > 0 ? (
                              <span style={{ width: 70 }}><Progress value={lesson.watchedPercent} color={color} /></span>
                            ) : null}
                          </Link>
                        ))}

                        {section.quizzes.map((quiz) => (
                          <QuizRow key={quiz.id} quiz={quiz} color={color} />
                        ))}

                        {section.lessons.length === 0 && section.quizzes.length === 0 ? (
                          <p className="small muted" style={{ padding: '4px 2px' }}>المحتوى بيتنزل قريب.</p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        );
      })}

      {standaloneQuizzes.length ? (
        <section className="standalone-exams" aria-labelledby="exams-head">
          <div className="stage-head">
            <h2 id="exams-head">امتحانات</h2>
            <span className="small muted">
              {standaloneQuizzes.length === 1 ? 'امتحان على المادة' : `${standaloneQuizzes.length} امتحانات على المادة`}
            </span>
          </div>
          <div className="quiz-list">
            {standaloneQuizzes.map((quiz) => (
              <QuizRow key={quiz.id} quiz={quiz} color={color} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
