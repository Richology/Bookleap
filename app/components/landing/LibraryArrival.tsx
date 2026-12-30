"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";

const COVER_COUNT = 222;
const MIN_PREPARE_DURATION = 450;
const MAX_PREPARE_DURATION = 6500;
const MAX_TOTAL_DURATION = 8000;
const SPRITE_COLUMNS = 23;
const SPRITE_ROWS = 10;
const desktopDurations = { empty: 700, arriving: 3100, clearing: 2200 };
const mobileDurations = { empty: 0, arriving: 4000, clearing: 1500 };

const coverIndices = Array.from({ length: COVER_COUNT }, (_, index) => index + 1);

function splitEvenly(books: number[], count: number) {
  return Array.from({ length: count }, (_, i) =>
    books.slice(Math.floor(i * books.length / count), Math.floor((i + 1) * books.length / count)),
  );
}

const layouts = {
  desktop: splitEvenly(coverIndices, 10),
  portrait: splitEvenly(coverIndices, 8),
  landscape: splitEvenly(coverIndices, 4),
};

function getLayout() {
  const phone = window.matchMedia("(max-width: 640px), (pointer: coarse) and (max-height: 500px) and (orientation: landscape)");
  if (!phone.matches) return "desktop";
  return window.innerWidth > window.innerHeight ? "landscape" : "portrait";
}

function subscribeLayout(update: () => void) {
  window.addEventListener("resize", update);
  return () => window.removeEventListener("resize", update);
}

function disappearanceDelay(index: number) {
  return Math.round((((index * 71) % COVER_COUNT) / (COVER_COUNT - 1)) * 1540);
}

function appearanceDelay(index: number) {
  return Math.round((((index * 47) % COVER_COUNT) / (COVER_COUNT - 1)) * 1850);
}

type ArrivalPhase = "loading" | "empty" | "arriving" | "clearing" | "complete";

type LibraryArrivalProps = {
  onComplete: (skipped: boolean) => void;
};

export function LibraryArrival({ onComplete }: LibraryArrivalProps) {
  const [phase, setPhase] = useState<ArrivalPhase>("loading");
  const layout = useSyncExternalStore(subscribeLayout, getLayout, () => "desktop" as const);
  const mobile = layout !== "desktop";
  const [paused, setPaused] = useState(false);
  const elapsed = useRef({ phase: "loading" as ArrivalPhase, ms: 0 });
  const [spriteReady, setSpriteReady] = useState(false);
  const completeRef = useRef(false);
  const startedRef = useRef(false);
  const canStartRef = useRef(false);
  const spriteReadyRef = useRef(false);

  const finish = useCallback((skipped: boolean) => {
    if (completeRef.current) return;
    completeRef.current = true;
    setPhase("complete");
    onComplete(skipped);
  }, [onComplete]);

  const skip = useCallback(() => finish(true), [finish]);

  const startArrival = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    setPhase(getLayout() === "desktop" ? "empty" : "arriving");
  }, []);

  useEffect(() => {
    const shouldSkip = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (shouldSkip) {
      const skipTimer = window.setTimeout(skip, 0);
      return () => window.clearTimeout(skipTimer);
    }

    const minimumTimer = window.setTimeout(() => {
      canStartRef.current = true;
      if (spriteReadyRef.current) startArrival();
    }, getLayout() === "desktop" ? MIN_PREPARE_DURATION : 0);
    const maximumTimer = window.setTimeout(() => {
      if (spriteReadyRef.current) {
        startArrival();
      } else {
        skip();
      }
    }, MAX_PREPARE_DURATION);
    const totalTimer = window.setTimeout(() => {
      if (!startedRef.current) skip();
    }, MAX_TOTAL_DURATION);
    const sprite = new window.Image();

    sprite.onload = () => {
      spriteReadyRef.current = true;
      setSpriteReady(true);
      if (canStartRef.current) startArrival();
    };
    sprite.onerror = skip;
    sprite.fetchPriority = "high";
    sprite.src = "/textures/library-wall-sprite-v2.webp";

    return () => {
      window.clearTimeout(minimumTimer);
      window.clearTimeout(maximumTimer);
      window.clearTimeout(totalTimer);
      sprite.onload = null;
      sprite.onerror = null;
    };
  }, [skip, startArrival]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [finish]);

  useEffect(() => {
    if (phase === "loading" || phase === "complete" || paused) return;

    // A hold pauses the current phase without replaying the time already shown.
    if (elapsed.current.phase !== phase) elapsed.current = { phase, ms: 0 };
    const duration = (mobile ? mobileDurations : desktopDurations)[phase];
    const startedAt = performance.now();
    const timer = window.setTimeout(() => {
      if (phase === "clearing") finish(false);
      else setPhase(phase === "empty" ? "arriving" : "clearing");
    }, Math.max(0, duration - elapsed.current.ms));

    return () => {
      window.clearTimeout(timer);
      elapsed.current.ms += performance.now() - startedAt;
    };
  }, [finish, mobile, paused, phase]);

  useEffect(() => {
    if (!paused) return;
    const resume = () => setPaused(false);
    window.addEventListener("blur", resume);
    return () => window.removeEventListener("blur", resume);
  }, [paused]);

  if (phase === "complete") return null;

  return (
    <>
      <link rel="preload" as="image" href="/textures/library-wall-sprite-v2.webp" fetchPriority="high" />
      <section
        className={`library-arrival library-arrival--${phase}${mobile ? " library-arrival--mobile" : ""}`}
        data-layout={layout}
        data-paused={paused || undefined}
        aria-label={phase === "loading" ? "正在准备书架" : "进入首页动画"}
      >
        <div className="library-arrival__halo" aria-hidden="true" />
        <div
          className="library-arrival__wall"
          aria-hidden="true"
          onPointerDown={event => {
            if (!mobile || !event.isPrimary || event.button !== 0 || phase === "loading") return;
            event.currentTarget.setPointerCapture(event.pointerId);
            setPaused(true);
          }}
          onLostPointerCapture={() => setPaused(false)}
        >
          {layouts[layout].map((books, index) => (
            <Shelf key={index} books={books} mobile={mobile} spriteReady={spriteReady} />
          ))}
        </div>
        {mobile && phase !== "loading" && <span className="library-arrival__count">{COVER_COUNT} 本</span>}
        <button type="button" className="library-arrival__skip" onClick={skip}>跳过</button>
      </section>
    </>
  );
}

function Shelf({ books, mobile, spriteReady }: { books: number[]; mobile: boolean; spriteReady: boolean }) {
  return (
    <div className="library-arrival__shelf">
      <div
        className="library-arrival__books"
        style={{ gridTemplateColumns: `repeat(${books.length}, minmax(0, 1fr))` }}
      >
        {/* Keep shelf positions mounted so rotation doesn't replay every entrance. */}
        {books.map((coverIndex, position) => {
          const tilt = ((coverIndex * 13) % 5) - 2;
          const lift = ((coverIndex * 7) % 4) - 1;
          const spriteColumn = (coverIndex - 1) % SPRITE_COLUMNS;
          const spriteRow = Math.floor((coverIndex - 1) / SPRITE_COLUMNS);
          const bookStyle = {
            transform: mobile ? undefined : `translateY(${lift}px) rotate(${tilt * 0.42}deg)`,
            backgroundPosition: `${(spriteColumn / (SPRITE_COLUMNS - 1)) * 100}% ${(spriteRow / (SPRITE_ROWS - 1)) * 100}%`,
            "--library-appear-delay": `${mobile ? 120 + appearanceDelay(coverIndex) * 0.25 : appearanceDelay(coverIndex)}ms`,
            "--library-disappear-delay": `${disappearanceDelay(coverIndex) * (mobile ? 0.62 : 1)}ms`,
          } as CSSProperties;

          return (
            <div
              className={`library-arrival__book${spriteReady ? " library-arrival__book--loaded" : ""}`}
              key={position}
              style={bookStyle}
            />
          );
        })}
      </div>
      <div className="library-arrival__shelf-edge" />
    </div>
  );
}
