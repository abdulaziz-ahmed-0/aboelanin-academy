import { useEffect, useRef } from 'react';

/**
 * A short confetti burst for a perfect score.
 *
 * One canvas, no dependency, fires once and removes itself. It stays out of the
 * way: fixed, pointer-events none, aria-hidden, and nothing at all when the
 * visitor asked for reduced motion.
 */
export default function Confetti({ pieces = 90, duration = 2600 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext('2d');
    if (!context) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const ratio = window.devicePixelRatio || 1;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const colors = ['#1f6f8b', '#d9a24a', '#2f7d4f', '#b23a48', '#4fa8c7'];
    const parts = Array.from({ length: pieces }).map(() => ({
      x: width / 2 + (Math.random() - 0.5) * width * 0.4,
      y: height * 0.3 + (Math.random() - 0.5) * 50,
      vx: (Math.random() - 0.5) * 7,
      vy: -Math.random() * 9 - 3,
      size: 5 + Math.random() * 6,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    const started = performance.now();
    let frame = 0;
    const tick = (now) => {
      const elapsed = now - started;
      context.clearRect(0, 0, width, height);
      const fade = Math.max(0, 1 - elapsed / duration);
      for (const part of parts) {
        part.vy += 0.22;
        part.vx *= 0.995;
        part.x += part.vx;
        part.y += part.vy;
        part.rotation += part.spin;
        context.save();
        context.globalAlpha = fade;
        context.translate(part.x, part.y);
        context.rotate(part.rotation);
        context.fillStyle = part.color;
        context.fillRect(-part.size / 2, -part.size / 4, part.size, part.size / 2);
        context.restore();
      }
      if (elapsed < duration) {
        frame = requestAnimationFrame(tick);
      } else {
        context.clearRect(0, 0, width, height);
      }
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, [pieces, duration]);

  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />;
}
