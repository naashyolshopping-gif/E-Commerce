/**
 * Computes viewport-safe `position: fixed` styling for dropdown menus so options
 * are never clipped by `overflow: hidden` parents or the bottom/right edges of the screen.
 * Automatically flips upward when space below is tight and clamps `maxHeight` so the
 * minimal `.admin-dropdown-scroll` scrollbar always works cleanly.
 */
export function computeDropdownMenuStyle(triggerEl, options = {}) {
  const {
    maxHeight = 260,
    minWidth = 160,
    align = "left",
    offset = 5,
    zIndex = 99999,
    matchWidth = false,
  } = options;

  if (!triggerEl || typeof window === "undefined") {
    return {
      position: "fixed",
      zIndex,
      maxHeight,
      overflowY: "auto",
    };
  }

  const rect = triggerEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 12;

  const spaceBelow = Math.max(0, vh - rect.bottom - margin);
  const spaceAbove = Math.max(0, rect.top - margin);
  const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;

  const availableVertical = Math.max(120, (openUp ? spaceAbove : spaceBelow) - offset);
  const resolvedMaxHeight = Math.min(maxHeight, availableVertical);
  const resolvedMinWidth = Math.min(Math.max(minWidth, rect.width), vw - margin * 2);

  let left = align === "right" ? rect.right - resolvedMinWidth : rect.left;
  if (left + resolvedMinWidth > vw - margin) {
    left = Math.max(margin, vw - resolvedMinWidth - margin);
  }
  if (left < margin) left = margin;

  const style = {
    position: "fixed",
    left,
    minWidth: resolvedMinWidth,
    ...(matchWidth ? { width: Math.min(rect.width, vw - margin * 2) } : {}),
    maxWidth: vw - margin * 2,
    maxHeight: resolvedMaxHeight,
    overflowY: "auto",
    zIndex,
  };

  if (openUp) {
    style.bottom = vh - rect.top + offset;
  } else {
    style.top = rect.bottom + offset;
  }

  return style;
}
