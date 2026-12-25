import { useEffect, useState } from 'react';

/** Full-screen preview for a question photo: Esc closes, arrows move between images. */
export default function Lightbox({ images, index = 0, onClose }) {
  const [current, setCurrent] = useState(index);

  useEffect(() => {
    setCurrent(index);
  }, [index]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') setCurrent((value) => (value + 1) % images.length);
      if (event.key === 'ArrowRight') setCurrent((value) => (value - 1 + images.length) % images.length);
    }
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [images.length, onClose]);

  if (!images || !images.length) return null;

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="صورة السؤال" onClick={onClose}>
      <button type="button" className="lightbox-close" onClick={onClose} aria-label="اقفل الصورة">✕</button>
      <img src={images[current]} alt={`صورة السؤال ${current + 1}`} onClick={(event) => event.stopPropagation()} />
      {images.length > 1 ? (
        <>
          <button
            type="button"
            className="lightbox-nav start"
            aria-label="الصورة السابقة"
            onClick={(event) => {
              event.stopPropagation();
              setCurrent((value) => (value - 1 + images.length) % images.length);
            }}
          >
            ›
          </button>
          <button
            type="button"
            className="lightbox-nav end"
            aria-label="الصورة اللي بعدها"
            onClick={(event) => {
              event.stopPropagation();
              setCurrent((value) => (value + 1) % images.length);
            }}
          >
            ‹
          </button>
          <div className="lightbox-count" dir="ltr">{current + 1} / {images.length}</div>
        </>
      ) : null}
    </div>
  );
}
