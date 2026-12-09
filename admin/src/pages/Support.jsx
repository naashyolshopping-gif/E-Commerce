import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { supportAPI, uploadAPI } from "../services/api";
import { useSocket } from "../context/SocketContext";
import { SOCKET_EVENTS } from "../constants/socketEvents";


const priorityConfig = {
  URGENT: { bg: "bg-red-500", text: "text-white" },
  HIGH: { bg: "bg-orange-400", text: "text-white" },
  MEDIUM: { bg: "bg-blue-500", text: "text-white" },
  LOW: { bg: "bg-gray-500", text: "text-white" },
};

function PriorityBadge({ priority }) {
  const cfg = priorityConfig[priority] || priorityConfig.LOW;
  return (
    <span className={`inline-flex items-center px-3 py-0.5 rounded-full text-xs font-bold tracking-wide ${cfg.bg} ${cfg.text}`}>
      {priority}
    </span>
  );
}

function StatusBadge({ status }) {
  if (status === "Open") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500 text-white">
        <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" clipRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75S21.75 6.615 21.75 12s-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm8.706-1.442c1.146-.573 2.437.463 2.126 1.706l-.709 2.836.042-.02a.75.75 0 01.67 1.34l-.04.022c-1.147.573-2.438-.463-2.127-1.706l.71-2.836-.042.02a.75.75 0 11-.671-1.34l.041-.022zM12 9a.75.75 0 100-1.5A.75.75 0 0012 9z" />
        </svg>
        Open
      </span>
    );
  }
  if (status === "Pending") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-400 text-white">
        <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm.75 5.25a.75.75 0 00-1.5 0V12c0 .199.079.39.22.53l3 3a.75.75 0 101.06-1.06l-2.78-2.78V7.25z" />
        </svg>
        Pending
      </span>
    );
  }
  if (status === "Resolved") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-500 text-white">
        <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" clipRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" />
        </svg>
        Resolved
      </span>
    );
  }
  if (status === "Closed") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-500 text-white">
        <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zM8.47 8.47a.75.75 0 011.06 0L12 10.94l2.47-2.47a.75.75 0 111.06 1.06L13.06 12l2.47 2.47a.75.75 0 11-1.06 1.06L12 13.06l-2.47 2.47a.75.75 0 01-1.06-1.06L10.94 12 8.47 9.53a.75.75 0 010-1.06z" />
        </svg>
        Closed
      </span>
    );
  }
  return null;
}

function CustomDropdown({ value, onChange, options }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="relative flex-1 sm:flex-none" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 pl-3 pr-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm text-gray-700 bg-white hover:bg-gray-50 transition-colors cursor-pointer sm:min-w-[120px] justify-between"
      >
        <span className="truncate">{value}</span>
        <svg className={`w-3.5 h-3.5 text-gray-400 flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="admin-dropdown-scroll absolute right-0 top-10 z-30 bg-white border border-gray-100 rounded-xl shadow-xl py-1.5 min-w-[140px] max-h-60">
          {options.map((opt) => {
            const isSelected = value === opt;
            return (
              <button
                key={opt}
                onClick={() => { onChange(opt); setOpen(false); }}
                className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between gap-3 transition-colors
                  ${isSelected ? "bg-orange-50 text-orange-500 font-semibold" : "text-gray-700 hover:bg-gray-50"}`}
              >
                <span>{opt}</span>
                {isSelected && (
                  <svg className="w-4 h-4 text-orange-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const initialTickets = [];

const statusMenuOptions = ["Mark as Open", "Mark as Pending", "Mark as Resolved", "Mark as Closed"];

function TicketModal({ ticket, onClose, onReplySuccess }) {
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [attachedImage, setAttachedImage] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [conversation, setConversation] = useState(ticket.conversation || []);
  const fileInputRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    setConversation(ticket.conversation || []);
  }, [ticket]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation.length]);

  useEffect(() => {
    if (ticket?._id && ticket.unreadCountAdmin > 0) {
      supportAPI.markReadAdmin(ticket._id).catch(() => {});
    }
  }, [ticket?._id, ticket?.unreadCountAdmin]);

  const hasContent = reply.trim().length > 0 || attachedImage;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file (JPG, PNG, WEBP, GIF, etc.)");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image file size should not exceed 10MB");
      return;
    }

    setUploadingImage(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      const url = res?.url || res?.image || res?.secure_url;
      if (url) {
        setAttachedImage(url);
        toast.success("Image attached successfully!");
      } else {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        setAttachedImage(base64);
        toast.success("Image attached!");
      }
    } catch (err) {
      console.warn("Upload fallback to base64:", err);
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        setAttachedImage(base64);
        toast.success("Image attached!");
      } catch (readErr) {
        toast.error("Failed to read image file");
      }
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black bg-opacity-40" onClick={onClose} />
      <div className="relative bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-xl sm:mx-4 max-h-[92vh] flex flex-col">
        <div className="overflow-y-auto flex-1 p-4 sm:p-8">
          <div className="flex justify-center mb-3 sm:hidden">
            <div className="w-10 h-1 rounded-full bg-gray-200" />
          </div>
          <div className="flex items-start justify-between mb-5">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-gray-900">Ticket Details</h2>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">View and respond to customer support ticket</p>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors ml-4 mt-1 p-1 flex-shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="font-bold text-gray-800 text-sm sm:text-base tracking-wide">{ticket.id}</span>
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
          </div>
          <h3 className="text-base sm:text-xl font-bold text-gray-900 mb-4 leading-snug">{ticket.title}</h3>
          <div className="grid grid-cols-2 gap-x-4 sm:gap-x-8 gap-y-3 sm:gap-y-4 mb-5">
            <div>
              <p className="text-xs text-gray-400 mb-1">Customer:</p>
              <p className="text-xs sm:text-sm font-semibold text-gray-900">{ticket.customer}</p>
              <p className="text-xs text-gray-500 truncate">{ticket.email}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">Assigned To:</p>
              <p className="text-xs sm:text-sm font-semibold text-gray-900">{ticket.assignedTo}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">Category:</p>
              <p className="text-xs sm:text-sm font-semibold text-gray-900">{ticket.category}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">Created:</p>
              <p className="text-xs sm:text-sm font-semibold text-gray-900">{ticket.date}</p>
            </div>
          </div>
          <div className="border-t border-gray-100 mb-4" />
          <h4 className="text-sm sm:text-base font-bold text-gray-900 mb-3">Conversation History</h4>
          <div className="space-y-3 mb-5">
            {(conversation || []).map((msg, i) => (
              <div key={i} className="border border-gray-100 rounded-xl p-3 sm:p-4">
                <div className="flex items-start gap-2 sm:gap-3">
                  <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full ${msg.color || "bg-orange-500"} flex items-center justify-center text-white text-xs font-bold flex-shrink-0`}>
                    {msg.initials || "AD"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1.5">
                      <span className="text-xs sm:text-sm font-semibold text-gray-900">{msg.sender}</span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${msg.role === "Customer" ? "bg-blue-100 text-blue-600" : "bg-orange-100 text-orange-600"}`}>
                        {msg.role}
                      </span>
                      <span className="text-xs text-gray-400 ml-auto">{msg.time}</span>
                    </div>
                    {msg.message && (
                      <p className="text-xs sm:text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                    )}
                    {msg.image && (
                      <div className="mt-2.5">
                        <a href={msg.image} target="_blank" rel="noopener noreferrer" className="inline-block group">
                          <img
                            src={msg.image}
                            alt="Attachment"
                            className="max-w-[220px] sm:max-w-[280px] max-h-[220px] object-cover rounded-xl border border-gray-200 group-hover:opacity-90 transition shadow-sm"
                          />
                          <span className="text-[11px] text-orange-600 font-semibold group-hover:underline mt-1 flex items-center gap-1">
                            🔍 View full image
                          </span>
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <h4 className="text-sm sm:text-base font-bold text-gray-900 mb-3">Reply to Customer</h4>
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && hasContent && !sending && !uploadingImage) {
                e.preventDefault();
                document.getElementById("admin-send-reply-btn")?.click();
              }
            }}
            placeholder="Type your response here... (Press Enter to send, Shift+Enter for new line)"
            rows={4}
            className="w-full px-3 sm:px-4 py-3 rounded-xl border border-gray-200 text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition resize-none mb-3"
          />

          {/* Attached image preview */}
          {attachedImage && (
            <div className="mb-3 relative inline-block border border-orange-200 rounded-xl p-1.5 bg-orange-50/60 shadow-sm">
              <img
                src={attachedImage}
                alt="Upload preview"
                className="max-h-24 max-w-[200px] object-cover rounded-lg border border-orange-100"
              />
              <button
                type="button"
                onClick={() => setAttachedImage("")}
                className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs shadow hover:bg-red-600 cursor-pointer"
                title="Remove image"
              >
                ✕
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <input
              id="admin-support-file-input"
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm text-gray-600 font-medium hover:bg-gray-50 transition-colors flex-shrink-0 cursor-pointer ${uploadingImage ? "opacity-60 cursor-not-allowed pointer-events-none" : ""}`}
            >
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
              {uploadingImage ? "Uploading..." : attachedImage ? "Change Image" : "Attach File"}
            </button>
            <button
              id="admin-send-reply-btn"
              onClick={async () => {
                if (!hasContent || sending) return;
                const sentText = reply.trim();
                const sentImg = attachedImage;
                setSending(true);
                try {
                  const updated = await supportAPI.reply(ticket._id, sentText, "in-progress", sentImg);
                  if (updated && onReplySuccess) {
                    onReplySuccess(updated);
                  } else {
                    setConversation(prev => [
                      ...prev,
                      {
                        sender: "Support Agent",
                        role: "Admin",
                        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        message: sentText,
                        image: sentImg || null,
                        initials: "AD",
                        color: "bg-orange-500",
                      }
                    ]);
                  }
                  setReply("");
                  setAttachedImage("");
                  toast.success("Reply sent successfully!");
                } catch (err) {
                  toast.error("Failed to send reply: " + err.message);
                } finally {
                  setSending(false);
                }
              }}
              disabled={!hasContent || sending || uploadingImage}
              className={`flex items-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold transition-all flex-shrink-0
                ${hasContent && !sending && !uploadingImage ? "bg-orange-500 hover:bg-orange-600 cursor-pointer" : "bg-orange-300 cursor-not-allowed"}`}
            >
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
              {sending ? "Sending..." : "Send Reply"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TicketRow({ ticket, onView, onStatusChange }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="border-b border-gray-100 last:border-b-0 py-4 px-4 sm:py-5 sm:px-6 hover:bg-gray-50 transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
          <span className="font-bold text-gray-700 text-xs sm:text-sm tracking-wide whitespace-nowrap">{ticket.id}</span>
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
          {ticket.unreadCountAdmin > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500 text-white animate-pulse">
              {ticket.unreadCountAdmin} new
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button onClick={onView} className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border border-gray-200 text-xs sm:text-sm text-gray-600 font-medium hover:bg-gray-100 transition-colors whitespace-nowrap">
            <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            View
          </button>
          <div className="relative">
            <button onClick={() => setMenuOpen(!menuOpen)} className="p-1.5 rounded-lg border border-gray-200 text-gray-400 hover:bg-gray-100 transition-colors">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="5" r="1.5" />
                <circle cx="12" cy="12" r="1.5" />
                <circle cx="12" cy="19" r="1.5" />
              </svg>
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-9 z-20 bg-white border border-gray-100 rounded-xl shadow-xl py-1.5 w-44">
                  {statusMenuOptions.map((option) => {
                    const statusLabel = option.replace("Mark as ", "");
                    const isCurrent = ticket.status === statusLabel;
                    return (
                      <button
                        key={option}
                        onClick={() => { onStatusChange(ticket.id, statusLabel); setMenuOpen(false); }}
                        disabled={isCurrent}
                        className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between gap-2 transition-colors
                          ${isCurrent ? "text-gray-300 cursor-not-allowed bg-gray-50" : "text-gray-700 hover:bg-gray-50"}`}
                      >
                        {option}
                        {isCurrent && (
                          <svg className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <p className="text-sm sm:text-base font-semibold text-gray-900 mb-2 leading-snug">{ticket.title}</p>
      <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1 text-xs text-gray-400 mb-1.5">
        <span className="flex items-center gap-1">
          <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          <span className="truncate max-w-[80px] sm:max-w-none">{ticket.customer}</span>
        </span>
        <span className="flex items-center gap-1">
          <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z" /></svg>
          {ticket.category}
        </span>
        <span className="flex items-center gap-1">
          <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
          {ticket.date}
        </span>
      </div>
      <p className="text-xs text-gray-400">Assigned to: <span className="font-semibold text-gray-700">{ticket.assignedTo}</span></p>
    </div>
  );
}

const mapRawTicket = (t) => ({
  id: `TCK-${(t._id || "101").slice(-4).toUpperCase()}`,
  _id: t._id,
  title: t.subject,
  customer: t.userId?.name || "Customer",
  email: t.userId?.email || "N/A",
  category: "General Inquiry",
  date: new Date(t.createdAt || Date.now()).toLocaleDateString(),
  priority: (t.priority || "medium").toUpperCase(),
  unreadCountAdmin: t.unreadCountAdmin || 0,
  status:
    t.status === "open"
      ? "Open"
      : t.status === "in-progress" || t.status === "pending"
      ? "Pending"
      : t.status === "resolved"
      ? "Resolved"
      : "Closed",
  assignedTo: "Support Agent",
  conversation: (t.messages && t.messages.length > 0)
    ? t.messages.map((m) => {
        const isAdmin = m.senderRole === "admin" || m.senderRole === "Admin";
        return {
          sender: isAdmin ? (m.senderName || "Support Agent") : (t.userId?.name || m.senderName || "Customer"),
          role: isAdmin ? "Admin" : "Customer",
          message: m.message,
          image: m.image || (m.attachments && m.attachments[0]) || "",
          attachments: m.attachments || (m.image ? [m.image] : []),
          time: new Date(m.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          initials: isAdmin ? "AD" : ((t.userId?.name || m.senderName || "C").slice(0, 2).toUpperCase()),
          color: isAdmin ? "bg-orange-500" : "bg-blue-500",
        };
      })
    : [
        {
          sender: t.userId?.name || "Customer",
          role: "Customer",
          message: t.message,
          image: t.image || (t.attachments && t.attachments[0]) || "",
          time: "Initial Query",
          initials: (t.userId?.name || "C").slice(0, 2).toUpperCase(),
          color: "bg-blue-500",
        },
        ...(t.adminReply || []).map((r) => ({
          sender: "Admin",
          role: "Admin",
          message: r.message,
          image: r.image || "",
          time: new Date(r.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          initials: "AD",
          color: "bg-orange-500",
        })),
      ],
});

export default function Support() {
  const { subscribe, isConnected, playChime } = useSocket();
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [priorityFilter, setPriorityFilter] = useState("All Priority");
  const [selectedTicket, setSelectedTicket] = useState(null);

  const upsertTicket = useCallback((rawTicket) => {
    if (!rawTicket?._id) return;
    const mapped = mapRawTicket(rawTicket);
    setTickets((prev) => {
      const exists = prev.some((t) => t._id === mapped._id);
      if (exists) {
        return [mapped, ...prev.filter((t) => t._id !== mapped._id)];
      }
      return [mapped, ...prev];
    });
    setSelectedTicket((prev) => (prev && prev._id === mapped._id ? mapped : prev));
  }, []);

  const fetchTickets = useCallback(() => {
    supportAPI
      .getAll()
      .then((res) => {
        const data = Array.isArray(res) ? res : res.tickets || [];
        if (Array.isArray(data)) {
          const mapped = data.map(mapRawTicket);
          setTickets(mapped);
          setSelectedTicket((prev) => (prev ? mapped.find((m) => m._id === prev._id) || null : null));
        }
      })
      .catch((err) => console.error("Support tickets fetch error:", err));
  }, []);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // Real-time Socket.IO subscription for instant customer messages and new tickets
  useEffect(() => {
    const unsubCreated = subscribe(SOCKET_EVENTS.SUPPORT_TICKET_CREATED, (ticketData) => {
      if (ticketData?._id) {
        upsertTicket(ticketData);
        playChime();
        toast.info(`New Support Ticket: ${ticketData.subject || "Customer Inquiry"}`, {
          description: `From ${ticketData.userId?.name || "Customer"}`,
        });
      }
    });

    const unsubMessage = subscribe(SOCKET_EVENTS.SUPPORT_MESSAGE_RECEIVED, (payload) => {
      const ticketData = payload?.ticket || payload;
      if (ticketData?._id) {
        upsertTicket(ticketData);
        if (payload?.senderRole === "user") {
          playChime();
          toast.info(`New message from ${ticketData.userId?.name || "Customer"}`, {
            description: payload?.message?.message || "Sent an attachment",
          });
        }
      }
    });

    const unsubUpdated = subscribe(SOCKET_EVENTS.SUPPORT_TICKET_UPDATED, (ticketData) => {
      if (ticketData?._id) {
        upsertTicket(ticketData);
      }
    });

    // Periodic fallback sync in case of temporary socket reconnects
    const interval = setInterval(fetchTickets, 15000);

    return () => {
      unsubCreated();
      unsubMessage();
      unsubUpdated();
      clearInterval(interval);
    };
  }, [subscribe, playChime, upsertTicket, fetchTickets]);

  const stats = useMemo(() => ({
    openCount: tickets.filter((t) => t.status === "Open").length,
    pendingCount: tickets.filter((t) => t.status === "Pending").length,
    resolvedCount: tickets.filter((t) => t.status === "Resolved").length,
  }), [tickets]);

  const handleStatusChange = async (ticketId, newStatus) => {
    try {
      const target = tickets.find((t) => t.id === ticketId || t._id === ticketId);
      if (!target?._id) return;
      await supportAPI.updateStatus(target._id, newStatus.toLowerCase());
      toast.success(`Ticket marked as ${newStatus}`);
      fetchTickets();
    } catch (err) {
      toast.error("Failed to update status: " + err.message);
    }
  };

  const filtered = tickets.filter((t) => {
    const matchSearch = search === "" || t.title.toLowerCase().includes(search.toLowerCase()) || t.id.toLowerCase().includes(search.toLowerCase()) || t.customer.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "All Status" || t.status === statusFilter;
    const matchPriority = priorityFilter === "All Priority" || t.priority === priorityFilter.toUpperCase();
    return matchSearch && matchStatus && matchPriority;
  });

  return (
    <div className="min-h-screen bg-gray-50 p-3 sm:p-6">
      {selectedTicket && (
        <TicketModal
          ticket={selectedTicket}
          onClose={() => setSelectedTicket(null)}
          onReplySuccess={(updated) => (updated?._id ? upsertTicket(updated) : fetchTickets())}
        />
      )}

      <div className="mb-4 sm:mb-6 flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Support</h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage customer support tickets</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${isConnected ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
          <span className={`w-2 h-2 rounded-full ${isConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
          {isConnected ? "Live Chat Connected" : "Reconnecting..."}
        </span>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div className="bg-white rounded-2xl px-4 sm:px-5 py-3 sm:py-5" style={{ boxShadow: "0 1px 8px 0 rgba(0,0,0,0.06)" }}>
          <p className="text-xs sm:text-sm text-gray-400 mb-1.5 sm:mb-2 font-normal">Open Tickets</p>
          <p className="text-2xl sm:text-3xl font-semibold text-gray-900">{stats.openCount}</p>
        </div>
        <div className="bg-white rounded-2xl px-4 sm:px-5 py-3 sm:py-5" style={{ boxShadow: "0 1px 8px 0 rgba(0,0,0,0.06)" }}>
          <p className="text-xs sm:text-sm text-gray-400 mb-1.5 sm:mb-2 font-normal">Pending Response</p>
          <p className="text-2xl sm:text-3xl font-semibold text-gray-900">{stats.pendingCount}</p>
          {stats.pendingCount > 0 && (
            <span className="inline-block mt-2 px-3 py-0.5 rounded-full text-xs font-semibold bg-orange-400 text-white">Urgent</span>
          )}
        </div>
        <div className="bg-white rounded-2xl px-4 sm:px-5 py-3 sm:py-5" style={{ boxShadow: "0 1px 8px 0 rgba(0,0,0,0.06)" }}>
          <p className="text-xs sm:text-sm text-gray-400 mb-1.5 sm:mb-2 font-normal">Resolved Today</p>
          <p className="text-2xl sm:text-3xl font-semibold text-gray-900">{stats.resolvedCount}</p>
        </div>
        <div className="bg-white rounded-2xl px-4 sm:px-5 py-3 sm:py-5" style={{ boxShadow: "0 1px 8px 0 rgba(0,0,0,0.06)" }}>
          <p className="text-xs sm:text-sm text-gray-400 mb-1.5 sm:mb-2 font-normal">Avg Response Time</p>
          <p className="text-2xl sm:text-3xl font-semibold text-gray-900">N/A</p>
        </div>
      </div>

      {/* Tickets Panel */}
      <div className="bg-white rounded-2xl" style={{ boxShadow: "0 1px 8px 0 rgba(0,0,0,0.06)" }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100">
          <h2 className="text-base sm:text-lg font-bold text-gray-900 flex-shrink-0">Support Tickets</h2>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-44">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search tickets..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition"
              />
            </div>
            <div className="flex items-center gap-2">
              <CustomDropdown
                value={statusFilter}
                onChange={setStatusFilter}
                options={["All Status", "Open", "Pending", "Resolved", "Closed"]}
              />
              <CustomDropdown
                value={priorityFilter}
                onChange={setPriorityFilter}
                options={["All Priority", "Urgent", "High", "Medium", "Low"]}
              />
            </div>
          </div>
        </div>
        <div>
          {filtered.length > 0 ? (
            filtered.map((ticket) => (
              <TicketRow
                key={ticket.id}
                ticket={ticket}
                onView={() => setSelectedTicket(ticket)}
                onStatusChange={handleStatusChange}
              />
            ))
          ) : (
            <div className="text-center py-16 text-gray-300">
              <svg className="w-12 h-12 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              <p className="text-sm">No tickets found</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}