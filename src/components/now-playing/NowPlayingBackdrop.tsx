import { memo, useEffect, useState, type CSSProperties } from "react";
import type { ArtworkPalette } from "../../lib/useArtworkPalette";

interface BackdropProps {
  palette: ArtworkPalette | null;
  artworkUrl?: string;
}

/**
 * Album-tinted backdrop.
 *
 * Deliberately cheap to composite: WKWebView drops (paints black) layers once a
 * page exceeds its GPU budget, which a stack of crossfading full-screen layers
 * hits on Retina screens. So there is exactly one gradient layer whose colours
 * animate via registered custom properties (see @property in NowPlaying.css),
 * sitting on a blurred copy of the artwork. On a phone the blurred artwork is
 * the main backdrop and the colour layer is only a soft glow wash over it.
 *
 * When the cover changes, the old blurred cover stays underneath while the new
 * one fades in, so the background changes smoothly.
 */
export const NowPlayingBackdrop = memo(function NowPlayingBackdrop({ palette, artworkUrl }: BackdropProps) {
  const [current, setCurrent] = useState<string | undefined>(artworkUrl);
  const [previous, setPrevious] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (artworkUrl === current) return;
    setPrevious(current);
    setCurrent(artworkUrl);
    const timer = window.setTimeout(() => setPrevious(undefined), 800);
    return () => window.clearTimeout(timer);
  }, [artworkUrl, current]);

  const colours = palette
    ? ({
        "--np-c0": palette.colors[0],
        "--np-c1": palette.colors[1],
        "--np-c2": palette.colors[2],
        "--np-c3": palette.colors[3],
        "--np-base": palette.base,
      } as CSSProperties)
    : undefined;

  return (
    <div className="np-backdrop" aria-hidden="true">
      {previous && (
        <img key={`prev-${previous}`} className="np-backdrop-art np-backdrop-art-prev" src={previous} alt="" decoding="async" />
      )}
      {current && (
        <img key={current} className="np-backdrop-art np-backdrop-art-current" src={current} alt="" decoding="async" />
      )}
      <div className={`np-backdrop-colour ${palette ? "is-ready" : ""}`} style={colours} />
      {/* Nothing style: black with a dot grid (faded in by CSS when data-skin="nothing"). */}
      <div className="np-dotgrid" />
      <div className="np-vignette" />
      <div className="np-grain" />
    </div>
  );
});
