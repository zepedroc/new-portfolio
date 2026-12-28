'use client';

import { useRef, useState } from 'react';

interface FootageProps {
  src: string;
  /** The still shown until the clip is played. */
  poster: string;
  /** What the clip shows, for the name of its button: 'skydiving'. */
  of: string;
}

/**
 * A short clip with no sound, in greys until it is played. It plays when pressed and stops when
 * pressed again: nothing moves that the visitor did not ask to see, and the clip is not fetched
 * before then.
 */
export function Footage({ src, poster, of }: FootageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    // The clip is told where its file is only now. Until then it must have no address at all:
    // the photograph of a turning page waits for every clip that has one to load, and a clip
    // nobody has played never would (see `snapshotElement`).
    if (!video.getAttribute('src')) video.src = src;
    // A clip that cannot play stays on its still.
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  };

  return (
    <button
      type="button"
      className="footage"
      data-playing={playing ? 'true' : undefined}
      onClick={toggle}
      aria-label={`${playing ? 'Pause' : 'Play'} the ${of} footage`}
    >
      {/* The still lies under the clip, which covers it once it has a frame to show. It is also
          what the photograph of a turning page has in the clip's place: see `noteClipFrames`. */}
      <img src={poster} alt="" data-clip-still="" />
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        preload="none"
        // A clip that failed to load forgets its address, so that the next press asks for it again.
        onError={(event) => event.currentTarget.removeAttribute('src')}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <span className="footage-state" aria-hidden="true">
        {playing ? 'Pause' : 'Play'}
      </span>
    </button>
  );
}
