"use client";

import { useEffect, useState } from "react";
import { resolveFullBleedMediaUrl } from "@/lib/r2";
import { useSiteBackgroundCoexist } from "./SiteBackgroundContext";

export function mediaUrl(input?: string | null) {
  return resolveFullBleedMediaUrl(input);
}

function isVideoUrl(url: string) {
  const decoded = decodeURIComponent(url);
  try {
    const parsed = new URL(decoded, "https://brightline.local");
    const key = parsed.searchParams.get("key") ?? "";
    return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(key || parsed.pathname);
  } catch {
    return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(decoded);
  }
}

const mediaStyle =
  "h-full w-full object-cover will-change-[opacity] transform-gpu [backface-visibility:hidden] transition-opacity duration-1000 ease-out motion-reduce:transition-none";
const targetOpacity = "opacity-70";

type Props = {
  media?: string | null;
  poster?: string | null;
  className?: string;
  /** Visual strength of the media (default: visible through a light scrim). */
  mediaOpacityClass?: string;
  /** Dark base under media before load. */
  darkBaseClassName?: string;
  /**
   * When true, keep this page’s own background media even if a site-wide
   * background video is Live (default: inherit / suppress when site video is on).
   */
  forceLocalBackground?: boolean;
};

/**
 * Full-viewport page backdrop.
 *
 * Soft client navigations used to leave still images stuck at opacity-0: a cached
 * image can finish loading before/around the effect that resets `ready`, so
 * `onLoad` never sticks and the backdrop stays invisible until a hard refresh.
 * Stills now render at full target opacity immediately (no onLoad gate).
 */
export default function PageBackground({
  media,
  poster,
  className = "",
  mediaOpacityClass = targetOpacity,
  darkBaseClassName = "bg-[var(--color-bg)]",
  forceLocalBackground = false,
}: Props) {
  const coexist = useSiteBackgroundCoexist();
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const suppressMedia = !forceLocalBackground && coexist.suppressPageMedia;
  const src = suppressMedia ? "" : mediaUrl(media);
  const posterUrl = suppressMedia ? undefined : mediaUrl(poster) || undefined;
  const wantsVideo = Boolean(src) && isVideoUrl(src);
  const isVideo = wantsVideo && !videoFailed;
  const stillSrc =
    (!wantsVideo && src) || posterUrl || (videoFailed ? posterUrl : undefined) || "";

  useEffect(() => {
    setVideoFailed(false);
    setVideoReady(false);
  }, [src, posterUrl]);

  // When site Live video wins, do not paint an opaque layer over it.
  if (suppressMedia) return null;

  if (!src) {
    return (
      <div
        className={`pointer-events-none fixed inset-0 z-[1] overflow-hidden ${className}`}
        aria-hidden
      >
        <div className={`absolute inset-0 ${darkBaseClassName}`} />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_15%,rgba(255,255,255,0.1),transparent_28%),linear-gradient(180deg,rgba(7,9,11,0.35),rgba(7,9,11,0.72))]" />
      </div>
    );
  }

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[1] overflow-hidden ${className}`}
      aria-hidden
      data-page-background={src}
    >
      <div className={`absolute inset-0 ${darkBaseClassName}`} />

      {/* Still / poster: always visible. Never gate on onLoad (soft-nav cache race). */}
      {stillSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`still-${stillSrc}`}
          src={stillSrc}
          alt=""
          draggable={false}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className={`${mediaStyle} ${
            isVideo && videoReady ? "opacity-0" : mediaOpacityClass
          }`}
        />
      ) : null}

      {isVideo ? (
        <video
          key={src}
          src={src}
          poster={posterUrl}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onLoadedData={(e) => {
            e.currentTarget.muted = true;
            e.currentTarget.volume = 0;
            setVideoReady(true);
          }}
          onError={() => {
            setVideoFailed(true);
            setVideoReady(false);
          }}
          className={`${mediaStyle} ${videoReady ? mediaOpacityClass : "opacity-0"}`}
        />
      ) : null}

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_15%,rgba(255,255,255,0.1),transparent_28%),linear-gradient(180deg,rgba(7,9,11,0.22),rgba(7,9,11,0.52))]" />
    </div>
  );
}
