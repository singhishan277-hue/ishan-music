import { useEffect, useState } from "react";

/**
 * Cute opening curtain: soft blush pink panels, a glossy pink "K" badge,
 * a rounded Fredoka wordmark, floating sparkles and a bouncy load bar.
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
      <div className="kishuu-intro__blob kishuu-intro__blob--a" />
      <div className="kishuu-intro__blob kishuu-intro__blob--b" />
      <div className="kishuu-intro__content">
        <span className="kishuu-intro__sparkle kishuu-intro__sparkle--a">✦</span>
        <span className="kishuu-intro__sparkle kishuu-intro__sparkle--b">♥</span>
        <span className="kishuu-intro__sparkle kishuu-intro__sparkle--c">✦</span>
        <span className="kishuu-intro__sparkle kishuu-intro__sparkle--d">♡</span>
        <span className="kishuu-intro__badge">
          <img src="/favicon.svg" alt="" draggable={false} />
        </span>
        <span className="kishuu-intro__word">Kishuu</span>
        <span className="kishuu-intro__meta">your music, every mood</span>
        <span className="kishuu-intro__bar">
          <span className="kishuu-intro__bar-fill" />
        </span>
      </div>
    </div>
  );
}
