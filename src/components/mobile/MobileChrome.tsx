import { memo } from "react";
import { History, Home, Library, Loader2, Pause, Play, Search, Settings, SkipForward } from "lucide-react";
import type { PlaybackState } from "../../lib/engine/deck";
import { cleanDisplayTitle } from "../../lib/displayText";
import type { SearchResult } from "../../lib/search";
import type { NavTab } from "../../views/types";

/** Compact top bar for phones: brand mark and the Settings button. Hidden on desktop. */
export function MobileTopBar({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <header className="mobile-topbar">
      <span className="mobile-topbar-brand">
        <span className="brand-dot-logo">
          <img src="/favicon.svg" alt="" draggable={false} />
        </span>
        <span className="brand-title">Kishuu Music</span>
      </span>
      <button type="button" className="mobile-topbar-btn" onClick={onOpenSettings} aria-label="Settings">
        <Settings size={20} strokeWidth={2} />
      </button>
    </header>
  );
}

interface MobileDockProps {
  activeNav: NavTab;
  hasSearchQuery: boolean;
  onNavigate: (tab: NavTab) => void;
  track: SearchResult | null;
  playerState: PlaybackState;
  isPlayerReady: boolean;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onOpenNowPlaying: () => void;
}

/** Bottom navigation and a small player bar for phones. Hidden on desktop. */
export const MobileDock = memo(function MobileDock({
  activeNav,
  hasSearchQuery,
  onNavigate,
  track,
  playerState,
  isPlayerReady,
  onTogglePlayPause,
  onNext,
  onOpenNowPlaying,
}: MobileDockProps) {
  const busy = playerState === "buffering" || !isPlayerReady;
  const playing = playerState === "playing";

  const tab = (label: string, icon: typeof Home, target: NavTab, active: boolean) => {
    const Icon = icon;
    return (
      <button
        type="button"
        className={`mobile-tab ${active ? "is-active" : ""}`}
        onClick={() => onNavigate(target)}
        aria-current={active ? "page" : undefined}
      >
        <Icon size={21} strokeWidth={active ? 2.3 : 1.9} />
        <span>{label}</span>
      </button>
    );
  };

  return (
    <div className="mobile-dock">
      {track && (
        <div className="mobile-player-bar" role="region" aria-label="Now playing">
          <button
            type="button"
            className="mobile-player-info"
            onClick={onOpenNowPlaying}
            aria-label="Open Now Playing"
          >
            <span className="mobile-player-art">
              {track.thumbnailUrl ? (
                <img src={track.thumbnailUrl} alt="" draggable={false} decoding="async" />
              ) : null}
            </span>
            <span className="mobile-player-text">
              <span className="mobile-player-title">{cleanDisplayTitle(track.title)}</span>
              <span className="mobile-player-artist">{track.artist}</span>
            </span>
          </button>
          <button
            type="button"
            className="mobile-player-btn play"
            onClick={onTogglePlayPause}
            disabled={busy}
            aria-label={playing ? "Pause" : "Play"}
          >
            {busy ? (
              <Loader2 size={20} className="spin-icon" />
            ) : playing ? (
              <Pause size={20} fill="currentColor" strokeWidth={0} />
            ) : (
              <Play size={20} fill="currentColor" strokeWidth={0} />
            )}
          </button>
          <button
            type="button"
            className="mobile-player-btn"
            onClick={onNext}
            disabled={!isPlayerReady}
            aria-label="Next song"
          >
            <SkipForward size={20} fill="currentColor" strokeWidth={0} />
          </button>
        </div>
      )}
      <nav className="mobile-tabs" aria-label="Main navigation">
        {tab("Home", Home, "home", activeNav === "home" && !hasSearchQuery)}
        {tab("Search", Search, "search", activeNav === "search" || hasSearchQuery)}
        {tab("Playlists", Library, "library", activeNav === "library")}
        {tab("History", History, "history", activeNav === "history")}
      </nav>
    </div>
  );
});
