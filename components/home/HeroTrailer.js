import { useEffect, useRef, useState, memo } from "react";
import { getYoutubeEmbedUrl } from "@/lib/trailers";

const PLAYBACK_TIMEOUT_MS = 18000;
const INITIAL_REVEAL_MS = 1000;
let apiPromise;

function loadYoutubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try { previous?.(); } finally { resolve(window.YT); }
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => reject(new Error("YouTube API unavailable"));
      document.head.appendChild(script);
    }).catch((error) => {
      apiPromise = undefined;
      throw error;
    });
  }
  return apiPromise;
}

export default memo(function HeroTrailer({
  slideIdx, videoKey, isCurrent, isCarouselPlaying, isMuted,
  hasInteracted, onPlaying, onError,
}) {
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const readyRef = useRef(false);
  const failedRef = useRef(false);
  const visibleRef = useRef(false);
  const startedRef = useRef(false);
  const revealTimerRef = useRef(null);
  const mutedRetryRef = useRef(false);
  const [videoVisible, setVideoVisible] = useState(false);
  const options = useRef({ isCurrent, isCarouselPlaying, isMuted, hasInteracted, onPlaying, onError, slideIdx });

  useEffect(() => {
    options.current = { isCurrent, isCarouselPlaying, isMuted, hasInteracted, onPlaying, onError, slideIdx };
  }, [isCurrent, isCarouselPlaying, isMuted, hasInteracted, onPlaying, onError, slideIdx]);

  function syncPlayer(player, settings) {
    if (settings.isCurrent && settings.isCarouselPlaying) {
      if (settings.isMuted || !settings.hasInteracted) player.mute();
      else { player.unMute(); player.setVolume(100); }
      player.playVideo();
    } else {
      player.mute();
      player.pauseVideo();
    }
  }

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let player;
    readyRef.current = false;
    failedRef.current = false;
    visibleRef.current = false;
    startedRef.current = false;
    mutedRetryRef.current = false;

    function cancelReveal() {
      if (revealTimerRef.current !== null) {
        clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    }

    function fail() {
      if (cancelled || failedRef.current) return;
      failedRef.current = true;
      cancelReveal();
      visibleRef.current = false;
      setVideoVisible(false);
      options.current.onError?.(options.current.slideIdx, videoKey);
    }

    // The API owns this iframe; React owns only the empty container.
    loadYoutubeApi().then((YT) => {
      if (cancelled || failedRef.current) return;
      const iframe = document.createElement("iframe");
      const url = new URL(getYoutubeEmbedUrl(videoKey, window.location.origin, true));
      url.searchParams.set("autoplay", "0");
      iframe.src = url.toString();
      iframe.title = "Movie trailer";
      iframe.className = "hero-trailer-iframe";
      iframe.allow = "autoplay; encrypted-media; picture-in-picture";
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.tabIndex = -1;
      iframe.setAttribute("aria-hidden", "true");
      host.appendChild(iframe);
      player = new YT.Player(iframe, {
        events: {
          onReady: ({ target }) => {
            if (cancelled || failedRef.current) return;
            readyRef.current = true;
            playerRef.current = target;
            syncPlayer(target, options.current);
          },
          onStateChange: ({ data, target }) => {
            if (cancelled || failedRef.current) return;
            if (data !== 1) {
              // A transient buffer must never mark a trailer unavailable or
              // restart its carousel timer. Delay the initial reveal only.
              cancelReveal();
              if ((data === 0 || data === 2) && visibleRef.current) {
                visibleRef.current = false;
                setVideoVisible(false);
              }
              return;
            }
            if (!options.current.isCurrent || !options.current.isCarouselPlaying) {
              target.pauseVideo();
              return;
            }
            if (!startedRef.current) {
              startedRef.current = true;
              options.current.onPlaying?.(options.current.slideIdx, videoKey);
            }
            if (!visibleRef.current && revealTimerRef.current === null) {
              // Leave the movie backdrop in place briefly while the initial
              // native player UI settles, then fade into actual video.
              revealTimerRef.current = setTimeout(() => {
                revealTimerRef.current = null;
                if (cancelled || failedRef.current || !options.current.isCurrent ||
                    !options.current.isCarouselPlaying || target.getPlayerState() !== 1) return;
                visibleRef.current = true;
                setVideoVisible(true);
              }, INITIAL_REVEAL_MS);
            }
          },
          onError: fail,
          onAutoplayBlocked: ({ target }) => {
            if (cancelled || failedRef.current || !options.current.isCurrent ||
                !options.current.isCarouselPlaying || mutedRetryRef.current) return;
            // Browser autoplay policy can temporarily block unmuted startup.
            // Retry muted and allow the startup timeout to decide fallback.
            mutedRetryRef.current = true;
            target.mute();
            target.playVideo();
          },
        },
      });
    }).catch(fail);

    return () => {
      cancelled = true;
      cancelReveal();
      readyRef.current = false;
      playerRef.current = null;
      player?.destroy();
      host.replaceChildren();
    };
  }, [videoKey]);

  useEffect(() => {
    if (!isCurrent || !isCarouselPlaying) {
      if (revealTimerRef.current !== null) {
        clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
      visibleRef.current = false;
      if (!isCurrent) {
        startedRef.current = false;
        mutedRetryRef.current = false;
      }
      // Only a user pause or changing slides hides the playing trailer.
      setVideoVisible(false);
    }
    if (readyRef.current && playerRef.current && !failedRef.current) {
      syncPlayer(playerRef.current, options.current);
    }
  }, [isCurrent, isCarouselPlaying, isMuted, hasInteracted]);

  useEffect(() => {
    if (!isCurrent || !isCarouselPlaying || videoVisible || failedRef.current) return;
    const timer = setTimeout(() => {
      if (startedRef.current || failedRef.current) return;
      failedRef.current = true;
      onError?.(slideIdx, videoKey);
    }, PLAYBACK_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isCurrent, isCarouselPlaying, videoVisible, slideIdx, videoKey, onError]);

  return (
    <div
      ref={hostRef}
      data-hero-trailer={videoKey}
      className="absolute inset-0 overflow-hidden pointer-events-none"
      style={{
        opacity: isCurrent && isCarouselPlaying && videoVisible ? 1 : 0,
        transition: isCurrent && isCarouselPlaying && videoVisible ? "opacity 800ms ease-in-out" : "none",
      }}
    />
  );
});
