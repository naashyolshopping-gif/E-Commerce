import React, { useState, useEffect } from "react";
import { resolveMediaUrl, buildResponsiveMediaSrcSet } from "@/utils/mediaUrl";

const ERROR_IMG_SRC =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODgiIGhlaWdodD0iODgiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgc3Ryb2tlPSIjOTRhM2I4IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBvcGFjaXR5PSIuNTUiIGZpbGw9Im5vbmUiIHN0cm9rZS13aWR0aD0iMy43Ij48cmVjdCB4PSIxNiIgeT0iMTYiIHdpZHRoPSI1NiIgaGVpZ2h0PSI1NiIgcng9IjYiLz48cGF0aCBkPSJtMTYgNTggMTYtMTggMzIgMzIiLz48Y2lyY2xlIGN4PSI1MyIgY3k9IjM1IiByPSI3Ii8+PC9zdmc+Cgo=";

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
}

export function ImageWithFallback(props: ImageWithFallbackProps) {
  const { src, alt, style, className, fallbackSrc, sizes, ...rest } = props;
  const [didError, setDidError] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const [disableResponsive, setDisableResponsive] = useState(false);

  useEffect(() => {
    setDidError(false);
    setFallbackFailed(false);
    setDisableResponsive(false);
  }, [src, fallbackSrc]);

  const effectiveSrc = resolveMediaUrl(src);
  const resolvedFallback = fallbackSrc ? resolveMediaUrl(fallbackSrc) : "";
  const responsiveSrcSet = !disableResponsive
    ? buildResponsiveMediaSrcSet(effectiveSrc)
    : undefined;

  const handleError = (event: React.SyntheticEvent<HTMLImageElement>) => {
    event.preventDefault();
    // If responsive WebP srcSet failed for any reason, retry once with the plain CDN URL
    if (responsiveSrcSet && !disableResponsive) {
      setDisableResponsive(true);
      return;
    }
    if (!didError && resolvedFallback) {
      setDidError(true);
    } else {
      setDidError(true);
      setFallbackFailed(true);
    }
  };

  const isInvalidSrc = !effectiveSrc || effectiveSrc === "";
  const activeUrl =
    didError || isInvalidSrc
      ? resolvedFallback && !fallbackFailed
        ? resolvedFallback
        : ""
      : effectiveSrc;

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
      loading={rest.loading || "lazy"}
      decoding={rest.decoding || "async"}
      {...rest}
      src={activeUrl}
      srcSet={!didError ? responsiveSrcSet : undefined}
      sizes={
        !didError && responsiveSrcSet
          ? sizes || "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          : sizes
      }
      alt={alt || ""}
      className={className}
      style={style}
      onError={handleError}
    />
  );
}
