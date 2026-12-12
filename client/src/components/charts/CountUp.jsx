// A whole number that counts up to its value once (about 0.6 s). With "reduce motion" on, or for
// anything that is not a number, the final value is shown straight away.
import { useEffect, useState } from 'react';

export default function CountUp({ value }) {
  const animate = Number.isInteger(value) && value > 0
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [shown, setShown] = useState(animate ? 0 : value);

  useEffect(() => {
    if (!animate) { setShown(value); return undefined; }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / 600);
      setShown(Math.round(value * (1 - (1 - progress) ** 3))); // ease-out
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // If the browser pauses animation frames (background tab), still end on the real number.
    const fallback = setTimeout(() => setShown(value), 900);
    return () => { cancelAnimationFrame(frame); clearTimeout(fallback); };
  }, [value, animate]);

  return shown;
}
