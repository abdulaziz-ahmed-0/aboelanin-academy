import { useState } from 'react';
import Lightbox from './Lightbox';

/**
 * The photos of a question, above its choices. Clicking one opens it full screen.
 */
export default function QuestionImages({ images, size = 'md' }) {
  const [open, setOpen] = useState(-1);
  if (!images || !images.length) return null;

  return (
    <>
      <div className={`q-images ${size}`}>
        {images.map((src, index) => (
          <button
            type="button"
            className="q-image"
            key={`${src}-${index}`}
            onClick={() => setOpen(index)}
            aria-label={`كبّر صورة السؤال ${index + 1}`}
          >
            <img src={src} alt={`صورة السؤال ${index + 1}`} loading="lazy" />
            <span className="q-image-zoom" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
                <path d="M11 8v6M8 11h6" />
              </svg>
              كبّر
            </span>
          </button>
        ))}
      </div>
      {open >= 0 ? <Lightbox images={images} index={open} onClose={() => setOpen(-1)} /> : null}
    </>
  );
}
