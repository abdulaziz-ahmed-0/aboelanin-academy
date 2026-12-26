import { Suspense, lazy, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Header from './components/Header';
import Toaster from './components/Toaster';
import { ConfirmProvider } from './components/ConfirmDialog';
import Footer from './components/Footer';
import {
  SkeletonAccount,
  SkeletonCards,
  SkeletonForm,
  SkeletonLesson,
  SkeletonQuiz,
  SkeletonResult,
  SkeletonRoute,
  SkeletonRows,
  SkeletonSubject,
} from './components/Skeleton';
import { useAuth } from './context/AuthContext';
import { usePrefetchVisible } from './lib/prefetch';

const Home = lazy(() => import('./pages/Home'));
const Grade = lazy(() => import('./pages/Grade'));
const Subject = lazy(() => import('./pages/Subject'));
const Lesson = lazy(() => import('./pages/Lesson'));
const Quiz = lazy(() => import('./pages/Quiz'));
const Result = lazy(() => import('./pages/Result'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const ChangePassword = lazy(() => import('./pages/ChangePassword'));
const Account = lazy(() => import('./pages/Account'));
const ParentReport = lazy(() => import('./pages/ParentReport'));
const About = lazy(() => import('./pages/About'));
const Stages = lazy(() => import('./pages/Stages'));
const NotFound = lazy(() => import('./pages/NotFound'));
const AdminLayout = lazy(() => import('./components/AdminLayout'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminLessons = lazy(() => import('./pages/admin/Lessons'));
const LessonEditor = lazy(() => import('./pages/admin/LessonEditor'));
const AdminQuestions = lazy(() => import('./pages/admin/Questions'));
const AdminQuizzes = lazy(() => import('./pages/admin/Quizzes'));
const QuizBuilder = lazy(() => import('./pages/admin/QuizBuilder'));
const AdminQuizResults = lazy(() => import('./pages/admin/QuizResults'));
const AdminStudents = lazy(() => import('./pages/admin/Students'));
const AdminReview = lazy(() => import('./pages/admin/Review'));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/**
 * In-app navigation runs inside a transition: the page you are on stays on screen until
 * the next one can render, so a click never flashes a skeleton. The thin bar is the only
 * feedback while the chunk or the data is on its way.
 */
function useRouteTransition() {
  const navigate = useNavigate();
  const location = useLocation();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setPending(false);
  }, [location.key]);

  useEffect(() => {
    function onClick(event) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const href = anchor.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return;
      if (href === location.pathname + location.search) return;
      event.preventDefault();
      setPending(true);
      startTransition(() => navigate(href));
    }
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate, location]);

  return pending;
}

function NavProgress({ active }) {
  return <div className={`nav-progress${active ? ' is-on' : ''}`} aria-hidden="true" />;
}

function RequireAdmin({ children }) {
  const { user, ready, isAdmin } = useAuth();
  if (!ready) return <SkeletonRoute />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) {
    return (
      <div className="container page">
        <div className="empty">
          <h1>الصفحة دي للمستر</h1>
          <p>حسابك حساب طالب، ولوحة التحكم محتاجة حساب المستر.</p>
          <Link className="btn" to="/">رجوع للرئيسية</Link>
        </div>
      </div>
    );
  }
  return children;
}

function RequireAuth({ children, allowTemporary = false }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <SkeletonRoute />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  // a temporary password only opens the change screen until it is replaced
  if (user.mustChangePassword && !allowTemporary) return <Navigate to="/change-password" replace />;
  return children;
}

/**
 * The fallback shown while a route's code and data load.
 *
 * Each route gets a skeleton shaped like the page that is coming, inside the same
 * container and grid, so the swap does not move anything. The thin top bar and the
 * prefetch stay: together they make this flash briefly instead of sitting there.
 */
function RouteSkeleton() {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, '') || '/';
  let node;
  if (path === '/stages' || path.startsWith('/grade/')) node = <SkeletonCards count={6} />;
  else if (path.startsWith('/subject/')) node = <SkeletonSubject />;
  else if (path.startsWith('/lesson/')) node = <SkeletonLesson />;
  else if (path.startsWith('/quiz/')) node = <SkeletonQuiz />;
  else if (path.startsWith('/result/')) node = <SkeletonResult />;
  else if (path === '/account') node = <SkeletonAccount />;
  else if (path === '/login' || path === '/register' || path === '/forgot-password' || path === '/reset-password' || path === '/change-password') node = <SkeletonForm />;
  else if (/^\/admin\/quizzes\/[^/]+\/results$/.test(path)) node = <SkeletonRows count={8} />;
  else if (/^\/admin\/(lessons|quizzes)\/[^/]+$/.test(path) || path === '/admin/lessons/new' || path === '/admin/quizzes/new') node = <SkeletonForm />;
  else if (path === '/admin' || path.startsWith('/admin/')) node = <SkeletonRows count={8} />;
  else node = <SkeletonRoute />;
  const framed = node.type === SkeletonAccount || node.type === SkeletonForm || node.type === SkeletonRoute;
  return framed ? node : <div className="container page" aria-busy="true">{node}</div>;
}

export default function App() {
  const pending = useRouteTransition();
  const mainRef = useRef(null);
  usePrefetchVisible(mainRef);

  return (
    <ConfirmProvider>
      <div className="app">
        <NavProgress active={pending} />
        <Toaster />
        <ScrollTop />
        <Header />
        <main ref={mainRef}>
          <Suspense fallback={<RouteSkeleton />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/stages" element={<Stages />} />
              <Route path="/grade/:slug" element={<Grade />} />
              <Route path="/subject/:slug" element={<Subject />} />
              <Route path="/lesson/:id" element={<Lesson />} />
              {/* open to guests: the free trial exam runs without an account, and the
                  quiz page itself asks for one when the paper is not free */}
              <Route path="/quiz/:id" element={<Quiz />} />
              <Route path="/result/:attemptId" element={<Result />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route
                path="/change-password"
                element={
                  <RequireAuth allowTemporary>
                    <ChangePassword />
                  </RequireAuth>
                }
              />
              <Route
                path="/account"
                element={
                  <RequireAuth>
                    <Account />
                  </RequireAuth>
                }
              />
              <Route path="/parent/:token" element={<ParentReport />} />
              <Route path="/about" element={<About />} />
              <Route
                path="/admin"
                element={
                  <RequireAdmin>
                    <AdminLayout />
                  </RequireAdmin>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="lessons" element={<AdminLessons />} />
                <Route path="lessons/new" element={<LessonEditor />} />
                <Route path="lessons/:id" element={<LessonEditor />} />
                <Route path="questions" element={<AdminQuestions />} />
                <Route path="quizzes" element={<AdminQuizzes />} />
                <Route path="quizzes/new" element={<QuizBuilder />} />
                <Route path="quizzes/:id" element={<QuizBuilder />} />
                <Route path="quizzes/:id/results" element={<AdminQuizResults />} />
                <Route path="review" element={<AdminReview />} />
                <Route path="students" element={<AdminStudents />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
    </ConfirmProvider>
  );
}
