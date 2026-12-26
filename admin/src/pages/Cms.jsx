import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { cmsAPI, uploadAPI, blogCategoriesAPI, settingsAPI } from "../services/api";
import HomePageSectionManager from "../components/HomePageSectionManager";
import TopOffers from "./TopOffers";

const TABS = ["Home Page", "Pages", "Top Offers", "Blog", "FAQ", "Footer"];

export const HELP_CENTER_FAQ_CATEGORIES = {
  "Orders & Shipping": [
    "Track my order",
    "Shipping options",
    "Delivery times",
    "Order status"
  ],
  "Returns & Refunds": [
    "Return policy",
    "Refund process",
    "Exchange items",
    "Return shipping"
  ],
  "Payment & Pricing": [
    "Payment methods",
    "Pricing info",
    "Coupons & discounts",
    "Billing issues"
  ],
  "Account & Security": [
    "Reset password",
    "Account settings",
    "Security tips",
    "Privacy settings"
  ],
  "Products": [
    "Product info",
    "Size guides",
    "Product care",
    "Availability"
  ],
  "Technical Support": [
    "Website issues",
    "App support",
    "Browser compatibility",
    "Mobile app"
  ]
};

export default function ContentManagement() {
  const [activeTab, setActiveTab] = useState("Home Page");
  const [blogPosts, setBlogPosts] = useState([]);
  const [faqData, setFaqData] = useState([]);

  // Blog Categories & Post states
  const [blogCategories, setBlogCategories] = useState(["Technology", "Fashion", "Lifestyle", "Health", "E-commerce", "Guides"]);
  const [selectedBlogCategoryFilter, setSelectedBlogCategoryFilter] = useState("All");
  const [inlineNewCategory, setInlineNewCategory] = useState("");
  const [showInlineCatInput, setShowInlineCatInput] = useState(false);
  const [showTopCatDropdown, setShowTopCatDropdown] = useState(false);
  const [topNewCategory, setTopNewCategory] = useState("");
  const [uploadingBlogImg, setUploadingBlogImg] = useState(false);
  const [editPost, setEditPost] = useState(null);

  const [newPostData, setNewPostData] = useState({ title: "", excerpt: "", content: "", author: "Admin", image: "", category: "Technology", status: "Published" });
  const [newFaqData, setNewFaqData] = useState({
    question: "",
    answer: "",
    category: "Returns & Refunds",
    subcategory: "Return policy",
    status: "Active"
  });
  const [editFaq, setEditFaq] = useState(null);
  const [faqCategoryFilter, setFaqCategoryFilter] = useState("All");

  const [editBanner, setEditBanner] = useState(null);
  const [createBanner, setCreateBanner] = useState(false);
  const [banners, setBanners] = useState([]);
  const [bannerLoading, setBannerLoading] = useState(false);

  const fetchCMSData = async () => {
    try {
      const [bRes, fRes, catRes] = await Promise.allSettled([
        cmsAPI.getBlogs(),
        cmsAPI.getFaqs(),
        blogCategoriesAPI.getAll(),
      ]);
      if (bRes.status === "fulfilled" && Array.isArray(bRes.value)) {
        setBlogPosts(bRes.value.map(b => ({
          ...b,
          excerpt: b.excerpt || b.summary || (b.content ? b.content.slice(0, 120) + "..." : ""),
          date: new Date(b.createdAt || Date.now()).toLocaleDateString(),
          views: 0,
        })));
      }
      if (fRes.status === "fulfilled" && Array.isArray(fRes.value)) {
        setFaqData(fRes.value);
      }
      if (catRes.status === "fulfilled" && Array.isArray(catRes.value)) {
        const catNames = catRes.value.map(c => typeof c === "string" ? c : c.name).filter(Boolean);
        if (catNames.length > 0) {
          setBlogCategories(catNames);
          if (!newPostData.category) {
            setNewPostData(prev => ({ ...prev, category: catNames[0] }));
          }
        }
      }
    } catch (err) {
      console.error("CMS data fetch error:", err);
    }
  };

  const fetchBanners = async () => {
    setBannerLoading(true);
    try {
      const res = await cmsAPI.getBanners();
      const data = Array.isArray(res) ? res : res.banners || [];
      setBanners(data);
    } catch (err) {
      console.error("CMS banners fetch error:", err);
    } finally {
      setBannerLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
    fetchCMSData();
  }, []);

  const handleCreateBlogSubmit = async () => {
    if (!newPostData.title || !newPostData.content) {
      toast.error("Title and content are required");
      return;
    }
    try {
      await cmsAPI.createBlog(newPostData);
      toast.success("Blog post created successfully");
      setCreatePost(false);
      setNewPostData({ title: "", excerpt: "", content: "", author: "Admin", image: "", category: blogCategories[0] || "General", status: "Published" });
      fetchCMSData();
    } catch (err) {
      toast.error("Failed to create blog post: " + err.message);
    }
  };

  const handleUpdateBlogSubmit = async () => {
    if (!editPost) return;
    if (!editPost.title || !editPost.content) {
      toast.error("Title and content are required");
      return;
    }
    try {
      await cmsAPI.updateBlog(editPost._id, editPost);
      toast.success("Blog post updated successfully");
      setEditPost(null);
      fetchCMSData();
    } catch (err) {
      toast.error("Failed to update blog post: " + err.message);
    }
  };

  const handleDeleteBlog = async (id) => {
    if (!window.confirm("Are you sure you want to delete this blog post?")) return;
    try {
      await cmsAPI.deleteBlog(id);
      toast.success("Blog post deleted");
      fetchCMSData();
    } catch (err) {
      toast.error("Failed to delete blog post: " + err.message);
    }
  };

  const handleAddBlogCategory = async (catName) => {
    const name = (catName || inlineNewCategory).trim();
    if (!name) {
      toast.error("Please enter a category name");
      return;
    }
    if (blogCategories.some(c => c.toLowerCase() === name.toLowerCase())) {
      toast.info("Category already exists");
      return;
    }
    try {
      await blogCategoriesAPI.create(name);
      setBlogCategories(prev => [...prev, name]);
      setNewPostData(prev => ({ ...prev, category: name }));
      if (editPost) setEditPost(prev => ({ ...prev, category: name }));
      setInlineNewCategory("");
      setShowInlineCatInput(false);
      setTopNewCategory("");
      setShowTopCatDropdown(false);
      toast.success(`Category "${name}" added`);
    } catch (err) {
      toast.error(err.message || "Failed to add category");
    }
  };

  const handleImageFileChange = async (e, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file (PNG, JPG, WebP)");
      return;
    }
    setUploadingBlogImg(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = reader.result;
          const res = await uploadAPI.upload(base64);
          const uploadedUrl = res.url || base64;
          if (isEdit) {
            setEditPost(prev => ({ ...prev, image: uploadedUrl }));
          } else {
            setNewPostData(prev => ({ ...prev, image: uploadedUrl }));
          }
          toast.success("Image uploaded!");
        } catch (err) {
          toast.error("Upload failed: " + err.message);
        } finally {
          setUploadingBlogImg(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setUploadingBlogImg(false);
      toast.error("Error reading image file");
    }
  };

  const handleCreateFaqSubmit = async () => {
    if (!newFaqData.question?.trim() || !newFaqData.answer?.trim()) {
      toast.error("Question and answer are required");
      return;
    }
    try {
      await cmsAPI.createFaq({
        ...newFaqData,
        question: newFaqData.question.trim(),
        answer: newFaqData.answer.trim(),
        category: newFaqData.category?.trim() || "Returns & Refunds",
        subcategory: newFaqData.subcategory?.trim() || "",
        status: newFaqData.status || "Active",
      });
      toast.success("FAQ created successfully");
      setAddFaq(false);
      setNewFaqData({
        question: "",
        answer: "",
        category: "Returns & Refunds",
        subcategory: "Return policy",
        status: "Active"
      });
      fetchCMSData();
    } catch (err) {
      toast.error("Failed to create FAQ: " + err.message);
    }
  };

  const handleUpdateFaqSubmit = async () => {
    if (!editFaq || !editFaq.question?.trim() || !editFaq.answer?.trim()) {
      toast.error("Question and answer are required");
      return;
    }
    try {
      await cmsAPI.updateFaq(editFaq._id, {
        question: editFaq.question.trim(),
        answer: editFaq.answer.trim(),
        category: editFaq.category?.trim() || "Returns & Refunds",
        subcategory: editFaq.subcategory?.trim() || "",
        status: editFaq.status || "Active",
      });
      toast.success("FAQ updated successfully");
      setEditFaq(null);
      fetchCMSData();
    } catch (err) {
      toast.error("Failed to update FAQ: " + err.message);
    }
  };

  const handleDeleteFaq = async (id) => {
    if (!window.confirm("Are you sure you want to delete this FAQ?")) return;
    try {
      await cmsAPI.deleteFaq(id);
      toast.success("FAQ deleted");
      fetchCMSData();
    } catch (err) {
      toast.error("Failed to delete FAQ: " + err.message);
    }
  };

  const isFaqActive = (faq) => {
    if (!faq) return false;
    if (typeof faq.status === "string" && faq.status.trim() !== "") {
      return faq.status.trim().toLowerCase() === "active";
    }
    return faq.isActive !== false;
  };

  const handleToggleFaqStatus = async (faq) => {
    try {
      const currentActive = isFaqActive(faq);
      const newStatus = currentActive ? "Inactive" : "Active";
      const updated = await cmsAPI.updateFaq(faq._id, { status: newStatus });
      setFaqData((prev) =>
        prev.map((item) =>
          item._id === faq._id
            ? { ...item, ...(updated && updated._id ? updated : {}), status: newStatus }
            : item
        )
      );
      toast.success(`FAQ ${newStatus === "Active" ? "enabled" : "disabled"} successfully`);
      fetchCMSData();
    } catch (err) {
      toast.error("Failed to update FAQ status: " + err.message);
    }
  };

  const toggleBannerStatus = async (banner) => {
    try {
      await cmsAPI.updateBanner(banner._id, { isActive: !banner.isActive });
      toast.success("Banner status updated");
      fetchBanners();
    } catch (err) {
      toast.error("Failed to toggle banner status: " + err.message);
    }
  };

  const deleteBanner = async (bannerId) => {
    if (!window.confirm("Are you sure you want to delete this banner?")) return;
    try {
      await cmsAPI.deleteBanner(bannerId);
      toast.success("Banner deleted");
      fetchBanners();
    } catch (err) {
      toast.error("Failed to delete banner: " + err.message);
    }
  };
  const [createPost, setCreatePost] = useState(false);
  const [viewPost, setViewPost] = useState(null);
  const [addFaq, setAddFaq] = useState(false);
  const [viewFaq, setViewFaq] = useState(null);

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-4 sm:px-6 sm:py-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-4xl font-bold text-gray-900">Content Management</h1>
          <p className="text-sm sm:text-base text-gray-400 mt-1">Manage website content</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto mb-6">
        <div className="inline-flex items-center bg-white border border-gray-200 rounded-full p-1 gap-1 min-w-max">
          {TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 sm:px-5 py-2 text-sm rounded-full transition-colors ${activeTab === tab ? "text-gray-900 font-bold" : "text-gray-500 hover:text-gray-700 font-normal"}`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Create Post Modal */}
      {createPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 sm:p-8 relative" style={{ maxHeight: "95vh", overflowY: "auto" }}>
            <button onClick={() => setCreatePost(false)} className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 text-xl font-bold">✕</button>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">Create New Blog Post</h2>
            <p className="text-sm text-gray-400 mb-5">Write and publish a new blog post</p>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Post Title <span className="text-red-400">*</span></label>
              <input
                value={newPostData.title}
                onChange={e => setNewPostData({ ...newPostData, title: e.target.value })}
                placeholder="Enter post title"
                className="w-full border-2 border-orange-400 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none placeholder-gray-300"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Author</label>
              <input
                value={newPostData.author || ""}
                onChange={e => setNewPostData({ ...newPostData, author: e.target.value })}
                placeholder="Author name (e.g. Admin, Sarah Jenkins)"
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300 placeholder-gray-300"
              />
            </div>

            {/* Cover Image Upload */}
            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Cover Image (Upload)</label>
              {newPostData.image ? (
                <div className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 p-2 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={newPostData.image} alt="Preview" className="w-14 h-14 object-cover rounded-lg shrink-0 border" />
                    <span className="text-xs text-gray-500 truncate">Image uploaded</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="cursor-pointer text-xs font-semibold px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition">
                      Change
                      <input type="file" accept="image/*" onChange={(e) => handleImageFileChange(e, false)} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewPostData({ ...newPostData, image: "" })}
                      className="text-xs font-semibold px-2.5 py-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 hover:border-orange-400 rounded-xl p-4 cursor-pointer bg-gray-50/50 hover:bg-orange-50/20 transition-all">
                  <input type="file" accept="image/*" onChange={(e) => handleImageFileChange(e, false)} className="hidden" />
                  {uploadingBlogImg ? (
                    <div className="flex items-center gap-2 text-sm text-orange-600 font-semibold py-2">
                      <span className="animate-spin text-lg">⏳</span> Uploading image...
                    </div>
                  ) : (
                    <div className="text-center py-1">
                      <div className="text-2xl mb-1">📷</div>
                      <span className="text-sm font-semibold text-gray-700">Click to upload cover image</span>
                      <p className="text-xs text-gray-400 mt-0.5">PNG, JPG, WebP supported</p>
                    </div>
                  )}
                </label>
              )}
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Excerpt <span className="text-red-400">*</span></label>
              <textarea
                value={newPostData.excerpt}
                onChange={e => setNewPostData({ ...newPostData, excerpt: e.target.value })}
                placeholder="Short description..."
                rows={2}
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none placeholder-gray-300"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Content <span className="text-red-400">*</span></label>
              <textarea
                value={newPostData.content}
                onChange={e => setNewPostData({ ...newPostData, content: e.target.value })}
                placeholder="Post content..."
                rows={4}
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none placeholder-gray-300"
              />
            </div>

            {/* Category & Status */}
            <div className="flex flex-col sm:flex-row gap-4 mb-6">
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Category</label>
                <div className="relative">
                  <select
                    value={showInlineCatInput ? "__create_new__" : newPostData.category}
                    onChange={e => {
                      if (e.target.value === "__create_new__") {
                        setShowInlineCatInput(true);
                      } else {
                        setShowInlineCatInput(false);
                        setNewPostData({ ...newPostData, category: e.target.value });
                      }
                    }}
                    className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-700 bg-white focus:outline-none focus:border-orange-400 appearance-none cursor-pointer"
                  >
                    {blogCategories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                    <option value="__create_new__">+ Create New Category...</option>
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>

                {showInlineCatInput && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="New category name..."
                      value={inlineNewCategory}
                      onChange={e => setInlineNewCategory(e.target.value)}
                      className="flex-1 border border-orange-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddBlogCategory(inlineNewCategory)}
                      className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowInlineCatInput(false); setInlineNewCategory(""); }}
                      className="px-2 py-1.5 text-xs text-gray-500 hover:text-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Status</label>
                <div className="relative">
                  <select
                    value={newPostData.status}
                    onChange={e => setNewPostData({ ...newPostData, status: e.target.value })}
                    className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-700 bg-white focus:outline-none appearance-none cursor-pointer"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Published">Published</option>
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button onClick={() => setCreatePost(false)} className="px-6 py-2.5 text-sm font-semibold text-gray-700 hover:text-gray-900">Cancel</button>
              <button onClick={handleCreateBlogSubmit} className="px-6 py-2.5 text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white rounded-xl transition-colors">Create Post</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Blog Post Modal */}
      {editPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 sm:p-8 relative" style={{ maxHeight: "95vh", overflowY: "auto" }}>
            <button onClick={() => setEditPost(null)} className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 text-xl font-bold">✕</button>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">Edit Blog Post</h2>
            <p className="text-sm text-gray-400 mb-5">Update post content, image, and category</p>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Post Title <span className="text-red-400">*</span></label>
              <input
                value={editPost.title || ""}
                onChange={e => setEditPost({ ...editPost, title: e.target.value })}
                className="w-full border-2 border-orange-400 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Author</label>
              <input
                value={editPost.author || ""}
                onChange={e => setEditPost({ ...editPost, author: e.target.value })}
                placeholder="Author name"
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </div>

            {/* Cover Image Upload / Change */}
            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Cover Image</label>
              {editPost.image ? (
                <div className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 p-2 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={editPost.image} alt="Cover" className="w-14 h-14 object-cover rounded-lg shrink-0 border" />
                    <span className="text-xs text-gray-500 truncate">Current cover image</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="cursor-pointer text-xs font-semibold px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition">
                      Change
                      <input type="file" accept="image/*" onChange={(e) => handleImageFileChange(e, true)} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => setEditPost({ ...editPost, image: "" })}
                      className="text-xs font-semibold px-2.5 py-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 hover:border-orange-400 rounded-xl p-4 cursor-pointer bg-gray-50/50 hover:bg-orange-50/20 transition-all">
                  <input type="file" accept="image/*" onChange={(e) => handleImageFileChange(e, true)} className="hidden" />
                  {uploadingBlogImg ? (
                    <div className="flex items-center gap-2 text-sm text-orange-600 font-semibold py-2">
                      <span className="animate-spin text-lg">⏳</span> Uploading image...
                    </div>
                  ) : (
                    <div className="text-center py-1">
                      <div className="text-2xl mb-1">📷</div>
                      <span className="text-sm font-semibold text-gray-700">Click to upload cover image</span>
                      <p className="text-xs text-gray-400 mt-0.5">PNG, JPG, WebP supported</p>
                    </div>
                  )}
                </label>
              )}
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Excerpt</label>
              <textarea
                value={editPost.excerpt || ""}
                onChange={e => setEditPost({ ...editPost, excerpt: e.target.value })}
                rows={2}
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none resize-none"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Content <span className="text-red-400">*</span></label>
              <textarea
                value={editPost.content || ""}
                onChange={e => setEditPost({ ...editPost, content: e.target.value })}
                rows={4}
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none resize-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-4 mb-6">
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Category</label>
                <div className="relative">
                  <select
                    value={showInlineCatInput ? "__create_new__" : (editPost.category || blogCategories[0] || "General")}
                    onChange={e => {
                      if (e.target.value === "__create_new__") {
                        setShowInlineCatInput(true);
                      } else {
                        setShowInlineCatInput(false);
                        setEditPost({ ...editPost, category: e.target.value });
                      }
                    }}
                    className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-700 bg-white focus:outline-none focus:border-orange-400 appearance-none cursor-pointer"
                  >
                    {blogCategories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                    <option value="__create_new__">+ Create New Category...</option>
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>

                {showInlineCatInput && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="New category name..."
                      value={inlineNewCategory}
                      onChange={e => setInlineNewCategory(e.target.value)}
                      className="flex-1 border border-orange-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddBlogCategory(inlineNewCategory)}
                      className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowInlineCatInput(false); setInlineNewCategory(""); }}
                      className="px-2 py-1.5 text-xs text-gray-500 hover:text-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Status</label>
                <div className="relative">
                  <select
                    value={editPost.status === "Published" || editPost.status === "published" ? "Published" : "Draft"}
                    onChange={e => setEditPost({ ...editPost, status: e.target.value })}
                    className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-700 bg-white focus:outline-none appearance-none cursor-pointer"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Published">Published</option>
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button onClick={() => setEditPost(null)} className="px-6 py-2.5 text-sm font-semibold text-gray-700 hover:text-gray-900">Cancel</button>
              <button onClick={handleUpdateBlogSubmit} className="px-6 py-2.5 text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white rounded-xl transition-colors">Save Changes</button>
            </div>
          </div>
        </div>
      )}

      {/* Home Page Tab */}
      {activeTab === "Home Page" && (
        <HomePageSectionManager />
      )}

      {/* Top Offers Tab */}
      {activeTab === "Top Offers" && (
        <TopOffers />
      )}

      {/* Blog Tab */}
      {activeTab === "Blog" && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
            <div>
              <h2 className="text-xl font-semibold text-gray-800">Blog Posts</h2>
              <p className="text-xs text-gray-400 mt-0.5">Manage articles, cover images, and categories</p>
            </div>
            <div className="flex items-center gap-2 relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowTopCatDropdown(v => !v)}
                  className="flex items-center gap-1.5 border border-orange-200 hover:border-orange-400 text-orange-600 text-sm font-semibold px-3 py-2 rounded-lg transition-colors"
                >
                  <span>+</span>
                  <span>Category</span>
                </button>
                {showTopCatDropdown && (
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-gray-200 rounded-xl shadow-xl p-3.5 z-40">
                    <div className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                      Blog Categories
                    </div>
                    <div className="relative mb-2.5">
                      <select
                        value={selectedBlogCategoryFilter}
                        onChange={e => setSelectedBlogCategoryFilter(e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-700 bg-white focus:outline-none focus:border-orange-400 appearance-none cursor-pointer"
                      >
                        <option value="All">All Categories ({blogCategories.length})</option>
                        {blogCategories.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                      <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                    <div className="border-t border-gray-100 pt-2.5">
                      <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                        Create New Category
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="e.g. Health & Wellness"
                          value={topNewCategory}
                          onChange={e => setTopNewCategory(e.target.value)}
                          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleAddBlogCategory(topNewCategory); } }}
                          className="flex-1 min-w-0 bg-white border border-orange-300 rounded-lg px-2.5 py-1.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-orange-300"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddBlogCategory(topNewCategory)}
                          className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <button
                onClick={() => setCreatePost(true)}
                className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors"
              >
                <span className="text-base font-bold">+</span>
                <span>New Post</span>
              </button>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-4 border-b border-gray-100">
            {["All", ...blogCategories].map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedBlogCategoryFilter(cat)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full transition-all shrink-0 ${
                  selectedBlogCategoryFilter === cat
                    ? "bg-orange-500 text-white shadow-sm"
                    : "bg-gray-100 hover:bg-gray-200 text-gray-600"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Posts List */}
          {(() => {
            const filtered = blogPosts.filter(p =>
              selectedBlogCategoryFilter === "All" || p.category === selectedBlogCategoryFilter
            );

            if (filtered.length === 0) {
              return (
                <div className="py-12 text-center text-gray-400">
                  <div className="text-3xl mb-2">📝</div>
                  <p className="font-medium text-gray-600">No blog posts found</p>
                  <p className="text-xs text-gray-400 mt-1">Create your first blog post to get started</p>
                </div>
              );
            }

            return (
              <div className="divide-y divide-gray-100">
                {filtered.map((post, i) => (
                  <div key={post._id || i} className="py-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1 min-w-0">
                      {post.image ? (
                        <img
                          src={post.image}
                          alt={post.title}
                          className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-xl border border-gray-200 shrink-0 bg-gray-50 shadow-sm"
                        />
                      ) : (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-gray-400 text-2xl shrink-0">
                          📰
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="text-base font-bold text-gray-900 truncate">{post.title}</h3>
                          <span className={`inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            post.status === "Published" || post.status === "published" ? "bg-green-500 text-white" : "bg-orange-400 text-white"
                          }`}>
                            {post.status}
                          </span>
                        </div>
                        <p className="text-sm text-gray-500 line-clamp-2 mb-2">{post.excerpt || post.content}</p>
                        <div className="flex items-center gap-2 text-xs text-gray-400 flex-wrap">
                          <span>By {post.author || "Admin"}</span>
                          <span>•</span>
                          <span>{post.date}</span>
                          <span>•</span>
                          <span className="bg-orange-50 text-orange-600 border border-orange-200 font-semibold px-2.5 py-0.5 rounded-full">
                            {post.category || "General"}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <ActionBtn icon={<EditIcon />} label="Edit" onClick={() => setEditPost(post)} />
                      <button
                        onClick={() => handleDeleteBlog(post._id)}
                        className="flex items-center border border-gray-200 hover:border-red-300 hover:bg-red-50 bg-white text-red-400 hover:text-red-600 transition-colors p-2 rounded-lg"
                        title="Delete post"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* Edit FAQ Modal */}
      {editFaq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 sm:p-8 relative" style={{ maxHeight: "95vh", overflowY: "auto" }}>
            <button onClick={() => setEditFaq(null)} className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 text-xl font-bold">✕</button>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">Edit FAQ</h2>
            <p className="text-sm text-gray-400 mb-5">Update question, answer, category, and subcategory</p>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Question <span className="text-red-400">*</span></label>
              <input
                value={editFaq.question || ""}
                onChange={e => setEditFaq({ ...editFaq, question: e.target.value })}
                className="w-full border-2 border-orange-400 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Answer <span className="text-red-400">*</span></label>
              <textarea
                value={editFaq.answer || ""}
                onChange={e => setEditFaq({ ...editFaq, answer: e.target.value })}
                rows={4}
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Category <span className="text-red-400">*</span></label>
                <div className="relative">
                  <select
                    value={editFaq.category || Object.keys(HELP_CENTER_FAQ_CATEGORIES)[0]}
                    onChange={e => {
                      const newCat = e.target.value;
                      const subList = HELP_CENTER_FAQ_CATEGORIES[newCat] || [];
                      setEditFaq({
                        ...editFaq,
                        category: newCat,
                        subcategory: subList[0] || ""
                      });
                    }}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm text-gray-700 bg-white focus:outline-none appearance-none"
                  >
                    {Object.keys(HELP_CENTER_FAQ_CATEGORIES).map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Subcategory</label>
                <div className="relative">
                  <select
                    value={editFaq.subcategory || ""}
                    onChange={e => setEditFaq({ ...editFaq, subcategory: e.target.value })}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm text-gray-700 bg-white focus:outline-none appearance-none"
                  >
                    <option value="">-- None / General --</option>
                    {(HELP_CENTER_FAQ_CATEGORIES[editFaq.category] || []).map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between mb-6">
              <label className="text-sm font-semibold text-gray-700">Active Status</label>
              <button
                type="button"
                onClick={() => setEditFaq(p => ({ ...p, status: p.status === "Active" ? "Inactive" : "Active" }))}
                className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer ${
                  editFaq.status === "Active" ? "bg-orange-500" : "bg-gray-300"
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                  editFaq.status === "Active" ? "right-0.5" : "left-0.5"
                }`} />
              </button>
            </div>

            <div className="flex justify-end gap-3">
              <button onClick={() => setEditFaq(null)} className="px-6 py-2.5 text-sm font-semibold text-gray-700 hover:text-gray-900">Cancel</button>
              <button onClick={handleUpdateFaqSubmit} className="px-6 py-2.5 text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white rounded-xl transition-colors">Save Changes</button>
            </div>
          </div>
        </div>
      )}

      {/* Add FAQ Modal */}
      {addFaq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 sm:p-8 relative" style={{ maxHeight: "95vh", overflowY: "auto" }}>
            <button onClick={() => setAddFaq(false)} className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 text-xl font-bold">✕</button>
            <h2 className="text-3xl font-bold text-gray-900 mb-1">Add New FAQ</h2>
            <p className="text-sm text-gray-400 mb-5">Create a frequently asked question with category and subcategory</p>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Question <span className="text-red-400">*</span></label>
              <input
                value={newFaqData.question}
                onChange={e => setNewFaqData({ ...newFaqData, question: e.target.value })}
                placeholder="e.g. How does the return policy work ?"
                className="w-full border-2 border-orange-400 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none placeholder-gray-300"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Answer <span className="text-red-400">*</span></label>
              <textarea
                value={newFaqData.answer}
                onChange={e => setNewFaqData({ ...newFaqData, answer: e.target.value })}
                placeholder="Enter detailed answer..."
                rows={4}
                className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none placeholder-gray-300"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Category <span className="text-red-400">*</span></label>
                <div className="relative">
                  <select
                    value={newFaqData.category}
                    onChange={e => {
                      const newCat = e.target.value;
                      const subList = HELP_CENTER_FAQ_CATEGORIES[newCat] || [];
                      setNewFaqData({
                        ...newFaqData,
                        category: newCat,
                        subcategory: subList[0] || ""
                      });
                    }}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm text-gray-700 bg-white focus:outline-none appearance-none"
                  >
                    {Object.keys(HELP_CENTER_FAQ_CATEGORIES).map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Subcategory</label>
                <div className="relative">
                  <select
                    value={newFaqData.subcategory}
                    onChange={e => setNewFaqData({ ...newFaqData, subcategory: e.target.value })}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm text-gray-700 bg-white focus:outline-none appearance-none"
                  >
                    <option value="">-- None / General --</option>
                    {(HELP_CENTER_FAQ_CATEGORIES[newFaqData.category] || []).map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                  <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between mb-6">
              <label className="text-sm font-semibold text-gray-700">Active</label>
              <button
                type="button"
                onClick={() => setNewFaqData(p => ({ ...p, status: p.status === "Active" ? "Inactive" : "Active" }))}
                className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer ${
                  newFaqData.status === "Active" ? "bg-orange-500" : "bg-gray-300"
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                  newFaqData.status === "Active" ? "right-0.5" : "left-0.5"
                }`} />
              </button>
            </div>

            <div className="flex justify-end gap-3">
              <button onClick={() => setAddFaq(false)} className="px-6 py-2.5 text-sm font-semibold text-gray-700 hover:text-gray-900">Cancel</button>
              <button onClick={handleCreateFaqSubmit} className="px-6 py-2.5 text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white rounded-xl transition-colors">Add FAQ</button>
            </div>
          </div>
        </div>
      )}

      {/* FAQ Tab */}
      {activeTab === "FAQ" && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
            <div>
              <h2 className="text-xl font-semibold text-gray-800">Frequently Asked Questions</h2>
              <p className="text-xs text-gray-400 mt-0.5">Manage Help Center questions, categories, and subcategories</p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="relative">
                <select
                  value={faqCategoryFilter}
                  onChange={e => setFaqCategoryFilter(e.target.value)}
                  className="border border-gray-200 rounded-lg px-3 py-2 text-xs font-semibold text-gray-700 bg-white focus:outline-none appearance-none pr-8 cursor-pointer"
                >
                  <option value="All">All Categories</option>
                  {Object.keys(HELP_CENTER_FAQ_CATEGORIES).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              <button onClick={() => setAddFaq(true)} className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors self-start sm:self-auto shadow-sm">
                <span className="text-base font-bold">+</span>
                <span>Add FAQ</span>
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            {faqData
              .filter(faq => {
                if (faqCategoryFilter === "All") return true;
                return (faq.category || "").toLowerCase() === faqCategoryFilter.toLowerCase();
              })
              .map((faq, i) => (
                <div key={faq._id || i} className="border border-gray-100 hover:border-gray-200 rounded-xl p-4 flex items-start gap-3 bg-white shadow-xs transition-all">
                  <div className="shrink-0 w-9 h-9 rounded-full bg-orange-50 flex items-center justify-center mt-0.5">
                    <svg className="w-5 h-5 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <h3 className="text-sm sm:text-base font-bold text-gray-900">{faq.question}</h3>
                          <span className="bg-orange-50 text-orange-700 border border-orange-200 text-xs font-semibold px-2.5 py-0.5 rounded-md">
                            {faq.category || "General"}
                          </span>
                          {faq.subcategory && (
                            <span className="bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium px-2 py-0.5 rounded-md">
                              {faq.subcategory}
                            </span>
                          )}
                          <button
                            onClick={() => handleToggleFaqStatus(faq)}
                            title="Click to toggle status"
                            className={`text-xs font-bold px-3 py-1 rounded-full transition-all cursor-pointer border shadow-xs ${
                              isFaqActive(faq)
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100"
                                : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                            }`}
                          >
                            {isFaqActive(faq) ? "Active (Enabled)" : "Inactive (Disabled)"}
                          </button>
                        </div>
                        <p className="text-sm text-gray-500 leading-relaxed">{faq.answer}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button onClick={() => setEditFaq(faq)} className="flex items-center border border-gray-200 hover:border-orange-300 bg-white text-gray-500 hover:text-orange-600 transition-colors p-1.5 rounded-lg" title="Edit FAQ">
                          <EditIcon />
                        </button>
                        <button onClick={() => handleDeleteFaq(faq._id || faq.id)} className="flex items-center border border-gray-200 hover:border-red-300 bg-white text-red-400 hover:text-red-600 transition-colors p-1.5 rounded-lg" title="Delete FAQ">
                          <TrashIcon />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            {faqData.filter(faq => faqCategoryFilter === "All" || (faq.category || "").toLowerCase() === faqCategoryFilter.toLowerCase()).length === 0 && (
              <div className="text-center py-10 text-gray-400 text-sm">
                No FAQs found for category "{faqCategoryFilter}". Click "+ Add FAQ" to create one.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Static & Legal Policy Pages CMS Tab */}
      {activeTab === "Pages" && <PagesManager />}

      {/* Footer Management Tab */}
      {activeTab === "Footer" && <FooterManager />}

    </div>
  );
}

function StatusDropdown({ status }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(status === "published" ? "Published" : "Draft");
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-700 bg-white flex items-center justify-between hover:border-gray-300 transition-colors"
      >
        <span>{selected}</span>
        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="admin-dropdown-scroll absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-30 max-h-56 py-1">
          {["Draft", "Published"].map(option => (
            <button
              key={option}
              onClick={() => { setSelected(option); setOpen(false); }}
              className={`w-full flex items-center justify-between px-4 py-3 text-base transition-colors ${selected === option ? "bg-orange-50 text-orange-500 font-semibold" : "text-gray-700 hover:bg-gray-50"}`}
            >
              <span>{option}</span>
              {selected === option && (
                <svg className="w-4 h-4 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  return status === "published" ? (
    <span className="inline-flex items-center gap-2 bg-green-500 text-white text-sm font-semibold px-3 py-1.5 rounded-full">
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="7" stroke="white" strokeWidth="1.5" />
        <path d="M5 8l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      published
    </span>
  ) : (
    <span className="inline-flex items-center gap-2 bg-orange-400 text-white text-sm font-semibold px-3 py-1.5 rounded-full">
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="7" stroke="white" strokeWidth="1.5" />
        <path d="M8 4.5V8l2.5 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      draft
    </span>
  );
}

function ActionBtn({ icon, label, onClick }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-orange-600 border border-gray-200 hover:border-orange-300 bg-white px-3 py-1.5 rounded-lg transition-colors font-medium">
      {icon}
      <span>{label}</span>
    </button>
  );
}

function CreateBannerModal({ onClose, onSuccess }) {
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [image, setImage] = useState("");
  const [mobileImage, setMobileImage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      if (res?.url) setImage(res.url);
      toast.success("Desktop image uploaded successfully");
    } catch (err) {
      toast.error("Failed to upload image: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleMobileFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMobile(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      if (res?.url) setMobileImage(res.url);
      toast.success("Mobile banner image uploaded successfully");
    } catch (err) {
      toast.error("Failed to upload mobile image: " + err.message);
    } finally {
      setUploadingMobile(false);
    }
  };

  const handleSubmit = async () => {
    if (!title || !image) {
      toast.error("Please provide a title and image");
      return;
    }
    setLoading(true);
    try {
      await cmsAPI.createBanner({ title, link: link || "/", image, mobileImage: mobileImage || "", isActive });
      toast.success("Banner created successfully");
      onSuccess();
    } catch (err) {
      toast.error("Failed to create banner: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 sm:p-8 relative" style={{ maxHeight: "95vh", overflowY: "auto" }}>
        <button onClick={onClose} className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 text-xl font-bold">✕</button>
        <h2 className="text-3xl font-bold text-gray-900 mb-1">Create New Banner</h2>
        <p className="text-sm text-gray-400 mb-5">Add a promotional banner to your website</p>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Banner Title <span className="text-red-400">*</span></label>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Enter banner title"
            className="w-full border-2 border-orange-400 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none placeholder-gray-300" />
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Desktop Banner Image <span className="text-red-400">*</span></label>
          <label className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white flex items-center gap-2 cursor-pointer hover:border-gray-300">
            <span>{uploading ? "Uploading..." : "Choose Desktop Image File"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} disabled={uploading} />
          </label>
          {image && (
            <div className="mt-2 relative w-full h-32 rounded-lg overflow-hidden border border-gray-200">
              <img src={image} alt="Preview" className="w-full h-full object-cover" />
            </div>
          )}
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Mobile Banner Image <span className="text-xs font-normal text-gray-400">(Optional — portrait/square for mobile)</span></label>
          <label className="w-full border border-dashed border-orange-300 rounded-lg px-4 py-2.5 text-sm text-gray-600 bg-orange-50/30 flex items-center justify-between cursor-pointer hover:border-orange-400">
            <span>{uploadingMobile ? "Uploading mobile image..." : "Choose Mobile Image File"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleMobileFileChange} disabled={uploadingMobile} />
          </label>
          {mobileImage && (
            <div className="mt-2 relative w-full h-32 rounded-lg overflow-hidden border border-gray-200">
              <img src={mobileImage} alt="Mobile Preview" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setMobileImage("")}
                className="absolute top-2 right-2 bg-black/65 text-white text-xs px-2 py-0.5 rounded"
              >
                Remove
              </button>
            </div>
          )}
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Link URL</label>
          <input value={link} onChange={e => setLink(e.target.value)} placeholder="/products"
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300 placeholder-gray-300" />
        </div>

        <div className="flex items-center justify-between mb-6">
          <label className="text-base font-semibold text-gray-700">Active</label>
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => setIsActive(!isActive)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              isActive ? "bg-orange-500 shadow-sm" : "bg-slate-300"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                isActive ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-2.5 text-sm font-semibold text-gray-700 hover:text-gray-900">Cancel</button>
          <button onClick={handleSubmit} disabled={loading || uploading} className="px-6 py-2.5 text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white rounded-xl transition-colors disabled:opacity-50">
            {loading ? "Creating..." : "Create Banner"}
          </button>
        </div>
      </div>
    </div>
  );
}

function EditBannerModal({ banner, onClose, onSuccess }) {
  const [title, setTitle] = useState(banner.title || "");
  const [link, setLink] = useState(banner.link || "");
  const [image, setImage] = useState(banner.image || "");
  const [mobileImage, setMobileImage] = useState(banner.mobileImage || "");
  const [uploading, setUploading] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isActive, setIsActive] = useState(banner.isActive !== false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      if (res?.url) setImage(res.url);
      toast.success("Desktop image uploaded successfully");
    } catch (err) {
      toast.error("Failed to upload image: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleMobileFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMobile(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      if (res?.url) setMobileImage(res.url);
      toast.success("Mobile banner image uploaded successfully");
    } catch (err) {
      toast.error("Failed to upload mobile image: " + err.message);
    } finally {
      setUploadingMobile(false);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await cmsAPI.updateBanner(banner._id, { title, link, image, mobileImage: mobileImage || "", isActive });
      toast.success("Banner updated successfully");
      onSuccess();
    } catch (err) {
      toast.error("Failed to update banner: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 sm:p-8 relative" style={{ maxHeight: "95vh", overflowY: "auto" }}>
        <button onClick={onClose} className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 text-xl font-bold">✕</button>
        <h2 className="text-3xl font-bold text-gray-900 mb-1">Edit Banner</h2>
        <p className="text-sm text-gray-400 mb-5">Update banner details</p>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Banner Title</label>
          <input value={title} onChange={e => setTitle(e.target.value)}
            className="w-full border-2 border-orange-400 rounded-lg px-4 py-2.5 text-base text-gray-800 bg-white focus:outline-none" />
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Desktop Banner Image</label>
          <label className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white flex items-center gap-2 cursor-pointer hover:border-gray-300">
            <span>{uploading ? "Uploading..." : "Change Desktop Image File"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} disabled={uploading} />
          </label>
          {image && (
            <div className="mt-2 relative w-full h-32 rounded-lg overflow-hidden border border-gray-200">
              <img src={image} alt="Preview" className="w-full h-full object-cover" />
            </div>
          )}
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Mobile Banner Image <span className="text-xs font-normal text-gray-400">(Optional — portrait/square for mobile)</span></label>
          <label className="w-full border border-dashed border-orange-300 rounded-lg px-4 py-2.5 text-sm text-gray-600 bg-orange-50/30 flex items-center justify-between cursor-pointer hover:border-orange-400">
            <span>{uploadingMobile ? "Uploading mobile image..." : mobileImage ? "Change Mobile Image File" : "Choose Mobile Image File"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleMobileFileChange} disabled={uploadingMobile} />
          </label>
          {mobileImage && (
            <div className="mt-2 relative w-full h-32 rounded-lg overflow-hidden border border-gray-200">
              <img src={mobileImage} alt="Mobile Preview" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setMobileImage("")}
                className="absolute top-2 right-2 bg-black/65 text-white text-xs px-2 py-0.5 rounded"
              >
                Remove
              </button>
            </div>
          )}
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Link URL</label>
          <input value={link} onChange={e => setLink(e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300" />
        </div>

        <div className="flex items-center justify-between mb-6">
          <label className="text-base font-semibold text-gray-700">Active</label>
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => setIsActive(!isActive)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              isActive ? "bg-orange-500 shadow-sm" : "bg-slate-300"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                isActive ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-2.5 text-sm font-semibold text-gray-700 hover:text-gray-900">Cancel</button>
          <button onClick={handleSubmit} disabled={loading || uploading} className="px-6 py-2.5 text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white rounded-xl transition-colors disabled:opacity-50">
            {loading ? "Updating..." : "Update Banner"}
          </button>
        </div>
      </div>
    </div>
  );
}

function BannerCard({ banner, onEdit, onToggle, onDelete }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const active = banner.isActive !== false && banner.status !== "inactive";
  return (
    <div className="border border-gray-200 rounded-xl overflow-visible relative">
      <div className="relative bg-gray-100 h-44 flex items-center justify-center rounded-t-xl overflow-hidden">
        {banner.image ? (
          <img src={banner.image} alt={banner.title} className="w-full h-full object-cover" />
        ) : (
          <svg className="w-14 h-14 text-orange-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        )}
        <span className={`absolute top-3 right-3 text-white text-xs font-semibold px-3 py-1 rounded-full ${active ? "bg-green-500" : "bg-red-400"}`}>
          {active ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between mb-2 relative">
          <h3 className="text-base font-bold text-gray-900">{banner.title}</h3>
          <div className="relative">
            <button onClick={() => setMenuOpen(!menuOpen)} className="text-gray-400 hover:text-gray-600 p-1">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
              </svg>
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-40 bg-white border border-gray-200 rounded-xl shadow-lg z-20 overflow-hidden">
                <button onClick={() => { setMenuOpen(false); onEdit(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                  Edit
                </button>
                <button onClick={() => { setMenuOpen(false); onToggle(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                  {active ? "Deactivate" : "Activate"}
                </button>
                <button onClick={() => { setMenuOpen(false); onDelete(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 transition-colors">
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-sm text-gray-500 mb-1.5">
          <span className="font-mono">{banner.link || "/"}</span>
        </div>
      </div>
    </div>
  );
}



const DEFAULT_QUICK_LINKS = [
  { id: "ql-1", label: "Shop All Products", url: "/products", show: true },
  { id: "ql-2", label: "My Account", url: "/account", show: true },
  { id: "ql-3", label: "Track Order", url: "/orders", show: true },
  { id: "ql-4", label: "Wishlist", url: "/wishlist", show: true },
  { id: "ql-5", label: "Rewards Program", url: "/account?tab=rewards", show: true },
];

const DEFAULT_CUSTOMER_SERVICE_LINKS = [
  { id: "cs-1", label: "Help Center", url: "/help-center", show: true },
  { id: "cs-2", label: "Blog & Guides", url: "/blog", show: true },
  { id: "cs-3", label: "Shipping Info", url: "/shipping-info", show: true },
  { id: "cs-4", label: "Returns & Refunds", url: "/returns-refunds", show: true },
  { id: "cs-5", label: "Privacy Policy", url: "/privacy-policy", show: true },
  { id: "cs-6", label: "Terms & Conditions", url: "/terms-conditions", show: true },
];

const DEFAULT_BOTTOM_LINKS = [
  { id: "bl-1", label: "Privacy", url: "/privacy-policy", show: true },
  { id: "bl-2", label: "Terms", url: "/terms-conditions", show: true },
  { id: "bl-3", label: "Help", url: "/help-center", show: true },
];

function ToggleSwitch({ checked, onChange, label, size = "md", disabled = false }) {
  const isSm = size === "sm";
  return (
    <div
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!disabled && onChange) onChange(!checked);
      }}
      className={`inline-flex items-center gap-2 select-none cursor-pointer group shrink-0 ${
        disabled ? "opacity-50 cursor-not-allowed pointer-events-none" : ""
      }`}
    >
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        disabled={disabled}
        className={`relative inline-flex shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-orange-400/40 ${
          isSm ? "h-5 w-9" : "h-6 w-11"
        } ${checked ? "bg-orange-500 shadow-xs" : "bg-gray-300 hover:bg-gray-400"}`}
      >
        <span
          className={`pointer-events-none inline-block transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
            isSm
              ? checked
                ? "h-4 w-4 translate-x-4"
                : "h-4 w-4 translate-x-0"
              : checked
              ? "h-5 w-5 translate-x-5"
              : "h-5 w-5 translate-x-0"
          }`}
        />
      </button>
      {label && (
        <span
          className={`${
            isSm ? "text-[11px] min-w-[38px]" : "text-xs min-w-[48px]"
          } font-semibold transition-colors select-none ${
            checked ? "text-gray-800" : "text-gray-400"
          }`}
        >
          {label}
        </span>
      )}
    </div>
  );
}

function FooterManager() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [form, setForm] = useState({
    // Newsletter
    footerShowNewsletter: true,
    footerNewsletterTitle: "📧 Subscribe to Our Newsletter",
    footerNewsletterSubtitle: "Get the latest deals and exclusive offers delivered to your inbox",
    footerNewsletterPlaceholder: "Enter your email",
    footerNewsletterButton: "Subscribe",

    // Logo & About
    footerLogo: "",
    footerShowLogo: true,
    footerAbout: "Your trusted marketplace for premium products. Quality guaranteed, delivered with care.",
    footerShowAbout: true,

    // Social Media
    footerShowSocial: true,
    footerFacebook: "https://facebook.com",
    footerShowFacebook: true,
    footerTwitter: "https://twitter.com",
    footerShowTwitter: true,
    footerInstagram: "https://instagram.com",
    footerShowInstagram: true,
    footerYoutube: "https://youtube.com",
    footerShowYoutube: true,

    // Quick Links
    footerShowQuickLinks: true,
    footerQuickLinksTitle: "Quick Links",
    footerQuickLinks: DEFAULT_QUICK_LINKS,

    // Customer Service
    footerShowCustomerService: true,
    footerCustomerServiceTitle: "Customer Service",
    footerCustomerServiceLinks: DEFAULT_CUSTOMER_SERVICE_LINKS,

    // Contact Us
    footerShowContact: true,
    footerContactTitle: "Contact Us",
    footerAddress: "Apartment 1402, Boulevard Plaza Tower 1",
    footerShowAddress: true,
    footerPhone: "+1 (555) 123-45690",
    footerShowPhone: true,
    footerWhatsappNumber: "+971500000000",
    footerShowWhatsapp: true,
    footerEmail: "support@naashyol.com",
    footerShowEmail: true,

    // Bottom Bar & Developer Credit
    footerShowBottomBar: true,
    footerCredit: "Designed and Developed by SciPy Technologies",
    footerShowCredit: true,
    footerCopyright: "NAASHYOL. All rights reserved.",
    footerShowCopyright: true,
    footerShowBottomLinks: true,
    footerBottomLinks: DEFAULT_BOTTOM_LINKS,
  });

  useEffect(() => {
    (async () => {
      try {
        const res = await settingsAPI.get();
        if (res) {
          setForm((prev) => ({
            ...prev,
            // Newsletter
            footerShowNewsletter: res.footerShowNewsletter !== undefined ? res.footerShowNewsletter : prev.footerShowNewsletter,
            footerNewsletterTitle: res.footerNewsletterTitle || prev.footerNewsletterTitle,
            footerNewsletterSubtitle: res.footerNewsletterSubtitle || prev.footerNewsletterSubtitle,
            footerNewsletterPlaceholder: res.footerNewsletterPlaceholder || prev.footerNewsletterPlaceholder,
            footerNewsletterButton: res.footerNewsletterButton || prev.footerNewsletterButton,

            // Logo & About
            footerLogo: res.footerLogo || res.storeLogo || prev.footerLogo,
            footerShowLogo: res.footerShowLogo !== undefined ? res.footerShowLogo : prev.footerShowLogo,
            footerAbout: res.footerAbout || prev.footerAbout,
            footerShowAbout: res.footerShowAbout !== undefined ? res.footerShowAbout : prev.footerShowAbout,

            // Social
            footerShowSocial: res.footerShowSocial !== undefined ? res.footerShowSocial : prev.footerShowSocial,
            footerFacebook: res.footerFacebook || prev.footerFacebook,
            footerShowFacebook: res.footerShowFacebook !== undefined ? res.footerShowFacebook : prev.footerShowFacebook,
            footerTwitter: res.footerTwitter || prev.footerTwitter,
            footerShowTwitter: res.footerShowTwitter !== undefined ? res.footerShowTwitter : prev.footerShowTwitter,
            footerInstagram: res.footerInstagram || prev.footerInstagram,
            footerShowInstagram: res.footerShowInstagram !== undefined ? res.footerShowInstagram : prev.footerShowInstagram,
            footerYoutube: res.footerYoutube || prev.footerYoutube,
            footerShowYoutube: res.footerShowYoutube !== undefined ? res.footerShowYoutube : prev.footerShowYoutube,

            // Quick Links
            footerShowQuickLinks: res.footerShowQuickLinks !== undefined ? res.footerShowQuickLinks : prev.footerShowQuickLinks,
            footerQuickLinksTitle: res.footerQuickLinksTitle || prev.footerQuickLinksTitle,
            footerQuickLinks: Array.isArray(res.footerQuickLinks) && res.footerQuickLinks.length > 0 ? res.footerQuickLinks : prev.footerQuickLinks,

            // Customer Service
            footerShowCustomerService: res.footerShowCustomerService !== undefined ? res.footerShowCustomerService : prev.footerShowCustomerService,
            footerCustomerServiceTitle: res.footerCustomerServiceTitle || prev.footerCustomerServiceTitle,
            footerCustomerServiceLinks: Array.isArray(res.footerCustomerServiceLinks) && res.footerCustomerServiceLinks.length > 0 ? res.footerCustomerServiceLinks : prev.footerCustomerServiceLinks,

            // Contact
            footerShowContact: res.footerShowContact !== undefined ? res.footerShowContact : prev.footerShowContact,
            footerContactTitle: res.footerContactTitle || prev.footerContactTitle,
            footerAddress: res.footerAddress || res.storeAddress || prev.footerAddress,
            footerShowAddress: res.footerShowAddress !== undefined ? res.footerShowAddress : prev.footerShowAddress,
            footerPhone: res.footerPhone || res.storePhone || prev.footerPhone,
            footerShowPhone: res.footerShowPhone !== undefined ? res.footerShowPhone : prev.footerShowPhone,
            footerWhatsappNumber: res.footerWhatsappNumber || res.whatsappNumber || prev.footerWhatsappNumber,
            footerShowWhatsapp: res.footerShowWhatsapp !== undefined ? res.footerShowWhatsapp : prev.footerShowWhatsapp,
            footerEmail: res.supportEmail || res.footerEmail || res.storeEmail || prev.footerEmail,
            footerShowEmail: res.footerShowEmail !== undefined ? res.footerShowEmail : prev.footerShowEmail,

            // Bottom Bar
            footerShowBottomBar: res.footerShowBottomBar !== undefined ? res.footerShowBottomBar : prev.footerShowBottomBar,
            footerCredit: res.footerCredit !== undefined ? res.footerCredit : prev.footerCredit,
            footerShowCredit: res.footerShowCredit !== undefined ? res.footerShowCredit : prev.footerShowCredit,
            footerCopyright: res.footerCopyright || prev.footerCopyright,
            footerShowCopyright: res.footerShowCopyright !== undefined ? res.footerShowCopyright : prev.footerShowCopyright,
            footerShowBottomLinks: res.footerShowBottomLinks !== undefined ? res.footerShowBottomLinks : prev.footerShowBottomLinks,
            footerBottomLinks: Array.isArray(res.footerBottomLinks) && res.footerBottomLinks.length > 0 ? res.footerBottomLinks : prev.footerBottomLinks,
          }));
        }
      } catch (err) {
        console.error("Failed to load footer settings:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      const url = res.url || res.imageUrl || (typeof res === "string" ? res : "");
      if (url) {
        setForm((prev) => ({ ...prev, footerLogo: url }));
        toast.success("Footer logo uploaded successfully!");
      } else {
        throw new Error("No URL returned from upload");
      }
    } catch (err) {
      toast.error("Failed to upload logo: " + (err.message || "Upload failed"));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSaving(true);
    try {
      await settingsAPI.update({
        ...form,
        supportEmail: form.footerEmail,
        footerEmail: form.footerEmail,
      });
      toast.success("Footer settings saved successfully!");
    } catch (err) {
      toast.error("Failed to save footer settings: " + (err.message || "Failed to save"));
    } finally {
      setSaving(false);
    }
  };

  // Quick Links Helpers
  const addQuickLink = () => {
    const newLink = {
      id: "ql-" + Date.now(),
      label: "New Link",
      url: "/",
      show: true,
    };
    setForm((prev) => ({
      ...prev,
      footerQuickLinks: [...prev.footerQuickLinks, newLink],
    }));
  };

  const updateQuickLink = (index, field, value) => {
    setForm((prev) => {
      const updated = [...prev.footerQuickLinks];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, footerQuickLinks: updated };
    });
  };

  const deleteQuickLink = (index) => {
    setForm((prev) => ({
      ...prev,
      footerQuickLinks: prev.footerQuickLinks.filter((_, i) => i !== index),
    }));
  };

  // Customer Service Links Helpers
  const addCustomerServiceLink = () => {
    const newLink = {
      id: "cs-" + Date.now(),
      label: "New Service Link",
      url: "/",
      show: true,
    };
    setForm((prev) => ({
      ...prev,
      footerCustomerServiceLinks: [...prev.footerCustomerServiceLinks, newLink],
    }));
  };

  const updateCustomerServiceLink = (index, field, value) => {
    setForm((prev) => {
      const updated = [...prev.footerCustomerServiceLinks];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, footerCustomerServiceLinks: updated };
    });
  };

  const deleteCustomerServiceLink = (index) => {
    setForm((prev) => ({
      ...prev,
      footerCustomerServiceLinks: prev.footerCustomerServiceLinks.filter((_, i) => i !== index),
    }));
  };

  // Bottom Links Helpers
  const addBottomLink = () => {
    const newLink = {
      id: "bl-" + Date.now(),
      label: "Legal Page",
      url: "/",
      show: true,
    };
    setForm((prev) => ({
      ...prev,
      footerBottomLinks: [...prev.footerBottomLinks, newLink],
    }));
  };

  const updateBottomLink = (index, field, value) => {
    setForm((prev) => {
      const updated = [...prev.footerBottomLinks];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, footerBottomLinks: updated };
    });
  };

  const deleteBottomLink = (index) => {
    setForm((prev) => ({
      ...prev,
      footerBottomLinks: prev.footerBottomLinks.filter((_, i) => i !== index),
    }));
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-500">
        Loading footer settings...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6 lg:p-8">
      {/* Top Header & Save Button */}
      <div className="border-b border-gray-100 pb-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Footer Management (CMS)</h2>
          <p className="text-sm text-gray-500 mt-1">
            Customize the storefront footer: logo, about text, social links, customer service, contact info, and developer credits. Every field is fully editable and includes a client-side visibility toggle.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
        >
          {saving ? "Saving..." : "Save Footer Settings"}
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-8">
        {/* Section 1: Newsletter Banner */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span>📧</span> Newsletter Banner
            </h3>
            <ToggleSwitch
              checked={form.footerShowNewsletter}
              onChange={(val) => setForm({ ...form, footerShowNewsletter: val })}
              label={form.footerShowNewsletter ? "Visible on Client" : "Hidden on Client"}
            />
          </div>
          <p className="text-xs text-gray-500 mb-3">
            The orange newsletter subscription banner displayed directly above the footer.
          </p>
          <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${!form.footerShowNewsletter ? "opacity-60" : ""}`}>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Banner Title</label>
              <input
                type="text"
                value={form.footerNewsletterTitle}
                onChange={(e) => setForm({ ...form, footerNewsletterTitle: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="📧 Subscribe to Our Newsletter"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Banner Subtitle</label>
              <input
                type="text"
                value={form.footerNewsletterSubtitle}
                onChange={(e) => setForm({ ...form, footerNewsletterSubtitle: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Get the latest deals and exclusive offers..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Input Placeholder</label>
              <input
                type="text"
                value={form.footerNewsletterPlaceholder}
                onChange={(e) => setForm({ ...form, footerNewsletterPlaceholder: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Enter your email"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Subscribe Button Text</label>
              <input
                type="text"
                value={form.footerNewsletterButton}
                onChange={(e) => setForm({ ...form, footerNewsletterButton: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Subscribe"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Logo & About Text */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
            <span>🏷️</span> Store Logo & Brand About
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Logo Box */}
            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-semibold text-gray-700">Footer Brand Logo</label>
                <ToggleSwitch
                  checked={form.footerShowLogo}
                  onChange={(val) => setForm({ ...form, footerShowLogo: val })}
                  label={form.footerShowLogo ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <div className="flex items-center gap-4 mt-2">
                {form.footerLogo ? (
                  <div className="h-14 w-28 bg-gray-50 border border-gray-200 rounded-lg p-1.5 flex items-center justify-center overflow-hidden">
                    <img src={form.footerLogo} alt="Footer Logo Preview" className="max-h-full max-w-full object-contain" />
                  </div>
                ) : (
                  <div className="h-14 w-28 bg-gray-100 border border-dashed border-gray-300 rounded-lg flex items-center justify-center text-xs text-gray-400">
                    Default Text Logo
                  </div>
                )}
                <div className="flex-1">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 rounded-lg cursor-pointer">
                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                    {uploadingLogo ? "Uploading..." : "Upload Logo"}
                  </label>
                  {form.footerLogo && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, footerLogo: "" })}
                      className="ml-2 text-xs text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                  <p className="text-[11px] text-gray-400 mt-1">Recommended: PNG/SVG transparent</p>
                </div>
              </div>
            </div>

            {/* About Text Box */}
            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-semibold text-gray-700">About Store Text</label>
                <ToggleSwitch
                  checked={form.footerShowAbout}
                  onChange={(val) => setForm({ ...form, footerShowAbout: val })}
                  label={form.footerShowAbout ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <textarea
                rows={3}
                value={form.footerAbout}
                onChange={(e) => setForm({ ...form, footerAbout: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Brief summary of your marketplace..."
              />
            </div>
          </div>
        </div>

        {/* Section 3: Social Media Links & Icons */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span>🌐</span> Social Media Links & Icons
            </h3>
            <ToggleSwitch
              checked={form.footerShowSocial}
              onChange={(val) => setForm({ ...form, footerShowSocial: val })}
              label={form.footerShowSocial ? "Section Visible" : "Section Hidden"}
            />
          </div>
          <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${!form.footerShowSocial ? "opacity-60" : ""}`}>
            {/* Facebook */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-700">Facebook</span>
                <ToggleSwitch
                  checked={form.footerShowFacebook}
                  onChange={(val) => setForm({ ...form, footerShowFacebook: val })}
                  label={form.footerShowFacebook ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <input
                type="url"
                value={form.footerFacebook}
                onChange={(e) => setForm({ ...form, footerFacebook: e.target.value })}
                className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://facebook.com/..."
              />
            </div>

            {/* Twitter */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-700">Twitter / X</span>
                <ToggleSwitch
                  checked={form.footerShowTwitter}
                  onChange={(val) => setForm({ ...form, footerShowTwitter: val })}
                  label={form.footerShowTwitter ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <input
                type="url"
                value={form.footerTwitter}
                onChange={(e) => setForm({ ...form, footerTwitter: e.target.value })}
                className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://x.com/..."
              />
            </div>

            {/* Instagram */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-700">Instagram</span>
                <ToggleSwitch
                  checked={form.footerShowInstagram}
                  onChange={(val) => setForm({ ...form, footerShowInstagram: val })}
                  label={form.footerShowInstagram ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <input
                type="url"
                value={form.footerInstagram}
                onChange={(e) => setForm({ ...form, footerInstagram: e.target.value })}
                className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://instagram.com/..."
              />
            </div>

            {/* YouTube */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-gray-700">YouTube</span>
                <ToggleSwitch
                  checked={form.footerShowYoutube}
                  onChange={(val) => setForm({ ...form, footerShowYoutube: val })}
                  label={form.footerShowYoutube ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <input
                type="url"
                value={form.footerYoutube}
                onChange={(e) => setForm({ ...form, footerYoutube: e.target.value })}
                className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://youtube.com/..."
              />
            </div>
          </div>
        </div>

        {/* Section 4: Quick Links Column */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>⚡</span> Quick Links Column
              </h3>
              <input
                type="text"
                value={form.footerQuickLinksTitle}
                onChange={(e) => setForm({ ...form, footerQuickLinksTitle: e.target.value })}
                className="text-xs font-semibold px-2.5 py-1 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Column Title"
              />
            </div>
            <ToggleSwitch
              checked={form.footerShowQuickLinks}
              onChange={(val) => setForm({ ...form, footerShowQuickLinks: val })}
              label={form.footerShowQuickLinks ? "Column Visible" : "Column Hidden"}
            />
          </div>

          <div className={`space-y-2.5 ${!form.footerShowQuickLinks ? "opacity-60" : ""}`}>
            {form.footerQuickLinks.map((link, idx) => (
              <div key={link.id || idx} className="flex flex-col sm:flex-row items-center gap-2.5 bg-white p-2.5 rounded-lg border border-gray-200">
                <div className="flex-1 w-full sm:w-auto">
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) => updateQuickLink(idx, "label", e.target.value)}
                    className="w-full text-xs p-2 bg-gray-50 border border-gray-300 rounded-md"
                    placeholder="Link Label"
                  />
                </div>
                <div className="flex-1 w-full sm:w-auto">
                  <input
                    type="text"
                    value={link.url}
                    onChange={(e) => updateQuickLink(idx, "url", e.target.value)}
                    className="w-full text-xs p-2 bg-gray-50 border border-gray-300 rounded-md font-mono"
                    placeholder="Target URL (e.g. /products)"
                  />
                </div>
                <div className="flex items-center justify-end gap-3 self-end sm:self-center shrink-0 min-w-[120px]">
                  <ToggleSwitch
                    checked={link.show}
                    onChange={(val) => updateQuickLink(idx, "show", val)}
                    label={link.show ? "Visible" : "Hidden"}
                    size="sm"
                  />
                  <button
                    type="button"
                    onClick={() => deleteQuickLink(idx)}
                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md cursor-pointer transition-colors"
                    title="Delete link"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={addQuickLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-dashed border-gray-300 hover:border-orange-500 text-xs font-semibold text-gray-700 hover:text-orange-600 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Quick Link
            </button>
          </div>
        </div>

        {/* Section 5: Customer Service Links */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>🤝</span> Customer Service Column
              </h3>
              <input
                type="text"
                value={form.footerCustomerServiceTitle}
                onChange={(e) => setForm({ ...form, footerCustomerServiceTitle: e.target.value })}
                className="text-xs font-semibold px-2.5 py-1 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Column Title"
              />
            </div>
            <ToggleSwitch
              checked={form.footerShowCustomerService}
              onChange={(val) => setForm({ ...form, footerShowCustomerService: val })}
              label={form.footerShowCustomerService ? "Column Visible" : "Column Hidden"}
            />
          </div>

          <div className={`space-y-2.5 ${!form.footerShowCustomerService ? "opacity-60" : ""}`}>
            {form.footerCustomerServiceLinks.map((link, idx) => (
              <div key={link.id || idx} className="flex flex-col sm:flex-row items-center gap-2.5 bg-white p-2.5 rounded-lg border border-gray-200">
                <div className="flex-1 w-full sm:w-auto">
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) => updateCustomerServiceLink(idx, "label", e.target.value)}
                    className="w-full text-xs p-2 bg-gray-50 border border-gray-300 rounded-md"
                    placeholder="Link Label"
                  />
                </div>
                <div className="flex-1 w-full sm:w-auto">
                  <input
                    type="text"
                    value={link.url}
                    onChange={(e) => updateCustomerServiceLink(idx, "url", e.target.value)}
                    className="w-full text-xs p-2 bg-gray-50 border border-gray-300 rounded-md font-mono"
                    placeholder="Target URL (e.g. /help-center)"
                  />
                </div>
                <div className="flex items-center justify-end gap-3 self-end sm:self-center shrink-0 min-w-[120px]">
                  <ToggleSwitch
                    checked={link.show}
                    onChange={(val) => updateCustomerServiceLink(idx, "show", val)}
                    label={link.show ? "Visible" : "Hidden"}
                    size="sm"
                  />
                  <button
                    type="button"
                    onClick={() => deleteCustomerServiceLink(idx)}
                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md cursor-pointer transition-colors"
                    title="Delete link"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={addCustomerServiceLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-dashed border-gray-300 hover:border-orange-500 text-xs font-semibold text-gray-700 hover:text-orange-600 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Customer Service Link
            </button>
          </div>
        </div>

        {/* Section 6: Contact Us Details */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>📍</span> Contact Us Column
              </h3>
              <input
                type="text"
                value={form.footerContactTitle}
                onChange={(e) => setForm({ ...form, footerContactTitle: e.target.value })}
                className="text-xs font-semibold px-2.5 py-1 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Column Title"
              />
            </div>
            <ToggleSwitch
              checked={form.footerShowContact}
              onChange={(val) => setForm({ ...form, footerShowContact: val })}
              label={form.footerShowContact ? "Column Visible" : "Column Hidden"}
            />
          </div>

          <div className={`grid grid-cols-1 sm:grid-cols-3 gap-4 ${!form.footerShowContact ? "opacity-60" : ""}`}>
            {/* Store Address */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-gray-700">Store Address</label>
                <ToggleSwitch
                  checked={form.footerShowAddress}
                  onChange={(val) => setForm({ ...form, footerShowAddress: val })}
                  label={form.footerShowAddress ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <input
                type="text"
                value={form.footerAddress}
                onChange={(e) => setForm({ ...form, footerAddress: e.target.value })}
                className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Address line..."
              />
            </div>

            {/* Support Phone */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-gray-700">Support Phone</label>
                <ToggleSwitch
                  checked={form.footerShowPhone}
                  onChange={(val) => setForm({ ...form, footerShowPhone: val })}
                  label={form.footerShowPhone ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <input
                type="text"
                value={form.footerPhone}
                onChange={(e) => setForm({ ...form, footerPhone: e.target.value })}
                className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="+971 ... / +1 ..."
              />
            </div>

            {/* Support Email */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-gray-700">Support Email</label>
                <ToggleSwitch
                  checked={form.footerShowEmail}
                  onChange={(val) => setForm({ ...form, footerShowEmail: val })}
                  label={form.footerShowEmail ? "Visible" : "Hidden"}
                  size="sm"
                />
              </div>
              <input
                type="email"
                value={form.footerEmail}
                onChange={(e) => setForm({ ...form, footerEmail: e.target.value })}
                className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="support@naashyol.com"
              />
            </div>
          </div>

          {/* Floating WhatsApp Button Number */}
          <div className="mt-4 bg-white p-3.5 rounded-lg border border-emerald-200/90">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#25D366] text-white text-[10px] font-bold">
                  W
                </span>
                Floating WhatsApp Redirect Number
              </label>
              <ToggleSwitch
                checked={form.footerShowWhatsapp}
                onChange={(val) => setForm({ ...form, footerShowWhatsapp: val })}
                label={form.footerShowWhatsapp ? "Button Visible" : "Button Hidden"}
                size="sm"
              />
            </div>
            <input
              type="text"
              value={form.footerWhatsappNumber}
              onChange={(e) => setForm({ ...form, footerWhatsappNumber: e.target.value })}
              className="w-full text-xs sm:text-sm p-2 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400"
              placeholder="+971 50 123 4567 (include country code)"
            />
            <p className="text-[11px] text-gray-500 mt-1.5">
              Clicking the floating WhatsApp icon on the storefront redirects to:{" "}
              <span className="font-mono font-semibold text-emerald-700">
                https://wa.me/{String(form.footerWhatsappNumber || "").replace(/\D/g, "") || "—"}
              </span>
            </p>
          </div>
        </div>

        {/* Section 7: Developer Credit & Copyright & Legal Links */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span>🛡️</span> Bottom Bar, Developer Credit & Copyright
            </h3>
            <ToggleSwitch
              checked={form.footerShowBottomBar}
              onChange={(val) => setForm({ ...form, footerShowBottomBar: val })}
              label={form.footerShowBottomBar ? "Bottom Bar Visible" : "Bottom Bar Hidden"}
            />
          </div>

          <div className={`space-y-4 ${!form.footerShowBottomBar ? "opacity-60" : ""}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Developer Attribution Credit - FULLY EDITABLE */}
              <div className="bg-white p-3.5 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700">Developer Attribution Credit</label>
                  <ToggleSwitch
                    checked={form.footerShowCredit}
                    onChange={(val) => setForm({ ...form, footerShowCredit: val })}
                    label={form.footerShowCredit ? "Visible" : "Hidden"}
                    size="sm"
                  />
                </div>
                <input
                  type="text"
                  value={form.footerCredit}
                  onChange={(e) => setForm({ ...form, footerCredit: e.target.value })}
                  className="w-full text-xs sm:text-sm p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400 font-medium text-gray-800"
                  placeholder="Designed and Developed by SciPy Technologies"
                />
              </div>

              {/* Copyright Note - FULLY EDITABLE */}
              <div className="bg-white p-3.5 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700">Copyright Note</label>
                  <ToggleSwitch
                    checked={form.footerShowCopyright}
                    onChange={(val) => setForm({ ...form, footerShowCopyright: val })}
                    label={form.footerShowCopyright ? "Visible" : "Hidden"}
                    size="sm"
                  />
                </div>
                <input
                  type="text"
                  value={form.footerCopyright}
                  onChange={(e) => setForm({ ...form, footerCopyright: e.target.value })}
                  className="w-full text-xs sm:text-sm p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                  placeholder="NAASHYOL. All rights reserved."
                />
              </div>
            </div>

            {/* Bottom Bar Legal Links */}
            <div className="bg-white p-3.5 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2.5">
                <label className="block text-xs font-semibold text-gray-700">Bottom Bar Legal Links (Privacy, Terms, Help)</label>
                <ToggleSwitch
                  checked={form.footerShowBottomLinks}
                  onChange={(val) => setForm({ ...form, footerShowBottomLinks: val })}
                  label={form.footerShowBottomLinks ? "Links Visible" : "Links Hidden"}
                  size="sm"
                />
              </div>
              <div className="space-y-2">
                {form.footerBottomLinks.map((link, idx) => (
                  <div key={link.id || idx} className="flex flex-col sm:flex-row items-center gap-2">
                    <input
                      type="text"
                      value={link.label}
                      onChange={(e) => updateBottomLink(idx, "label", e.target.value)}
                      className="w-full sm:w-1/3 text-xs p-1.5 bg-gray-50 border border-gray-300 rounded"
                      placeholder="Label"
                    />
                    <input
                      type="text"
                      value={link.url}
                      onChange={(e) => updateBottomLink(idx, "url", e.target.value)}
                      className="w-full sm:flex-1 text-xs p-1.5 bg-gray-50 border border-gray-300 rounded font-mono"
                      placeholder="URL"
                    />
                    <div className="flex items-center justify-end gap-2.5 shrink-0 w-full sm:w-auto min-w-[110px]">
                      <ToggleSwitch
                        checked={link.show}
                        onChange={(val) => updateBottomLink(idx, "show", val)}
                        label={link.show ? "Visible" : "Hidden"}
                        size="sm"
                      />
                      <button
                        type="button"
                        onClick={() => deleteBottomLink(idx)}
                        className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded cursor-pointer transition-colors"
                        title="Delete link"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={addBottomLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-gray-50 border border-dashed border-gray-300 hover:border-orange-500 rounded text-gray-700 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Link
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Submit Button */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-8 py-3 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition-all cursor-pointer text-sm"
          >
            {saving ? "Saving Changes..." : "Save Footer Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}

const CORE_POLICY_SLUGS = ["shipping-info", "returns-refunds", "privacy-policy", "terms-conditions"];

function PagesManager() {
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPage, setSelectedPage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newPage, setNewPage] = useState({
    title: "",
    slug: "",
    metaDescription: "",
    content: "",
    status: "Published",
  });

  const loadPages = async () => {
    setLoading(true);
    try {
      const res = await cmsAPI.getPages();
      const list = Array.isArray(res) ? res : [];
      setPages(list);
      if (list.length > 0 && !selectedPage) {
        setSelectedPage(list[0]);
      } else if (selectedPage) {
        const refreshed = list.find((p) => p._id === selectedPage._id || p.slug === selectedPage.slug);
        if (refreshed) setSelectedPage(refreshed);
      }
    } catch (err) {
      toast.error("Failed to load CMS pages: " + (err.message || "Error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPages();
  }, []);

  const handleSavePage = async (e) => {
    if (e) e.preventDefault();
    if (!selectedPage?._id) return;
    if (!selectedPage.title?.trim()) {
      toast.error("Page title is required");
      return;
    }
    setSaving(true);
    try {
      const updated = await cmsAPI.updatePage(selectedPage._id, {
        title: selectedPage.title.trim(),
        metaTitle: selectedPage.metaTitle || selectedPage.title.trim(),
        metaDescription: selectedPage.metaDescription || "",
        content: selectedPage.content || "",
        status: selectedPage.status || "Published",
        showBanner: selectedPage.showBanner !== false,
        bannerTitle: selectedPage.bannerTitle ?? "",
        bannerSubtitle: selectedPage.bannerSubtitle ?? "",
        showNotice: selectedPage.showNotice !== false,
        noticeTitle: selectedPage.noticeTitle ?? "",
        noticeContent: selectedPage.noticeContent ?? "",
        showFaqs: selectedPage.showFaqs !== false,
        faqs: Array.isArray(selectedPage.faqs)
          ? selectedPage.faqs
              .map((f) => ({
                question: String(f?.question || "").trim(),
                answer: String(f?.answer || "").trim(),
              }))
              .filter((f) => f.question || f.answer)
          : [],
      });
      setPages((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
      setSelectedPage(updated);
      toast.success(`"${updated.title}" saved and published to storefront!`);
    } catch (err) {
      toast.error("Failed to save page: " + (err.message || "Error"));
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePage = async (e) => {
    e.preventDefault();
    if (!newPage.title.trim() || !newPage.content.trim()) {
      toast.error("Title and content are required");
      return;
    }
    setSaving(true);
    try {
      const created = await cmsAPI.createPage({
        title: newPage.title.trim(),
        slug: newPage.slug.trim() || undefined,
        metaTitle: newPage.title.trim(),
        metaDescription: newPage.metaDescription.trim(),
        content: newPage.content,
        status: newPage.status,
      });
      setPages((prev) => [...prev, created]);
      setSelectedPage(created);
      setCreating(false);
      setNewPage({ title: "", slug: "", metaDescription: "", content: "", status: "Published" });
      toast.success("CMS page created!");
    } catch (err) {
      toast.error("Failed to create page: " + (err.message || "Error"));
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async (page) => {
    if (CORE_POLICY_SLUGS.includes(page.slug)) {
      toast.error("Core policy pages cannot be deleted — edit or set to Draft instead.");
      return;
    }
    if (!window.confirm(`Delete page "${page.title}"?`)) return;
    try {
      await cmsAPI.deletePage(page._id);
      const remaining = pages.filter((p) => p._id !== page._id);
      setPages(remaining);
      if (selectedPage?._id === page._id) {
        setSelectedPage(remaining[0] || null);
      }
      toast.success("Page deleted");
    } catch (err) {
      toast.error("Failed to delete page: " + (err.message || "Error"));
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-500">
        Loading CMS legal & policy pages...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6">
      <div className="border-b border-gray-100 pb-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Legal & Policy Pages (CMS)</h2>
          <p className="text-sm text-gray-500 mt-1">
            Manage Shipping Information, Returns & Refunds, Privacy Policy, and Terms & Conditions directly from here. Changes sync immediately to the live storefront.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-lg shadow-sm cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {creating ? "Back to Editor" : "Add Custom Page"}
        </button>
      </div>

      {creating ? (
        <form onSubmit={handleCreatePage} className="space-y-4 max-w-3xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Page Title *</label>
              <input
                type="text"
                required
                value={newPage.title}
                onChange={(e) => setNewPage({ ...newPage, title: e.target.value })}
                placeholder="e.g. Cookie Policy"
                className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">URL Slug (optional)</label>
              <input
                type="text"
                value={newPage.slug}
                onChange={(e) => setNewPage({ ...newPage, slug: e.target.value })}
                placeholder="e.g. cookie-policy"
                className="w-full text-sm p-2.5 border border-gray-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Subtitle / Meta Description</label>
            <input
              type="text"
              value={newPage.metaDescription}
              onChange={(e) => setNewPage({ ...newPage, metaDescription: e.target.value })}
              placeholder="Short summary shown under the page header..."
              className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Page Content * <span className="text-gray-400 font-normal">(Supports ## Headings, ### Subheadings, - Bullet lists, **bold**, or HTML)</span>
            </label>
            <textarea
              rows={12}
              required
              value={newPage.content}
              onChange={(e) => setNewPage({ ...newPage, content: e.target.value })}
              placeholder={"## Section Heading\nWrite your policy details here...\n\n- Bullet item 1\n- Bullet item 2"}
              className="w-full text-sm p-3 border border-gray-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg"
            >
              {saving ? "Creating..." : "Create Page"}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar list of pages */}
          <div className="lg:col-span-4 space-y-2">
            {pages.map((page) => {
              const isSelected = selectedPage?._id === page._id;
              const isCore = CORE_POLICY_SLUGS.includes(page.slug);
              return (
                <div
                  key={page._id}
                  onClick={() => setSelectedPage(page)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? "border-orange-400 bg-orange-50/70 shadow-xs"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-gray-900 truncate">{page.title}</div>
                      <div className="text-xs font-mono text-gray-500 mt-0.5">/{page.slug}</div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        page.status === "Published"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {page.status || "Published"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px] text-gray-400">
                    <span>{isCore ? "Core Storefront Page" : "Custom Page"}</span>
                    <span>Updated {new Date(page.updatedAt || Date.now()).toLocaleDateString()}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active page editor */}
          <div className="lg:col-span-8">
            {selectedPage ? (
              <form onSubmit={handleSavePage} className="bg-gray-50/70 border border-gray-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Editing: {selectedPage.title}</h3>
                    <span className="text-xs font-mono text-gray-500">Route: /{selectedPage.slug}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {!CORE_POLICY_SLUGS.includes(selectedPage.slug) && (
                      <button
                        type="button"
                        onClick={() => handleDeletePage(selectedPage)}
                        className="px-3 py-1.5 text-xs font-semibold text-red-600 border border-red-200 bg-white hover:bg-red-50 rounded-lg"
                      >
                        Delete
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold rounded-lg shadow-xs cursor-pointer"
                    >
                      {saving ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Page Title</label>
                    <input
                      type="text"
                      value={selectedPage.title || ""}
                      onChange={(e) => setSelectedPage({ ...selectedPage, title: e.target.value })}
                      className="w-full text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Status</label>
                    <select
                      value={selectedPage.status || "Published"}
                      onChange={(e) => setSelectedPage({ ...selectedPage, status: e.target.value })}
                      className="w-full text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                    >
                      <option value="Published">Published</option>
                      <option value="Draft">Draft</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Header Subtitle / Meta Description
                  </label>
                  <input
                    type="text"
                    value={selectedPage.metaDescription || ""}
                    onChange={(e) => setSelectedPage({ ...selectedPage, metaDescription: e.target.value })}
                    placeholder="Brief description shown in the page header..."
                    className="w-full text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                  />
                </div>

                {/* Editable Highlight Banner for Shipping Info */}
                {selectedPage.slug === "shipping-info" && (
                  <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-orange-900 uppercase tracking-wider">
                          Top Highlight Banner
                        </h4>
                        <p className="text-[11px] text-orange-700/90 mt-0.5">
                          Controls the orange highlight banner shown at the top of the Shipping Info page.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={selectedPage.showBanner !== false}
                          onChange={(e) =>
                            setSelectedPage({ ...selectedPage, showBanner: e.target.checked })
                          }
                          className="rounded accent-orange-500 w-4 h-4"
                        />
                        Show Banner
                      </label>
                    </div>
                    {selectedPage.showBanner !== false && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Banner Heading
                          </label>
                          <input
                            type="text"
                            value={selectedPage.bannerTitle ?? ""}
                            onChange={(e) =>
                              setSelectedPage({ ...selectedPage, bannerTitle: e.target.value })
                            }
                            placeholder="e.g. Free Standard Shipping"
                            className="w-full text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Banner Subtitle
                          </label>
                          <input
                            type="text"
                            value={selectedPage.bannerSubtitle ?? ""}
                            onChange={(e) =>
                              setSelectedPage({ ...selectedPage, bannerSubtitle: e.target.value })
                            }
                            placeholder="e.g. On all eligible orders over AED 100 across the UAE"
                            className="w-full text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Editable Important Notice Box for Terms & Conditions */}
                {selectedPage.slug === "terms-conditions" && (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                          Important Notice Box
                        </h4>
                        <p className="text-[11px] text-amber-800/90 mt-0.5">
                          Controls the yellow Important Notice callout box at the top of the Terms &amp; Conditions page.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={selectedPage.showNotice !== false}
                          onChange={(e) =>
                            setSelectedPage({ ...selectedPage, showNotice: e.target.checked })
                          }
                          className="rounded accent-orange-500 w-4 h-4"
                        />
                        Show Notice
                      </label>
                    </div>
                    {selectedPage.showNotice !== false && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Notice Heading
                          </label>
                          <input
                            type="text"
                            value={selectedPage.noticeTitle ?? ""}
                            onChange={(e) =>
                              setSelectedPage({ ...selectedPage, noticeTitle: e.target.value })
                            }
                            placeholder="e.g. Important Notice"
                            className="w-full text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Notice Text
                          </label>
                          <textarea
                            rows={3}
                            value={selectedPage.noticeContent ?? ""}
                            onChange={(e) =>
                              setSelectedPage({ ...selectedPage, noticeContent: e.target.value })
                            }
                            placeholder="Enter the legal notice message..."
                            className="w-full text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Page Body Content{" "}
                    <span className="font-normal text-gray-400">
                      (Use ## for section headings, ### for subheadings, - for bullet points, **bold**, or HTML)
                    </span>
                  </label>
                  <textarea
                    rows={16}
                    value={selectedPage.content || ""}
                    onChange={(e) => setSelectedPage({ ...selectedPage, content: e.target.value })}
                    className="w-full text-sm p-3 bg-white border border-gray-300 rounded-lg font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-orange-400"
                  />
                </div>

                {/* Editable FAQs section for Returns & Refunds */}
                {selectedPage.slug === "returns-refunds" && (
                  <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                          Frequently Asked Questions (Returns &amp; Refunds)
                        </h4>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Edit, add, or remove FAQs shown at the bottom of the Returns &amp; Refunds page (uncheck to hide completely).
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={selectedPage.showFaqs !== false}
                            onChange={(e) =>
                              setSelectedPage({ ...selectedPage, showFaqs: e.target.checked })
                            }
                            className="rounded accent-orange-500 w-4 h-4"
                          />
                          Show FAQs
                        </label>
                        {selectedPage.showFaqs !== false && (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPage({
                                ...selectedPage,
                                faqs: [...(selectedPage.faqs || []), { question: "", answer: "" }],
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add FAQ
                          </button>
                        )}
                      </div>
                    </div>

                    {selectedPage.showFaqs !== false && (
                      <div className="space-y-3">
                        {(selectedPage.faqs || []).length === 0 ? (
                          <div className="text-xs text-gray-400 text-center py-4 border border-dashed border-gray-200 rounded-lg">
                            No FAQs added. The FAQ section will stay hidden until you add an item.
                          </div>
                        ) : (
                          (selectedPage.faqs || []).map((faq, idx) => (
                            <div
                              key={idx}
                              className="p-3 bg-gray-50 border border-gray-200 rounded-lg space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-gray-500">
                                  FAQ #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedPage({
                                      ...selectedPage,
                                      faqs: (selectedPage.faqs || []).filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="text-xs font-semibold text-red-500 hover:text-red-700 cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                              <input
                                type="text"
                                value={faq.question || ""}
                                onChange={(e) => {
                                  const next = [...(selectedPage.faqs || [])];
                                  next[idx] = { ...next[idx], question: e.target.value };
                                  setSelectedPage({ ...selectedPage, faqs: next });
                                }}
                                placeholder="Question (e.g. How does the return policy work?)"
                                className="w-full text-sm p-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                              />
                              <textarea
                                rows={2}
                                value={faq.answer || ""}
                                onChange={(e) => {
                                  const next = [...(selectedPage.faqs || [])];
                                  next[idx] = { ...next[idx], answer: e.target.value };
                                  setSelectedPage({ ...selectedPage, faqs: next });
                                }}
                                placeholder="Answer..."
                                className="w-full text-sm p-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                              />
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </form>
            ) : (
              <div className="p-8 text-center text-gray-400 border border-dashed border-gray-300 rounded-xl">
                Select a page from the left to edit its content.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EditIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  );
}