import React, { useState } from 'react'

const ERROR_IMG_SRC =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODgiIGhlaWdodD0iODgiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBvcGFjaXR5PSIuMyIgZmlsbD0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIzLjciPjxyZWN0IHg9IjE2IiB5PSIxNiIgd2lkdGg9IjU2IiBoZWlnaHQ9IjU2IiByeD0iNiIvPjxwYXRoIGQ9Im0xNiA1OCAxNi0xOCAzMiAzMiIvPjxjaXJjbGUgY3g9IjUzIiBjeT0iMzUiIHI9IjciLz48L3N2Zz4KCg=='

export function ImageWithFallback(props: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [didError, setDidError] = useState(false)

  const handleError = (event: React.SyntheticEvent<HTMLImageElement>) => {
    event.preventDefault()
    setDidError(true)
  }

  const { src, alt, style, className, ...rest } = props
  let effectiveSrc = typeof src === "string" ? src.trim() : src;
  const BACKEND_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://naashyol-backend.onrender.com").replace(/\/+$/, "");
  if (typeof effectiveSrc === "string" && (effectiveSrc.startsWith("/uploads/") || effectiveSrc.startsWith("uploads/"))) {
    effectiveSrc = `${BACKEND_BASE}/${effectiveSrc.replace(/^\/+/, '')}`;
  }
  const isInvalidSrc = !effectiveSrc || effectiveSrc === "";

  return (didError || isInvalidSrc) ? (
    <div
      className={`inline-block bg-muted text-center align-middle ${className ?? ''}`}
      style={style}
    >
      <div className="flex items-center justify-center w-full h-full">
        <img src={ERROR_IMG_SRC} alt={alt || "Image"} {...rest} data-original-url={src} />
      </div>
    </div>
  ) : (
    <img {...rest} src={effectiveSrc} alt={alt || ""} className={className} style={style} onError={handleError} />
  )
}


