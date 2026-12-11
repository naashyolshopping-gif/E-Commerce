"use client";

import { Star } from "lucide-react";

export type StarRatingSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<StarRatingSize, string> = {
  xs: "size-3",
  sm: "size-3.5",
  md: "size-4",
  lg: "size-5",
};

export function formatRating(rating: number | string | null | undefined): string {
  const num = Number(rating);
  if (!Number.isFinite(num) || num <= 0) return "0.0";
  const clamped = Math.max(0, Math.min(5, num));
  return (Math.round(clamped * 10) / 10).toFixed(1);
}

interface StarRatingProps {
  rating: number | string | null | undefined;
  size?: StarRatingSize;
  starClassName?: string;
  className?: string;
}

/**
 * Renders 5 stars with exact fractional fill matching any decimal rating
 * (e.g. 2.1 -> 10% of 3rd star, 3.5 -> 50% of 4th star) and darker high-contrast
 * outlines so empty/partial stars stay clearly visible on all displays & themes.
 */
export function StarRating({
  rating,
  size = "sm",
  starClassName,
  className = "",
}: StarRatingProps) {
  const numericRating = Number(rating);
  const safeRating = Number.isFinite(numericRating)
    ? Math.max(0, Math.min(5, numericRating))
    : 0;

  const iconSize = starClassName || SIZE_CLASSES[size];

  return (
    <div
      className={`inline-flex items-center gap-0.5 shrink-0 ${className}`}
      aria-label={`Rated ${formatRating(safeRating)} out of 5`}
    >
      {[0, 1, 2, 3, 4].map((index) => {
        const fillFraction = Math.max(0, Math.min(1, safeRating - index));
        const fillPercent = Math.round(fillFraction * 100);

        return (
          <span
            key={index}
            className={`relative inline-flex items-center justify-center shrink-0 ${iconSize}`}
          >
            {/* Base star outline with darker border for visibility across all displays */}
            <Star
              className={`${iconSize} shrink-0 text-slate-500 dark:text-slate-400 fill-transparent`}
              strokeWidth={2}
            />

            {/* Proportionally clipped filled overlay for exact fractional rating */}
            {fillPercent > 0 && (
              <span
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{ width: `${fillPercent}%` }}
              >
                <Star
                  className={`${iconSize} shrink-0 fill-amber-500 text-amber-600 dark:fill-amber-400 dark:text-amber-500`}
                  strokeWidth={2}
                />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
