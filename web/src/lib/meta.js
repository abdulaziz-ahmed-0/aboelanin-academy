import { useEffect } from 'react';

const BRAND = 'أبوالعنين أكاديمي';

function setMeta(selector, attr, value) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    const prop = selector.match(/\[(name|property)="([^"]+)"\]/);
    if (prop) el.setAttribute(prop[1], prop[2]);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

/**
 * Sets the document title, the meta description and the social preview tags for a route.
 * Every page passes its own title so a shared link and a browser tab both say something useful.
 */
export function usePageMeta(title, description) {
  useEffect(() => {
    const full = title ? `${title} — ${BRAND}` : `${BRAND} — منصة العلوم`;
    document.title = full;
    const desc = description || 'منصة العلوم للأستاذ محمد أبوالعنين: شرح، مذكرات، واختبارات تفاعلية لطلاب الإعدادي والثانوي.';
    setMeta('meta[name="description"]', 'content', desc);
    setMeta('meta[property="og:title"]', 'content', full);
    setMeta('meta[property="og:description"]', 'content', desc);
    setMeta('meta[name="twitter:title"]', 'content', full);
    setMeta('meta[name="twitter:description"]', 'content', desc);
  }, [title, description]);
}

export default usePageMeta;
