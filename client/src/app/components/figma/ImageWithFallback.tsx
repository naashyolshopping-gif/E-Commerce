import React, { useState, useEffect, useRef } from "react";
import {
  resolveMediaUrl,
  buildResponsiveMediaSrcSet,
  buildOptimizedMediaSrc,
  isCdnMediaUrl,
  toBackendOriginMediaUrl,
  markCdnHostHealthy,
  reportCdnImageFailure,
  subscribeCdnFailover,
  isCdnHostUnreachable,
} from "@/utils/mediaUrl";

const ERROR_IMG_SRC =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODgiIGhlaWdodD0iODgiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgc3Ryb2tlPSIjOTRhM2I4IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBvcGFjaXR5PSIuNTUiIGZpbGw9Im5vbmUiIHN0cm9rZS13aWR0aD0iMy43Ij48cmVjdCB4PSIxNiIgeT0iMTYiIHdpZHRoPSI1NiIgaGVpZ2h0PSI1NiIgcng9IjYiLz48cGF0aCBkPSJtMTYgNTggMTYtMTggMzIgMzIiLz48Y2lyY2xlIGN4PSI1MyIgY3k9IjM1IiByPSI3Ii8+PC9zdmc+Cgo=";

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
  priority?: boolean;
  sizePreset?: "card" | "hero" | "detail";
}

export function ImageWithFallback(props: ImageWithFallbackProps) {
  const {
    src,
    alt,
    style,
    className,
    fallbackSrc,
    sizes,
    priority = false,
    sizePreset = "card",
    onLoad,
    onError,
    ...rest
  } = props;

  const imgRef = useRef<HTMLImageElement | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [didError, setDidError] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const [useOriginFailover, setUseOriginFailover] = useState(() => isCdnHostUnreachable());
  const [disableResponsive, setDisableResponsive] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  // React immediately if another image on the page detects that media.naashyol.com failed DNS
  useEffect(() => {
    return subscribeCdnFailover(() => {
      setUseOriginFailover(true);
      setDidError(false);
      setDisableResponsive(false);
      setRetryCount(0);
    });
  }, []);

  useEffect(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setDidError(false);
    setFallbackFailed(false);
    setUseOriginFailover(isCdnHostUnreachable());
    setDisableResponsive(false);
    setRetryCount(0);
    // Keep cached images immediately visible with zero flash
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [src, fallbackSrc]);

  const rawResolvedSrc = resolveMediaUrl(src);
  const effectiveSrc =
    useOriginFailover && isCdnMediaUrl(rawResolvedSrc)
      ? toBackendOriginMediaUrl(rawResolvedSrc)
      : rawResolvedSrc;

  const resolvedFallbackRaw = fallbackSrc ? resolveMediaUrl(fallbackSrc) : "";
  const resolvedFallback =
    useOriginFailover && isCdnMediaUrl(resolvedFallbackRaw)
      ? toBackendOriginMediaUrl(resolvedFallbackRaw)
      : resolvedFallbackRaw;

  const defaultWidth = sizePreset === "hero" ? 1200 : sizePreset === "detail" ? 768 : 480;
  const optimizedSrc = !disableResponsive
    ? buildOptimizedMediaSrc(effectiveSrc, defaultWidth)
    : effectiveSrc;
  const responsiveSrcSet = !disableResponsive
    ? buildResponsiveMediaSrcSet(effectiveSrc, sizePreset)
    : undefined;

  const handleLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    if (isCdnMediaUrl(event.currentTarget.currentSrc || effectiveSrc)) {
      markCdnHostHealthy();
    }
    setLoaded(true);
    onLoad?.(event);
  };

  const handleError = (event: React.SyntheticEvent<HTMLImageElement>) => {
    event.preventDefault();

    // 1. If media.naashyol.com failed (e.g. ISP DNS ERR_NAME_NOT_RESOLVED), immediately failover to Backend Origin!
    if (!useOriginFailover && isCdnMediaUrl(rawResolvedSrc)) {
      reportCdnImageFailure();
      setUseOriginFailover(true);
      setDisableResponsive(false);
      setRetryCount(0);
      return;
    }

    // 2. Fallback from transformed ?w=...&fmt=webp to the raw image URL on the active host
    if (!disableResponsive && (responsiveSrcSet || optimizedSrc !== effectiveSrc)) {
      setDisableResponsive(true);
      return;
    }

    // 3. Transient retry (up to 2 quick retries) to recover from Render cold-start / network blips
    if (retryCount < 2 && effectiveSrc && !didError) {
      const nextRetry = retryCount + 1;
      retryTimerRef.current = setTimeout(() => {
        setRetryCount(nextRetry);
      }, nextRetry * 700);
      return;
    }

    // 4. Explicit fallbackSrc if supplied, otherwise error placeholder
    if (!didError && resolvedFallback) {
      setDidError(true);
    } else {
      setDidError(true);
      setFallbackFailed(true);
      setLoaded(true);
    }
    onError?.(event);
  };

  const isInvalidSrc = !effectiveSrc || effectiveSrc === "";
  const baseActiveUrl =
    didError || isInvalidSrc
      ? resolvedFallback && !fallbackFailed
        ? resolvedFallback
        : ""
      : optimizedSrc;

  const activeUrl =
    baseActiveUrl && retryCount > 0 && disableResponsive
      ? `${baseActiveUrl}${baseActiveUrl.includes("?") ? "&" : "?"}_r=${retryCount}`
      : baseActiveUrl;

  return !activeUrl ? (
    <div
      className={`inline-block bg-muted text-center align-middle ${className ?? ""}`}
      style={style}
    >
      <div className="flex items-center justify-center w-full h-full">
        <img
          src={ERROR_IMG_SRC}
          alt={alt || "Image"}
          loading="lazy"
          decoding="async"
          {...rest}
          data-original-url={typeof src === "string" ? src : ""}
        />
      </div>
    </div>
  ) : (
    <img
      ref={imgRef}
      loading={priority ? "eager" : rest.loading || "lazy"}
      decoding={priority ? "sync" : rest.decoding || "async"}
      fetchPriority={priority ? "high" : rest.fetchPriority}
      {...rest}
      src={activeUrl}
      srcSet={!didError && retryCount === 0 ? responsiveSrcSet : undefined}
      sizes={
        !didError && responsiveSrcSet
          ? sizes ||
            (sizePreset === "hero"
              ? "100vw"
              : sizePreset === "detail"
              ? "(max-width: 768px) 100vw, 50vw"
              : "(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw")
          : sizes
      }
      alt={alt || ""}
      className={`transition-opacity duration-300 ${
        loaded ? "opacity-100" : "opacity-0 bg-muted/60"
      } ${className ?? ""}`}
      style={style}
      onLoad={handleLoad}
      onError={handleError}
    />
  );
}
