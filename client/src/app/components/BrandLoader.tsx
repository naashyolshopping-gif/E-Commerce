"use client";

import { useEffect, useRef, useState } from "react";
import { subscribeApiLoading, type ApiLoadingState } from "@/services/api";

interface BrandLoaderProps {
  /** Renders as a fixed full-screen frosted overlay */
  fullScreen?: boolean;
  /** Optional explicit progress 0..100 (when omitted, smoothly tracks real elapsed loading delay) */
  progress?: number;
  /** Optional caption under the filling logo */
  message?: string;
  /** Compact inline height when embedded inside a page section */
  compact?: boolean;
  className?: string;
}

/**
 * Custom NAASHYOL Branded Loader:
 * Displays the original NAASHYOL logo filling smoothly from bottom to top
 * in real time according to the page's loading delay and completion progress.
 */
export function BrandLoader({
  fullScreen = false,
  progress: controlledProgress,
  message,
  compact = false,
  className = "",
}: BrandLoaderProps) {
  const [internalProgress, setInternalProgress] = useState(8);

  // When used standalone (e.g. loading.tsx or page Suspense), smoothly fill bottom-to-top with elapsed delay
  useEffect(() => {
    if (typeof controlledProgress === "number") return;
    const startTime = performance.now();
    let rafId = 0;

    const tick = () => {
      const elapsed = performance.now() - startTime;
      // Smooth asymptotic fill: ~32% at 0.7s, ~58% at 1.6s, ~78% at 3s, up to 94% until content mounts
      const next = Math.min(94, 8 + 86 * (1 - Math.exp(-elapsed / 1900)));
      setInternalProgress(next);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [controlledProgress]);

  const clamped = Math.max(
    0,
    Math.min(100, typeof controlledProgress === "number" ? controlledProgress : internalProgress)
  );
  const rightInsetPercent = 100 - clamped;

  const wrapperClass = fullScreen
    ? "fixed inset-0 z-[10000] flex items-center justify-center bg-white/88 dark:bg-[#0b0f17]/90 backdrop-blur-xl px-6 transition-opacity duration-300"
    : `w-full flex items-center justify-center px-6 ${
        compact ? "min-h-[38vh] py-12" : "min-h-[62vh] py-16"
      }`;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message || "Loading NAASHYOL"}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`${wrapperClass} ${className}`}
      style={fullScreen ? { WebkitBackdropFilter: "blur(20px)" } : undefined}
    >
      <div className="relative flex flex-col items-center justify-center">
        {/* Original NAASHYOL Wordmark Logo — Ghost Base + Left-to-Right Color Fill */}
        <div className="relative inline-block select-none">
          {/* Base unfilled ghost layer */}
          <img
            src="/logo-loader.png"
            alt="NAASHYOL"
            decoding="sync"
            className="h-11 sm:h-14 md:h-16 w-auto object-contain block dark:hidden opacity-15 grayscale"
          />
          <img
            src="/logo-loader-dark.png"
            alt="NAASHYOL"
            decoding="sync"
            className="h-11 sm:h-14 md:h-16 w-auto object-contain hidden dark:block opacity-15 grayscale"
          />

          {/* Progressive left-to-right filled original color logo layer */}
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden"
            style={{
              clipPath: `inset(0 ${rightInsetPercent}% 0 0)`,
              WebkitClipPath: `inset(0 ${rightInsetPercent}% 0 0)`,
              transition: "clip-path 180ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <img
              src="/logo-loader.png"
              alt=""
              decoding="sync"
              className="h-11 sm:h-14 md:h-16 w-auto object-contain block dark:hidden"
            />
            <img
              src="/logo-loader-dark.png"
              alt=""
              decoding="sync"
              className="h-11 sm:h-14 md:h-16 w-auto object-contain hidden dark:block"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Automatically monitors foreground page API fetches across ALL routes.
 * Fast cached pages (< 380ms) never flash; whenever any page is delayed,
 * the original NAASHYOL logo fills smoothly from bottom to top in sync with
 * the actual loading delay & API completion ratio, reaching 100% as content finishes.
 */
export function GlobalDelayedLoader() {
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [progress, setProgress] = useState(0);

  const visibleRef = useRef(false);
  const loadStartRef = useRef<number | null>(null);
  const apiStateRef = useRef<ApiLoadingState>({ pending: 0, completed: 0, total: 0 });
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const clearTimers = () => {
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };

    const startProgressLoop = () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      const tick = () => {
        if (!visibleRef.current || apiStateRef.current.pending === 0) return;
        const start = loadStartRef.current ?? performance.now();
        const elapsed = performance.now() - start;
        const { completed, total } = apiStateRef.current;

        // Combine actual API completion ratio + smooth elapsed-delay curve (capped at 92% until all finish)
        const timeCurve = 88 * (1 - Math.exp(-elapsed / 2000));
        const apiRatio = total > 0 ? (completed / total) * 85 : 0;
        const target = Math.min(92, Math.max(12, timeCurve, apiRatio));

        setProgress((prev) => (target > prev ? target : prev));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    };

    const unsubscribe = subscribeApiLoading((state) => {
      apiStateRef.current = state;

      if (state.pending > 0) {
        if (loadStartRef.current === null) {
          loadStartRef.current = performance.now();
        }
        if (hideTimerRef.current) {
          clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        setFadingOut(false);

        if (!visibleRef.current && !showTimerRef.current) {
          showTimerRef.current = setTimeout(() => {
            showTimerRef.current = null;
            visibleRef.current = true;
            setProgress(14);
            setVisible(true);
            startProgressLoop();

            // Safety cap: never stay locked forever if an endpoint stalls
            safetyTimerRef.current = setTimeout(() => {
              if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
              visibleRef.current = false;
              loadStartRef.current = null;
              setVisible(false);
            }, 18_000);
          }, 380);
        }
      } else {
        loadStartRef.current = null;
        if (showTimerRef.current) {
          clearTimeout(showTimerRef.current);
          showTimerRef.current = null;
        }
        if (safetyTimerRef.current) {
          clearTimeout(safetyTimerRef.current);
          safetyTimerRef.current = null;
        }
        if (rafRef.current) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }

        if (visibleRef.current) {
          // Fill the remaining top of the NAASHYOL logo to 100%, hold briefly, then fade out cleanly
          setProgress(100);
          hideTimerRef.current = setTimeout(() => {
            setFadingOut(true);
            hideTimerRef.current = setTimeout(() => {
              hideTimerRef.current = null;
              visibleRef.current = false;
              setVisible(false);
              setFadingOut(false);
              setProgress(0);
            }, 240);
          }, 220);
        }
      }
    });

    return () => {
      unsubscribe();
      clearTimers();
    };
  }, []);

  if (!visible) return null;

  return (
    <BrandLoader
      fullScreen
      progress={progress}
      className={fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"}
    />
  );
}
