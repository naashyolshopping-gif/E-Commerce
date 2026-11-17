"use client";

import { useTheme } from "../../contexts/ThemeContext";
import { Toaster as Sonner, ToasterProps, toast as sonnerToast } from "sonner";

// Global deduplication cache to prevent identical toasts within 2500ms
const recentToasts = new Map<string, { timestamp: number; id: string | number }>();

function dedupeToast(type: "success" | "error" | "info" | "warning", message: any, options?: any) {
  const text = typeof message === "string" ? message : JSON.stringify(message || "");
  const desc = options?.description ? String(options.description) : "";
  const key = `${type}:${text}:${desc}`;
  const now = Date.now();

  const existing = recentToasts.get(key);
  if (existing && now - existing.timestamp < 2500) {
    // If called within 2.5s with identical message, do not stack duplicate toast
    return existing.id;
  }

  const toastId = options?.id || key;
  recentToasts.set(key, { timestamp: now, id: toastId });

  // Clean old entries
  if (recentToasts.size > 50) {
    for (const [k, v] of recentToasts.entries()) {
      if (now - v.timestamp > 10000) recentToasts.delete(k);
    }
  }

  const mergedOpts = {
    id: toastId,
    closeButton: true,
    ...options,
  };

  if (type === "success") return origSuccess(message, mergedOpts);
  if (type === "error") return origError(message, mergedOpts);
  if (type === "info") return origInfo(message, mergedOpts);
  if (type === "warning") return origWarning(message, mergedOpts);
  return sonnerToast(message, mergedOpts);
}

// Monkey-patch sonner's default toast methods so EVERY import from "sonner" is automatically deduplicated
const origSuccess = sonnerToast.success.bind(sonnerToast);
const origError = sonnerToast.error.bind(sonnerToast);
const origInfo = sonnerToast.info.bind(sonnerToast);
const origWarning = sonnerToast.warning.bind(sonnerToast);

sonnerToast.success = ((message: any, options?: any) => dedupeToast("success", message, options)) as any;
sonnerToast.error = ((message: any, options?: any) => dedupeToast("error", message, options)) as any;
sonnerToast.info = ((message: any, options?: any) => dedupeToast("info", message, options)) as any;
sonnerToast.warning = ((message: any, options?: any) => dedupeToast("warning", message, options)) as any;

export const showToast = {
  success: (message: string, options?: any) => dedupeToast("success", message, options),
  error: (message: string, options?: any) => dedupeToast("error", message, options),
  info: (message: string, options?: any) => dedupeToast("info", message, options),
  warning: (message: string, options?: any) => dedupeToast("warning", message, options),
};

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      position="top-right"
      richColors
      closeButton={true}
      duration={3500}
      visibleToasts={3}
      toastOptions={{
        closeButton: true,
        className: "relative pr-10 shadow-xl border font-sans",
      }}
      theme={theme}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
