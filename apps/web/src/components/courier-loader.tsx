"use client";
import { useEffect, useRef } from "react";
import styles from "./courier-loader.module.css";

function idle() {}
export function CourierLoader({
  ar,
  loaded = false,
  onFinish = idle,
}: {
  ar: boolean;
  loaded?: boolean;
  onFinish?: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  useEffect(() => {
    const el = track.current!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    const from = progress.current;
    let frame: number;
    // Requests don't report a total byte count. Reserve the final stretch for success.
    function move(now: number) {
      const elapsed = Math.max(0, now - start);
      const t = Math.min(1, elapsed / 260);
      const p = loaded
        ? from + (1 - from) * (1 - (1 - t) ** 2)
        : (0.93 * elapsed) / (elapsed + 1250);
      progress.current = p;
      el.style.setProperty("--distance", p * 100 + "%");
      if (loaded && t === 1) frame = requestAnimationFrame(onFinish);
      else frame = requestAnimationFrame(move);
    }
    if (reduced.matches || document.hidden) {
      if (loaded) onFinish();
      return;
    }
    frame = requestAnimationFrame(move);
    const fallback = loaded ? window.setTimeout(onFinish, 450) : undefined;
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fallback);
    };
  }, [loaded, onFinish]);
  return (
    <div role="status" className={styles.loader} dir={ar ? "rtl" : "ltr"}>
      <div aria-hidden="true" className={styles.track} ref={track}>
        <div className={styles.route} />
        <svg
          className={styles.bike}
          viewBox="0 0 108 80"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 38h12M7 46h6M1 54h12" stroke="#58ae94" strokeWidth="3" />
          {[29, 84].map((x) => (
            <g key={x}>
              <circle cx={x} cy="65" r="13" fill="#153c3b" />
              <circle cx={x} cy="65" r="8" fill="#def1e8" />
              <path
                className={styles.spokes}
                d={`M${x - 6} 65h12m-6 -6v12`}
                stroke="#54877c"
                strokeWidth="3"
              />
            </g>
          ))}
          <path
            d="M29 65h33l15-23 7 23M76 43l-4-9h-7"
            stroke="#143d37"
            strokeWidth="5"
          />
          <path
            d="M16 58q3-16 21-16h17l6 14 10-18 9 3-12 22H42Q35 49 16 58Z"
            fill="#00966c"
          />
          <path d="M72 53q11-12 23-2" stroke="#00966c" strokeWidth="5" />
          <path d="M79 37l6-1v8l-6-1Z" fill="#ffbc42" />
          <path d="M28 43h24" stroke="#143d37" strokeWidth="6" />
          <rect x="13" y="22" width="24" height="20" rx="4" fill="#ffaf33" />
          <path d="M13 29h24" stroke="#c96e12" strokeWidth="2" />
          <path d="M25 25v8" stroke="white" strokeWidth="4" />
          <g className={styles.rider}>
            <path d="M44 39l15 3-5 13h7" stroke="#1c404a" strokeWidth="8" />
            <path d="M39 37q0-13 11-19l10 7-9 14Z" fill="#00674d" />
            <path d="M52 25l8 9 10-1" stroke="#ffb37f" strokeWidth="6" />
            <path d="M51 25l6 7" stroke="#00ae7c" strokeWidth="8" />
            <circle cx="57" cy="15" r="9" fill="#ffba86" />
            <path d="M46 18A12 12 0 0 1 69 12H56l-2 9Z" fill="#ffab26" />
            <path d="M58 13h11l-3 5h-7Z" fill="#163f40" />
          </g>
        </svg>
      </div>
      <span>{ar ? "جارٍ التحميل…" : "Loading…"}</span>
    </div>
  );
}
