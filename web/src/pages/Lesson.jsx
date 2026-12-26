import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { toast } from 'sonner';
import { Badge, Crumb, KIND_LABELS, KIND_TONE, Progress, SECTION_LABELS, formatBytes } from '../components/bits';
import { SkeletonLesson } from '../components/Skeleton';
import { usePageMeta } from '../lib/meta';
import { lessonVideo } from '../lib/video';

const VIDEO_PROVIDER_LABEL = { youtube: 'يوتيوب', facebook: 'فيسبوك', vimeo: 'فيميو' };

let iframeApiPromise = null;

function loadIframeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (iframeApiPromise) return iframeApiPromise;
  iframeApiPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (previous) previous();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(script);
  });
  return iframeApiPromise;
}

export default function Lesson() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [needAccount, setNeedAccount] = useState(false);
  const [saved, setSaved] = useState(null);
  const [watched, setWatched] = useState(0);
  const holderRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  usePageMeta(data && data.lesson ? data.lesson.title : 'الدرس', data && data.lesson ? data.lesson.description : undefined);
  const playerRef = useRef(null);
  const reportedRef = useRef(0);

  useEffect(() => {
    setData(null);
    setSaved(null);
    reportedRef.current = 0;
    api(`/lessons/${id}`)
      .then((payload) => {
        setData(payload);
        setWatched(payload.progress.watchedPercent);
      })
      .catch((err) => {
        setNeedAccount(err.status === 401);
        setError(err.message);
      });
  }, [id]);

  // Track real watch time through the YouTube player and save it as we go.
  useEffect(() => {
    if (!data || !user || !playing) return undefined;
    if (user.role === 'admin') return undefined; // a teacher's viewing is not a student's progress
    // only YouTube reports play time back to us; Facebook and Vimeo have no feed
    const tracked = lessonVideo(data.lesson);
    if (!tracked.tracksWatch) return undefined;
    let interval;
    let disposed = false;

    loadIframeApi().then((YT) => {
      if (disposed || !holderRef.current) return;
      playerRef.current = new YT.Player(holderRef.current, {
        videoId: tracked.id,
        playerVars: { rel: 0, modestbranding: 1 },
        events: {
          onReady: () => {
            interval = setInterval(async () => {
              const player = playerRef.current;
              if (!player || typeof player.getCurrentTime !== 'function') return;
              const duration = player.getDuration();
              if (!duration) return;
              const percent = Math.min(100, Math.round((player.getCurrentTime() / duration) * 100));
              setWatched(percent);
              if (percent - reportedRef.current >= 10 || (percent >= 90 && reportedRef.current < 90)) {
                reportedRef.current = percent;
                try {
                  const res = await api(`/lessons/${id}/progress`, {
                    method: 'PUT',
                    body: { watchedPercent: percent, watchedSeconds: Math.round(player.getCurrentTime()) },
                  });
                  setSaved(res.progress);
                } catch {
                  /* a failed progress ping is not worth interrupting the lesson */
                }
              }
            }, 5000);
          },
        },
      });
    });

    return () => {
      disposed = true;
      if (interval) clearInterval(interval);
      if (playerRef.current && typeof playerRef.current.destroy === 'function') {
        try {
          playerRef.current.destroy();
        } catch {
          /* ignore */
        }
      }
      playerRef.current = null;
    };
  }, [data, id, user, playing]);

  // No video means no watch percentage to reach: the student marks the lesson done.
  async function markDone() {
    try {
      const res = await api(`/lessons/${id}/progress`, { method: 'PUT', body: { completed: true } });
      setSaved(res.progress);
      setWatched(res.progress.watchedPercent || 0);
      toast.success('الدرس اتعلّم كمكتمل');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function unmarkWatched() {
    try {
      await api(`/lessons/${id}/progress`, { method: 'DELETE' });
      setSaved(null);
      setWatched(0);
      toast('اتشال، الدرس رجع للي كان عليه');
    } catch {
      toast.error('مش قادرين نرجّعه دلوقتي');
    }
  }

  async function markWatched() {
    try {
      const res = await api(`/lessons/${id}/progress`, { method: 'PUT', body: { watchedPercent: 100, watchedSeconds: 0 } });
      setSaved(res.progress);
      setWatched(100);
      toast.success('الدرس اتعلّم كمكتمل', {
        action: {
          label: 'رجّعه',
          onClick: async () => {
            try {
              await api(`/lessons/${id}/progress`, { method: 'DELETE' });
              setSaved(null);
              setWatched(0);
              toast('اتشال، الدرس رجع للي كان عليه');
            } catch {
              toast.error('مش قادرين نرجّعه دلوقتي');
            }
          },
        },
      });
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (needAccount) {
    // the shop window shows the lesson titles; opening one asks for an account
    return (
      <div className="container page">
        <div className="card gate-card">
          <h1>سجّل حسابك تكمل</h1>
          <p className="muted">
            الدروس والمذكرات والكويزات للطلبة المسجلين. الحساب مجاني، وبيفتح لك مواد صفك كلها.
          </p>
          <div className="gate-actions">
            <Link className="btn" to="/register">اعمل حساب مجانًا</Link>
            <Link className="btn btn-ghost" to="/login">عندك حساب؟ سجّل دخول</Link>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container page">
        <div className="form-error">{error}</div>
        <Link className="btn" to="/">رجوع للرئيسية</Link>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="container page">
        <SkeletonLesson />
      </div>
    );
  }

  const { lesson, breadcrumb, quizzes, prevLesson, nextLesson, progress } = data;
  const completed = Boolean(progress.completed || (saved && saved.completed));
  const color = breadcrumb.subject ? breadcrumb.subject.color : 'var(--primary)';
  const video = lessonVideo(lesson);

  return (
    <div className="container page">
      <Crumb
        items={[
          { label: 'الرئيسية', to: '/' },
          breadcrumb.subject ? { label: breadcrumb.subject.title, to: `/subject/${breadcrumb.subject.slug}` } : null,
          breadcrumb.unit ? { label: breadcrumb.unit.title } : null,
          { label: lesson.title },
        ].filter(Boolean)}
      />

      <div className="lesson-layout">
        <div>
          {video.hasVideo ? (
            <>
              <div className={`player${video.provider === 'youtube' ? '' : ` player-${video.provider}`}`}>
                {video.provider === 'youtube' ? (
                  playing ? (
                    <iframe
                      ref={holderRef}
                      id="yt-player"
                      src={`https://www.youtube-nocookie.com/embed/${video.id}?rel=0&modestbranding=1&enablejsapi=1&autoplay=1`}
                      title={lesson.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <button type="button" className="player-poster" onClick={() => setPlaying(true)} aria-label="شغّل الفيديو">
                      <img src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`} alt="" />
                      <span className="player-play">
                        <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
                          <path d="M8 5.5v13l11-6.5z" />
                        </svg>
                      </span>
                      {lesson.durationMinutes ? <span className="player-time">{lesson.durationMinutes}:00</span> : null}
                    </button>
                  )
                ) : (
                  <iframe
                    src={video.embedUrl}
                    title={lesson.title}
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                )}
              </div>
              {video.tracksWatch ? (
                <div className="watch-bar">
                  <span style={{ width: 120 }}><Progress value={completed ? 100 : Math.max(watched, progress.watchedPercent)} color={color} /></span>
                  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{(completed ? 100 : Math.max(watched, progress.watchedPercent))}%</span>
                  <span>اتشاف</span>
                  {completed ? <Badge tone="green">خلصت الدرس</Badge> : null}
                  {user && user.role !== 'admin' ? (
                    completed ? (
                      <button type="button" className="link-btn" style={{ marginInlineStart: 'auto' }} onClick={unmarkWatched}>
                        ترجّع عن الإكمال
                      </button>
                    ) : (
                      <button type="button" className="link-btn" style={{ marginInlineStart: 'auto' }} onClick={markWatched}>
                        علّمه كمكتمل
                      </button>
                    )
                  ) : null}
                  {!user ? (
                    <Link to="/login" className="link-btn" style={{ marginInlineStart: 'auto' }}>
                      سجّل دخولك عشان تتحفظ نسبتك
                    </Link>
                  ) : null}
                  {saved && !completed ? <span className="tiny muted">اتحفظ</span> : null}
                </div>
              ) : (
                <div className="watch-bar">
                  {completed ? (
                    <Badge tone="green">خلصت الدرس</Badge>
                  ) : (
                    <span className="small muted">
                      الفيديو ده على {VIDEO_PROVIDER_LABEL[video.provider] || 'مصدر خارجي'} ومش بيبعتلنا نسبة المشاهدة — علّم الدرس كمكتمل لما تخلصه.
                    </span>
                  )}
                  {user && user.role !== 'admin' ? (
                    completed ? (
                      <button type="button" className="link-btn" style={{ marginInlineStart: 'auto' }} onClick={unmarkWatched}>
                        ترجّع عن الإكمال
                      </button>
                    ) : (
                      <button type="button" className="btn btn-sm" style={{ marginInlineStart: 'auto' }} onClick={markDone}>
                        خلصت الدرس
                      </button>
                    )
                  ) : null}
                  {!user ? (
                    <Link to="/login" className="link-btn" style={{ marginInlineStart: 'auto' }}>
                      سجّل دخولك عشان تتحفظ نسبتك
                    </Link>
                  ) : null}
                </div>
              )}
            </>
          ) : (
            <div className="player-empty">
              <strong style={{ display: 'block', fontSize: 18, marginBottom: 6 }}>الفيديو هينزل قريب</strong>
              {lesson.videoPending
                ? 'المستر لسه بيسجّل شرح الدرس ده. المذكرة والكويز جاهزين، تقدر تبدأ بيهم.'
                : 'الدرس ده مفيش فيه فيديو لحد دلوقتي.'}
            </div>
          )}

          {!video.hasVideo ? (
            <div className="watch-bar">
              {completed ? <Badge tone="green">خلصت الدرس</Badge> : <span className="small muted">الدرس ده من غير فيديو — علّمه كمكتمل لما تخلص المذكرة والكويز.</span>}
              {user && user.role !== 'admin' ? (
                completed ? (
                  <button type="button" className="link-btn" style={{ marginInlineStart: 'auto' }} onClick={unmarkWatched}>
                    ترجّع عن الإكمال
                  </button>
                ) : (
                  <button type="button" className="btn btn-sm" style={{ marginInlineStart: 'auto' }} onClick={markDone}>
                    خلصت الدرس
                  </button>
                )
              ) : null}
            </div>
          ) : null}

          <div style={{ marginTop: 18 }}>
            <h1 style={{ marginBottom: 6 }}>{lesson.title}</h1>
            <p className="muted">{lesson.description}</p>
            <div className="small muted">
              {breadcrumb.section ? `${SECTION_LABELS[breadcrumb.section.kind] || ''} · ` : ''}
              {lesson.durationMinutes ? `${lesson.durationMinutes} دقيقة` : ''}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 20 }}>
            {prevLesson ? <Link className="btn btn-ghost btn-sm" to={`/lesson/${prevLesson.id}`}>→ الدرس السابق</Link> : <span />}
            {nextLesson ? <Link className="btn btn-ghost btn-sm" to={`/lesson/${nextLesson.id}`}>الدرس التالي ←</Link> : null}
          </div>
        </div>

        <aside>
          <div className="side-card">
            <h3>مذكرة الدرس</h3>
            {lesson.pdf && lesson.pdf.url ? (
              <a className="file-link" href={lesson.pdf.url} target="_blank" rel="noreferrer">
                <span className="file-link-body">
                  <strong>{lesson.pdf.filename || 'مذكرة الدرس'}</strong>
                  <span className="tiny muted">
                    PDF · <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatBytes(lesson.pdf.size)}</span>
                  </span>
                </span>
                <span className="file-link-action">افتح</span>
              </a>
            ) : lesson.pdfUrl ? (
              <a className="file-link" href={lesson.pdfUrl} target="_blank" rel="noreferrer">
                <span className="file-link-body">
                  <strong>تحميل المذكرة PDF</strong>
                  <span className="tiny muted">لينك خارجي</span>
                </span>
                <span className="file-link-action">افتح</span>
              </a>
            ) : (
              <p className="small muted" style={{ margin: 0 }}>المستر لسه مرفعش مذكرة الدرس ده.</p>
            )}
          </div>

          {lesson.resources && lesson.resources.length ? (
            <div className="side-card">
              <h3>مواد إضافية</h3>
              {lesson.resources.map((resource, index) => (
                <a className="file-link" href={resource.url} target="_blank" rel="noreferrer" key={`${resource.url}-${index}`}>
                  <span className="file-link-body">
                    <strong>{resource.label || resource.filename || 'ملف'}</strong>
                    <span className="tiny muted">
                      {resource.type === 'pdf' ? 'PDF' : resource.type === 'image' ? 'صورة' : 'لينك'}
                      {resource.size ? (
                        <>
                          {' · '}
                          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatBytes(resource.size)}</span>
                        </>
                      ) : null}
                    </span>
                  </span>
                  <span className="file-link-action">افتح</span>
                </a>
              ))}
            </div>
          ) : null}

          <div className="side-card">
            <h3>كويز وواجب الدرس</h3>
            {quizzes.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>مفيش كويز على الدرس ده لسه.</p>
            ) : (
              quizzes.map((quiz) => (
                <div className="quiz-row" key={quiz.id} style={{ marginTop: 8 }}>
                  <div className="quiz-main">
                    <strong>{quiz.title}</strong>
                    <span className="meta">
                      <Badge tone={KIND_TONE[quiz.kind]}>{KIND_LABELS[quiz.kind]}</Badge> {quiz.questionCount} سؤال
                      {quiz.myAttempts ? ` · أفضل ${quiz.bestScore}%` : ''}
                    </span>
                  </div>
                  {quiz.hasSolution && quiz.solutionVideoId && quiz.kind !== 'exam' ? (
                    <a
                      className="solution"
                      href={`https://www.youtube.com/watch?v=${quiz.solutionVideoId}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      حل
                    </a>
                  ) : null}
                  <Link className="btn btn-sm" to={`/quiz/${quiz.id}`}>ابدأ</Link>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
