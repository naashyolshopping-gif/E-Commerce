import React, { useState, useEffect } from 'react'

const ERROR_IMG_SRC =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODgiIGhlaWdodD0iODgiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgc3Ryb2tlPSIjOTRhM2I4IiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBvcGFjaXR5PSIuNTUiIGZpbGw9Im5vbmUiIHN0cm9rZS13aWR0aD0iMy43Ij48cmVjdCB4PSIxNiIgeT0iMTYiIHdpZHRoPSI1NiIgaGVpZ2h0PSI1NiIgcng9IjYiLz48cGF0aCBkPSJtMTYgNTggMTYtMTggMzIgMzIiLz48Y2lyY2xlIGN4PSI1MyIgY3k9IjM1IiByPSI3Ii8+PC9zdmc+Cgo='

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
}

export function ImageWithFallback(props: ImageWithFallbackProps) {
  const { src, alt, style, className, fallbackSrc, ...rest } = props
  const [didError, setDidError] = useState(false)
  const [fallbackFailed, setFallbackFailed] = useState(false)

  useEffect(() => {
    setDidError(false)
    setFallbackFailed(false)
  }, [src, fallbackSrc])

  const handleError = (event: React.SyntheticEvent<HTMLImageElement>) => {
    event.preventDefault()
    if (!didError && fallbackSrc) {
      setDidError(true)
    } else {
      setDidError(true)
      setFallbackFailed(true)
    }
  }
  
  let rawSrc: any = src;
  if (typeof rawSrc === "object" && rawSrc !== null) {
    rawSrc = rawSrc.url || rawSrc.src || rawSrc.image || rawSrc.path || "";
  }
  let effectiveSrc = typeof rawSrc === "string" ? rawSrc.trim() : "";

  const BACKEND_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://naashyol-backend.onrender.com").replace(/\/+$/, "");

  if (effectiveSrc) {
    // Relative upload paths
    if (effectiveSrc.startsWith("/uploads/") || effectiveSrc.startsWith("uploads/")) {
      effectiveSrc = `${BACKEND_BASE}/${effectiveSrc.replace(/^\/+/, '')}`;
    } else if (effectiveSrc.startsWith("/api/upload/") || effectiveSrc.startsWith("api/upload/")) {
      effectiveSrc = `${BACKEND_BASE}/${effectiveSrc.replace(/^\/+/, '')}`;
    } else if (
      (effectiveSrc.includes("localhost:5000") || effectiveSrc.includes("127.0.0.1:5000")) &&
      !BACKEND_BASE.includes("localhost:5000") &&
      !BACKEND_BASE.includes("127.0.0.1:5000")
    ) {
      // Rewrite loopback addresses to the active backend URL in production
      effectiveSrc = effectiveSrc.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, BACKEND_BASE);
    }
  }

  const isInvalidSrc = !effectiveSrc || effectiveSrc === "";
  const activeUrl = (didError || isInvalidSrc) ? (fallbackSrc && !fallbackFailed ? fallbackSrc : "") : effectiveSrc;

  return !activeUrl ? (
    <div
      className={`inline-block bg-muted text-center align-middle ${className ?? ''}`}
      style={style}
    >
      <div className="flex items-center justify-center w-full h-full">
        <img src={ERROR_IMG_SRC} alt={alt || "Image"} loading="lazy" decoding="async" {...rest} data-original-url={typeof src === "string" ? src : ""} />
      </div>
    </div>
  ) : (
    <img loading={rest.loading || "lazy"} decoding={rest.decoding || "async"} {...rest} src={activeUrl} alt={alt || ""} className={className} style={style} onError={handleError} />
  )
}


