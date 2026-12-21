import { useEffect, useRef } from "react";
import type { PlaybackState } from "./engine/deck";
import { cleanDisplayTitle } from "./displayText";
import { IS_ANDROID_APP } from "./platform";
import type { SearchResult } from "./search";

/** The Android WebView bridge registered by MainActivity.kt. */
interface KishuuAndroidBridge {
  setPlaybackState: (playing: boolean, title: string, artist: string, artworkUrl: string) => void;
}

declare global {
  interface Window {
    KishuuAndroid?: KishuuAndroidBridge;
    /** Called by the Android playback service when a notification or lock-screen button is pressed. */
    __kishuuMediaCommand?: (command: string) => void;
  }
}

interface AndroidMediaOptions {
  track: SearchResult | null | undefined;
  playerState: PlaybackState;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

/**
 * Keeps the Android playback notification and foreground service in step with playback,
 * and routes notification / lock-screen buttons back into the app's own transport controls.
 */
export function useAndroidMedia({
  track,
  playerState,
  onTogglePlayPause,
  onNext,
  onPrevious,
}: AndroidMediaOptions) {
  const active = playerState === "playing" || playerState === "buffering";
  const videoId = track?.videoId ?? "";
  const title = track ? cleanDisplayTitle(track.title) : "";
  const artist = track?.artist ?? "";
  const artworkUrl = track?.thumbnailUrl ?? "";
  const stateRef = useRef(playerState);
  stateRef.current = playerState;

  useEffect(() => {
    if (!IS_ANDROID_APP) return;
    try {
      window.KishuuAndroid?.setPlaybackState(active && Boolean(videoId), title, artist, artworkUrl);
    } catch {
      // The bridge is missing outside the Android app; playback still works.
    }
  }, [active, videoId, title, artist, artworkUrl]);

  useEffect(() => {
    if (!IS_ANDROID_APP) return;
    const handler = (command: string) => {
      switch (command) {
        case "play":
          if (stateRef.current !== "playing" && stateRef.current !== "buffering") onTogglePlayPause();
          break;
        case "pause":
          if (stateRef.current === "playing" || stateRef.current === "buffering") onTogglePlayPause();
          break;
        case "toggle":
          onTogglePlayPause();
          break;
        case "next":
          onNext();
          break;
        case "previous":
          onPrevious();
          break;
      }
    };
    window.__kishuuMediaCommand = handler;
    return () => {
      if (window.__kishuuMediaCommand === handler) delete window.__kishuuMediaCommand;
    };
  }, [onTogglePlayPause, onNext, onPrevious]);
}
