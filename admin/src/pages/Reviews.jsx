import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  Star, Trash2, Eye, EyeOff, CheckCircle, XCircle,
  Filter, Search, ThumbsUp, Calendar, Package,
  ChevronDown, X, RefreshCw, MessageSquare, Image as ImageIcon,
} from "lucide-react";
import { reviewsAPI } from "../services/api";
import { useRealtimeReviews } from "../context/SocketContext";

const resolveReviewImageUrl = (raw) => {
  if (!raw) return "";
  const url = typeof raw === "string" ? raw.trim() : String(raw?.url || raw?.src || "").trim();
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const backendBase = (
    import.meta.env.VITE_BACKEND_URL ||
    import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "") ||
    "https://naashyol-backend.onrender.com"
  ).replace(/\/+$/, "");
  if (url.includes("localhost:5000") || url.includes("127.0.0.1:5000")) {
    return url.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, backendBase);
  }
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${backendBase}${url.startsWith("/") ? "" : "/"}${url}`;
};

/* ─── Small reusable components ─────────────────────────────────────── */
function StarRating({ rating, size = 14 }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          size={size}
          className={s <= rating ? "text-orange-400 fill-orange-400" : "text-gray-200 fill-gray-200"}
        />
      ))}
      <span className="text-xs text-gray-500 ml-1">{rating}.0</span>
    </div>
  );
}

function StatusBadge({ status = "pending" }) {
  const safeStatus = (status || "pending").toLowerCase();
  const map = {
    approved: "bg-green-100 text-green-700 border border-green-200",
    pending:  "bg-amber-100 text-amber-700 border border-amber-200",
    disabled: "bg-red-100 text-red-600 border border-red-200",
  };
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${map[safeStatus] || map.pending}`}>
      {safeStatus === "pending" ? "Pending Review" : safeStatus.charAt(0).toUpperCase() + safeStatus.slice(1)}
    </span>
  );
}

function Avatar({ initials, color, size = 38 }) {
  return (
    <div
      className="rounded-full flex items-center justify-center text-white font-bold flex-shrink-0"
      style={{ width: size, height: size, backgroundColor: color, fontSize: Math.round(size * 0.32) }}
    >
      {initials}
    </div>
  );
}

/* ─── Modal ─────────────────────────────────────────────────────────── */
function ReviewDetailModal({ review, onClose, onAction }) {
  const [lightboxImg, setLightboxImg] = useState(null);
  if (!review) return null;
  const reviewImages = Array.isArray(review.images) ? review.images.filter(Boolean) : [];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl relative">
        <div className="p-6">
          {/* Close */}
          <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 bg-transparent border-none cursor-pointer">
            <X size={20} />
          </button>

          <h2 className="text-xl font-bold text-gray-900 m-0">Review Details</h2>
          <p className="text-sm text-gray-500 mt-1 mb-5">Full review information and moderation actions</p>

          {/* Reviewer */}
          <div className="flex gap-3 mb-5 flex-wrap">
            <Avatar initials={review.initials} color={review.color} size={48} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-gray-900">{review.name}</span>
                {review.verified && (
                  <span className="flex items-center gap-1 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
                    <CheckCircle size={10} /> Verified Customer
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 mt-0.5 mb-1.5">{review.email}</p>
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={review.status} />
                <span className="text-xs text-gray-400">Posted on {review.date}</span>
              </div>
            </div>
          </div>

          {/* Content box */}
          <div className="border border-gray-100 rounded-xl p-4 bg-gray-50 mb-5">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <Package size={13} className="text-gray-500" />
              <span className="text-sm font-medium text-gray-700">{review.product}</span>
              {review.productId && (
                <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded font-mono">
                  #{review.productId.slice(-6).toUpperCase()}
                </span>
              )}
            </div>
            <StarRating rating={review.rating} size={15} />
            <h3 className="text-sm font-bold text-gray-900 mt-2 mb-1">{review.title}</h3>
            <p className="text-sm text-gray-600 leading-relaxed m-0">{review.body}</p>

            {reviewImages.length > 0 && (
              <div className="mt-4 pt-3 border-t border-gray-200/80">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 mb-2">
                  <ImageIcon size={13} className="text-orange-500" />
                  <span>Customer Photos ({reviewImages.length})</span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {reviewImages.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setLightboxImg(imgUrl)}
                      className="group relative w-20 h-20 rounded-xl overflow-hidden border border-gray-200 bg-white shadow-xs hover:ring-2 hover:ring-orange-400 transition-all cursor-pointer p-0"
                      title="Click to view full image"
                    >
                      <img
                        src={imgUrl}
                        alt={`Review photo ${idx + 1}`}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {review.helpful > 0 && (
              <div className="flex items-center gap-1.5 mt-3 text-orange-500 text-xs">
                <ThumbsUp size={13} />
                <span>{review.helpful} people found this review helpful</span>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-2 flex-wrap justify-end">
            <button
              onClick={() => { onAction(review.id, "delete"); onClose(); }}
              className="flex items-center gap-1.5 px-4 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-medium hover:bg-red-50 cursor-pointer bg-transparent"
            >
              <Trash2 size={13} /> Delete
            </button>
            <button
              onClick={() => { onAction(review.id, review.status === "disabled" ? "enable" : "disable"); onClose(); }}
              className={`flex items-center gap-1.5 px-4 py-2 border rounded-lg text-sm font-semibold cursor-pointer shadow-xs transition-colors ${
                review.status === "disabled"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                  : "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100"
              }`}
            >
              {review.status === "disabled" ? <Eye size={14} /> : <EyeOff size={14} />}
              {review.status === "disabled" ? "Enable Review" : "Disable Review"}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 cursor-pointer bg-transparent"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Full-size image lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            className="absolute top-4 right-4 text-white/90 hover:text-white bg-black/50 hover:bg-black/70 rounded-full p-2 border-none cursor-pointer"
            aria-label="Close image preview"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxImg}
            alt="Full review attachment"
            className="max-w-[92vw] max-h-[88vh] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

/* ─── Main Page ──────────────────────────────────────────────────────── */
export default function Reviews() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState("");
  const [filter, setFilter]   = useState("All Reviews");
  const [filterOpen, setFilterOpen]   = useState(false);
  const [selectedReview, setSelected] = useState(null);
  const [width, setWidth]             = useState(
    typeof window !== "undefined" ? window.innerWidth : 1200
  );
  const filterRef = useRef(null);

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const res = await reviewsAPI.getAll();
      const data = Array.isArray(res) ? res : res?.reviews || [];
      const mapped = data.map((r, i) => {
        const userName = r.user?.name || "Customer";
        return {
          id: r._id || i,
          name: userName,
          initials: userName.slice(0, 2).toUpperCase(),
          email: r.user?.email || "N/A",
          verified: Boolean(r.user),
          status: r.status || (r.isApproved ? "approved" : "pending"),
          product: r.product?.title || "General Product",
          productId: r.product?._id || "",
          date: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "N/A",
          rating: r.rating ?? 5,
          title: r.title || (r.comment ? `${r.comment.slice(0, 30)}...` : "Product Review"),
          body: r.comment || "",
          images: (Array.isArray(r.images) ? r.images : [])
            .map(resolveReviewImageUrl)
            .filter(Boolean),
          helpful: r.helpful || 0,
          color: "#F97316",
        };
      });
      setReviews(mapped);
    } catch (err) {
      console.error("Reviews fetch error:", err);
      toast.error("Failed to load reviews from database");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews();
  }, []);

  useRealtimeReviews({
    onCreated: () => {
      fetchReviews();
    },
    onUpdated: () => {
      fetchReviews();
    },
    onDeleted: () => {
      fetchReviews();
    },
  });

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setFilterOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const isMobile = width < 640;
  const isTablet = width >= 640 && width < 1024;

  const filterOptions = ["All Reviews", "Pending", "Approved", "Disabled"];

  const filtered = reviews.filter((r) => {
    const matchFilter =
      filter === "All Reviews" ||
      r.status.toLowerCase() === filter.toLowerCase();
    const q = search.toLowerCase();
    return (
      matchFilter &&
      (r.name.toLowerCase().includes(q) ||
        r.product.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.body.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q))
    );
  });

  const totalReviews = reviews.length;
  const pendingCount = reviews.filter((r) => r.status === "pending").length;
  const avgRating    = reviews.length > 0 ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : "0.0";

  async function handleAction(id, action) {
    try {
      if (action === "approve" || action === "enable") {
        await reviewsAPI.updateStatus(id, { status: "approved", isApproved: true });
        toast.success("Review approved successfully");
      } else if (action === "reject" || action === "disable") {
        await reviewsAPI.updateStatus(id, { status: "disabled", isApproved: false });
        toast.success("Review disabled");
      } else if (action === "delete") {
        await reviewsAPI.delete(id);
        toast.success("Review deleted successfully");
      }

      setReviews((prev) =>
        prev
          .map((r) => {
            if (r.id !== id) return r;
            if (action === "approve" || action === "enable") return { ...r, status: "approved" };
            if (action === "reject" || action === "disable") return { ...r, status: "disabled" };
            return r;
          })
          .filter((r) => (action === "delete" ? r.id !== id : true))
      );
    } catch (err) {
      toast.error("Failed to update review: " + err.message);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto bg-gray-50 min-h-screen">
      <div className={`mx-auto ${isMobile ? "p-3" : "p-6"}`} style={{ maxWidth: 1200 }}>

        {/* Page header */}
        <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 m-0">Reviews</h1>
            <p className="text-sm text-gray-500 mt-1 mb-0">Moderate and manage customer product reviews</p>
          </div>
          <button
            onClick={fetchReviews}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg text-xs sm:text-sm font-medium transition-colors shadow-sm"
          >
            <RefreshCw size={14} className={loading ? "animate-spin text-orange-500" : ""} />
            <span>Refresh</span>
          </button>
        </div>

        {/* ── Stats ── */}
        <div
          className="grid gap-4 mb-5"
          style={{ gridTemplateColumns: isMobile ? "1fr" : isTablet ? "1fr 1fr" : "repeat(3, 1fr)" }}
        >
          {[
            { label: "Total Reviews",      value: totalReviews },
            { label: "Pending Moderation", value: pendingCount, badge: pendingCount > 0 ? "Needs Review" : null },
            { label: "Average Rating",     value: avgRating },
          ].map(({ label, value, badge }) => (
            <div key={label} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <p className="text-sm text-gray-500 m-0">{label}</p>
              <p className="text-4xl font-extrabold text-gray-900 mt-1 mb-0">{value}</p>
              {badge && (
                <span className="inline-block mt-2.5 bg-orange-500 text-white text-xs font-semibold px-3 py-1 rounded-full">
                  {badge}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* ── Review Moderation ── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">

          {/* Header row */}
          <div
            className={`flex ${isMobile ? "flex-col" : "flex-row items-center"} justify-between gap-3 mb-4`}
          >
            <h2 className="text-base font-bold text-gray-900 m-0">
              Review Moderation ({filtered.length})
            </h2>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Search */}
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search reviews..."
                  className="pl-8 pr-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-orange-400"
                  style={{ width: isMobile ? "100%" : 185 }}
                />
              </div>

              {/* Filter dropdown */}
              <div ref={filterRef} className="relative">
                <button
                  onClick={() => setFilterOpen(!filterOpen)}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-200 rounded-lg text-xs text-gray-700 bg-white cursor-pointer hover:bg-gray-50"
                >
                  <Filter size={12} /> {filter} <ChevronDown size={11} />
                </button>
                {filterOpen && (
                  <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-20 w-40 overflow-hidden">
                    {filterOptions.map((opt) => (
                      <button
                        key={opt}
                        onClick={() => { setFilter(opt); setFilterOpen(false); }}
                        className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between border-none cursor-pointer
                          ${filter === opt ? "bg-orange-50 text-orange-500 font-semibold" : "bg-white text-gray-700 hover:bg-gray-50"}`}
                      >
                        {opt}
                        {filter === opt && <CheckCircle size={12} className="text-orange-500" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Review list */}
          <div className="space-y-2.5">
            {loading ? (
              <div className="text-center py-12 text-gray-400">
                <div className="size-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <p className="text-sm">Loading reviews from database...</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-14 text-gray-400">
                <MessageSquare size={30} className="mx-auto mb-2 opacity-30" />
                <p className="text-sm">No reviews found</p>
              </div>
            ) : (
              filtered.map((review) => (
                <div
                  key={review.id}
                  className="border border-gray-100 rounded-xl p-4 bg-white hover:shadow-md transition-shadow"
                >
                  <div className={`flex ${isMobile ? "flex-col" : "flex-row"} gap-3`}>

                    {/* Left: info */}
                    <div className="flex gap-2.5 flex-1 min-w-0">
                      <Avatar initials={review.initials} color={review.color} size={38} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-gray-900">{review.name}</span>
                          {review.verified && (
                            <span className="flex items-center gap-1 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
                              <CheckCircle size={9} /> Verified Customer
                            </span>
                          )}
                          <StatusBadge status={review.status} />
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5 mb-1">{review.email}</p>
                        <div className="flex items-center gap-3 text-xs text-gray-500 flex-wrap">
                          <span className="flex items-center gap-1"><Package size={10} /> {review.product}</span>
                          <span className="flex items-center gap-1"><Calendar size={10} /> {review.date}</span>
                          {review.images?.length > 0 && (
                            <span className="flex items-center gap-1 text-orange-600 font-medium">
                              <ImageIcon size={10} /> {review.images.length} {review.images.length === 1 ? "photo" : "photos"}
                            </span>
                          )}
                        </div>
                        <div className="mt-1"><StarRating rating={review.rating} size={13} /></div>
                        <p className="text-sm font-semibold text-gray-800 mt-1 mb-0.5">{review.title}</p>
                        <p className="text-xs text-gray-500 m-0 line-clamp-2">{review.body}</p>
                        {review.helpful > 0 && (
                          <div className="flex items-center gap-1 mt-1.5 text-gray-400 text-xs">
                            <ThumbsUp size={11} /> {review.helpful} people found this helpful
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: action buttons */}
                    <div
                      className="flex items-center gap-1.5 flex-wrap flex-shrink-0"
                      style={{ marginTop: isMobile ? 8 : 0, paddingLeft: isMobile ? 48 : 0 }}
                    >
                      <button
                        onClick={() => setSelected(review)}
                        className="flex items-center gap-1 text-xs text-gray-600 border border-gray-200 px-2.5 py-1.5 rounded-lg hover:bg-gray-50 cursor-pointer bg-transparent"
                      >
                        <Eye size={12} /> View
                      </button>

                      {review.status === "pending" && (
                        <>
                          <button
                            onClick={() => handleAction(review.id, "approve")}
                            className="flex items-center gap-1 text-xs text-green-600 border border-green-300 px-2.5 py-1.5 rounded-lg hover:bg-green-50 cursor-pointer bg-transparent"
                          >
                            <CheckCircle size={12} /> Approve
                          </button>
                          <button
                            onClick={() => handleAction(review.id, "reject")}
                            className="flex items-center gap-1 text-xs text-red-500 border border-red-300 px-2.5 py-1.5 rounded-lg hover:bg-red-50 cursor-pointer bg-transparent"
                          >
                            <XCircle size={12} /> Reject
                          </button>
                        </>
                      )}

                      {review.status === "approved" && (
                        <button
                          onClick={() => handleAction(review.id, "disable")}
                          className="flex items-center gap-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-lg hover:bg-rose-100 cursor-pointer shadow-xs transition-colors"
                        >
                          <EyeOff size={13} /> Disable
                        </button>
                      )}

                      {review.status === "disabled" && (
                        <button
                          onClick={() => handleAction(review.id, "enable")}
                          className="flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-300 px-3 py-1.5 rounded-lg hover:bg-emerald-100 cursor-pointer shadow-xs transition-colors"
                        >
                          <Eye size={13} /> Enable
                        </button>
                      )}

                      <button
                        onClick={() => handleAction(review.id, "delete")}
                        className="text-red-400 hover:text-red-600 border-none bg-transparent cursor-pointer p-1.5 rounded-lg hover:bg-red-50"
                        title="Delete review"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modal */}
      {selectedReview && (
        <ReviewDetailModal
          review={selectedReview}
          onClose={() => setSelected(null)}
          onAction={handleAction}
        />
      )}
    </div>
  );
}