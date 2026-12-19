import { useEffect, useState } from "react";

/**
 * Cinematic opening curtain, copied from the Kishuu portfolio intro:
 * two crimson panels, a big Anton wordmark, a thin load bar and a mono line.
 * Shows once per app load. It never blocks clicks, and it skips itself when
 * the system asks for reduced motion.
 */
export default function KishuuIntro() {
  const [done, setDone] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDone(true);
      return;
    }
    const timer = window.setTimeout(() => setDone(true), 2350);
    return () => window.clearTimeout(timer);
  }, []);

  if (done) return null;

  return (
    <div className="kishuu-intro" aria-hidden="true">
      <div className="kishuu-intro__panel kishuu-intro__panel--l" />
      <div className="kishuu-intro__panel kishuu-intro__panel--r" />
      <div className="kishuu-intro__content">
        <span className="kishuu-intro__word">Kishuu</span>
        <span className="kishuu-intro__bar" />
        <span className="kishuu-intro__meta">Multidisciplinary creator — India</span>
      </div>
    </div>
  );
}
