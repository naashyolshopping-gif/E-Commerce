"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Check, Copy, Share2, Send, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { showToast } from "./ui/sonner";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  url?: string;
  description?: string;
  image?: string;
  heading?: string;
  subtitle?: string;
  copyLabel?: string;
}

export function ShareModal({
  isOpen,
  onClose,
  title,
  url,
  description,
  image,
  heading = "Share Product",
  subtitle = "Share this item with friends and earn rewards",
  copyLabel = "Or copy product link",
}: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  const rawShareUrl =
    url || (typeof window !== "undefined" ? window.location.href : "");
  const shareUrl = (() => {
    if (!rawShareUrl || typeof window === "undefined") return rawShareUrl;
    if (!rawShareUrl.includes("/products/") || rawShareUrl.includes("pref=")) return rawShareUrl;
    try {
      const storedUser = localStorage.getItem("user");
      const parsedUser = storedUser ? JSON.parse(storedUser) : null;
      const myRefCode = parsedUser?.referralCode;
      if (myRefCode) {
        const u = new URL(rawShareUrl, window.location.origin);
        u.searchParams.set("pref", myRefCode);
        return u.toString();
      }
    } catch {}
    return rawShareUrl;
  })();
  const shareText =
    description || `Check out ${title} on Global Premium - Nashyol!`;

  const handleCopyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement("input");
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      showToast.success("Link copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      showToast.error("Failed to copy link");
    }
  };

  const shareChannels = [
    {
      name: "WhatsApp",
      color: "bg-[#25D366] hover:bg-[#20bd5a] text-white",
      icon: (
        <svg className="size-5 fill-current" viewBox="0 0 24 24">
          <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.669-.699c.969.53 1.77.813 2.79.813 3.18 0 5.767-2.587 5.768-5.766.001-3.18-2.585-5.766-5.767-5.766zm3.376 8.204c-.149.418-.752.793-1.042.844-.28.05-.636.082-2.046-.499-1.748-.722-2.882-2.484-2.969-2.6-.087-.116-.708-.941-.708-1.796 0-.854.448-1.275.608-1.448.16-.174.348-.218.464-.218.116 0 .232.001.333.007.106.005.248-.04.388.297.149.362.508 1.24.553 1.332.045.093.075.201.015.321-.06.12-.09.195-.179.3-.09.105-.189.234-.27.315-.09.09-.184.188-.079.368.105.18.466.769 1.002 1.246.689.613 1.27.803 1.45.893.18.09.285.075.39-.045.105-.12.448-.523.568-.703.12-.18.24-.15.405-.09.165.06 1.05.495 1.23.585.18.09.3.135.345.21.045.075.045.435-.104.853zM12 2C6.477 2 2 6.477 2 12c0 1.89.525 3.66 1.438 5.168L2 22l4.981-1.407C8.423 21.498 10.153 22 12 22c5.523 0 10-4.477 10-10S17.523 2 12 2z" />
        </svg>
      ),
      action: () => {
        window.open(
          `https://api.whatsapp.com/send?text=${encodeURIComponent(
            `${shareText}\n${shareUrl}`
          )}`,
          "_blank"
        );
      },
    },
    {
      name: "Telegram",
      color: "bg-[#229ED9] hover:bg-[#1e8ec3] text-white",
      icon: <Send className="size-5" />,
      action: () => {
        window.open(
          `https://t.me/share/url?url=${encodeURIComponent(
            shareUrl
          )}&text=${encodeURIComponent(shareText)}`,
          "_blank"
        );
      },
    },
    {
      name: "LinkedIn",
      color: "bg-[#0A66C2] hover:bg-[#095196] text-white",
      icon: (
        <svg className="size-5 fill-current" viewBox="0 0 24 24">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      ),
      action: () => {
        window.open(
          `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
            shareUrl
          )}`,
          "_blank"
        );
      },
    },
    {
      name: "Twitter / X",
      color: "bg-black hover:bg-neutral-800 text-white",
      icon: (
        <svg className="size-5 fill-current" viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
      action: () => {
        window.open(
          `https://twitter.com/intent/tweet?text=${encodeURIComponent(
            shareText
          )}&url=${encodeURIComponent(shareUrl)}`,
          "_blank"
        );
      },
    },
    {
      name: "Facebook",
      color: "bg-[#1877F2] hover:bg-[#1464cc] text-white",
      icon: (
        <svg className="size-5 fill-current" viewBox="0 0 24 24">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      ),
      action: () => {
        window.open(
          `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
            shareUrl
          )}`,
          "_blank"
        );
      },
    },
    {
      name: "Instagram",
      color: "bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] hover:opacity-90 text-white",
      icon: (
        <svg className="size-5 fill-current" viewBox="0 0 24 24">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      ),
      action: async () => {
        await handleCopyLink();
        showToast.success("Link copied! Share it on Instagram DM or Stories.");
        window.open("https://instagram.com", "_blank");
      },
    },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md p-5 sm:p-6 rounded-3xl bg-card border border-border shadow-2xl overflow-hidden block">
        <div className="w-full min-w-0 space-y-4">
          <DialogHeader className="text-left space-y-1.5 pr-6">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-10 rounded-2xl bg-[var(--primary-color)]/10 text-[var(--primary-color)] flex items-center justify-center shrink-0">
                <Share2 className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-lg font-bold text-foreground truncate">
                  {heading}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground line-clamp-1">
                  {subtitle}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Item Snippet */}
          <div className="p-3 rounded-2xl bg-muted/40 dark:bg-muted/25 border border-border flex items-center gap-3 shadow-xs w-full min-w-0 overflow-hidden">
            {image && (
              <img
                src={image}
                alt={title}
                className="size-12 sm:size-14 rounded-xl object-cover shrink-0 border border-border/50 bg-muted"
              />
            )}
            <div className="min-w-0 flex-1 overflow-hidden">
              <p className="text-sm font-semibold text-foreground truncate">
                {title}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {shareUrl}
              </p>
            </div>
          </div>

          {/* Social App Sharing Grid (Responsive mobile & desktop) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full">
            {shareChannels.map((channel) => (
              <button
                key={channel.name}
                type="button"
                onClick={channel.action}
                className={`flex flex-col items-center justify-center py-3 px-2 rounded-2xl transition-all shadow-sm cursor-pointer min-w-0 ${channel.color}`}
              >
                <div className="mb-1.5">{channel.icon}</div>
                <span className="text-xs font-semibold truncate max-w-full">{channel.name}</span>
              </button>
            ))}
          </div>

          {/* Copy Link Input Section */}
          <div className="pt-3 border-t border-border w-full min-w-0">
            <label className="text-xs font-semibold text-muted-foreground mb-2 block">
              {copyLabel}
            </label>
            <div className="flex items-center gap-2 w-full min-w-0">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 min-w-0 w-full bg-muted/50 border border-border rounded-xl px-3 py-2 text-xs text-foreground select-all focus:outline-none truncate"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleCopyLink}
                className={`rounded-xl px-3.5 h-9 text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  copied
                    ? "bg-emerald-600 hover:bg-emerald-600 text-white"
                    : "bg-[var(--primary-color)] hover:bg-orange-600 text-white"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 mr-1.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 mr-1.5" />
                    Copy
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

