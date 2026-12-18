import { useEffect, useState } from "react";

/**
 * Cinematic opening curtain, copied from the Ishan portfolio intro:
 * two crimson panels, a big Anton wordmark, a thin load bar and a mono line.
 * Shows once per app load. It never blocks clicks, and it skips itself when
 * the system asks for reduced motion.
 */
export default function IshanIntro() {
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
    <div className="ishan-intro" aria-hidden="true">
      <div className="ishan-intro__panel ishan-intro__panel--l" />
      <div className="ishan-intro__panel ishan-intro__panel--r" />
      <div className="ishan-intro__content">
        <span className="ishan-intro__word">Ishan</span>
        <span className="ishan-intro__bar" />
        <span className="ishan-intro__meta">Multidisciplinary creator — India</span>
      </div>
    </div>
  );
}
