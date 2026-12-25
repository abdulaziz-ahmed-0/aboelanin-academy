import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const ROUTES = [
  [/^\/stages\/?$/, () => import('../pages/Stages')],
  [/^\/grade\//, () => import('../pages/Grade')],
  [/^\/subject\//, () => import('../pages/Subject')],
  [/^\/lesson\//, () => import('../pages/Lesson')],
  [/^\/quiz\//, () => import('../pages/Quiz')],
  [/^\/result\//, () => import('../pages/Result')],
  [/^\/account\/?$/, () => import('../pages/Account')],
  [/^\/parent\//, () => import('../pages/ParentReport')],
  [/^\/about\/?$/, () => import('../pages/About')],
  [/^\/login\/?$/, () => import('../pages/Login')],
  [/^\/register\/?$/, () => import('../pages/Register')],
  [/^\/admin\/?$/, () => import('../pages/admin/Dashboard')],
  [/^\/admin\/lessons\/new/, () => import('../pages/admin/LessonEditor')],
  [/^\/admin\/lessons/, () => import('../pages/admin/Lessons')],
  [/^\/admin\/questions/, () => import('../pages/admin/Questions')],
  [/^\/admin\/quizzes\/[^/]+\/results/, () => import('../pages/admin/QuizResults')],
  [/^\/admin\/quizzes\/new/, () => import('../pages/admin/QuizBuilder')],
  [/^\/admin\/quizzes\/[^/]+/, () => import('../pages/admin/QuizBuilder')],
  [/^\/admin\/quizzes/, () => import('../pages/admin/Quizzes')],
  [/^\/admin\/students/, () => import('../pages/admin/Students')],
];

const warmed = new Set();

export function prefetchPath(pathname) {
  if (!pathname || warmed.has(pathname)) return;
  for (const [pattern, load] of ROUTES) {
    if (pattern.test(pathname)) {
      warmed.add(pathname);
      load().catch(() => {});
      return;
    }
  }
}

function pathOf(anchor) {
  if (!anchor) return '';
  const href = anchor.getAttribute('href');
  if (!href || !href.startsWith('/')) return '';
  return href.split('?')[0];
}

function onPointer(event) {
  const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
  prefetchPath(pathOf(target));
}

/**
 * Warms a route's chunk before the click lands: on hover and focus for a mouse,
 * on pointerdown/touchstart for a finger, and for every link already on screen.
 */
export function attachPrefetch() {
  document.addEventListener('mouseover', onPointer, { passive: true });
  document.addEventListener('focusin', onPointer, { passive: true });
  document.addEventListener('pointerdown', onPointer, { passive: true });
  document.addEventListener('touchstart', onPointer, { passive: true });
}

/** Warms the links visible right now, so a tap never waits for a download. */
export function usePrefetchVisible(ref) {
  const location = useLocation();
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const root = (ref && ref.current) || document.body;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          prefetchPath(pathOf(entry.target));
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '200px' }
    );
    root.querySelectorAll('a[href^="/"]').forEach((anchor) => observer.observe(anchor));
    // links that arrive with data after the first paint get observed too
    const watcher = new MutationObserver(() => {
      root.querySelectorAll('a[href^="/"]').forEach((anchor) => observer.observe(anchor));
    });
    watcher.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      watcher.disconnect();
    };
  }, [location.pathname, ref]);
}
