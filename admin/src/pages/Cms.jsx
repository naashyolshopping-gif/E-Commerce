import { useState, useEffect } from "react";
import { toast } from "sonner";
import { cmsAPI, uploadAPI, blogCategoriesAPI, settingsAPI } from "../services/api";
import HomePageSectionManager from "../components/HomePageSectionManager";
import TopOffers from "./TopOffers";

const TABS = ["Home Page", "Top Offers", "Blog", "FAQ", "Footer"];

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
  const [uploadingBlogImg, setUploadingBlogImg] = useState(false);
  const [editPost, setEditPost] = useState(null);

  const [newPostData, setNewPostData] = useState({ title: "", excerpt: "", content: "", image: "", category: "Technology", status: "Published" });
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
      setNewPostData({ title: "", excerpt: "", content: "", image: "", category: blogCategories[0] || "General", status: "Published" });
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

  const handleToggleFaqStatus = async (faq) => {
    try {
      const currentActive = faq.status === "Active" || faq.isActive !== false;
      const newStatus = currentActive ? "Inactive" : "Active";
      await cmsAPI.updateFaq(faq._id, { status: newStatus, isActive: !currentActive });
      toast.success(`FAQ status updated to ${newStatus}`);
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
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-semibold text-gray-700">Category</label>
                  <button
                    type="button"
                    onClick={() => setShowInlineCatInput(v => !v)}
                    className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                  >
                    {showInlineCatInput ? "Cancel" : "+ New Category"}
                  </button>
                </div>

                {showInlineCatInput ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="Category name..."
                      value={inlineNewCategory}
                      onChange={e => setInlineNewCategory(e.target.value)}
                      className="flex-1 border border-orange-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddBlogCategory(inlineNewCategory)}
                      className="px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <select
                      value={newPostData.category}
                      onChange={e => setNewPostData({ ...newPostData, category: e.target.value })}
                      className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-700 bg-white focus:outline-none appearance-none cursor-pointer"
                    >
                      {blogCategories.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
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
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-semibold text-gray-700">Category</label>
                  <button
                    type="button"
                    onClick={() => setShowInlineCatInput(v => !v)}
                    className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                  >
                    {showInlineCatInput ? "Cancel" : "+ New"}
                  </button>
                </div>

                {showInlineCatInput ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="Category name..."
                      value={inlineNewCategory}
                      onChange={e => setInlineNewCategory(e.target.value)}
                      className="flex-1 border border-orange-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddBlogCategory(inlineNewCategory)}
                      className="px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <select
                      value={editPost.category || blogCategories[0] || "General"}
                      onChange={e => setEditPost({ ...editPost, category: e.target.value })}
                      className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-700 bg-white focus:outline-none appearance-none cursor-pointer"
                    >
                      {blogCategories.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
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
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowInlineCatInput(v => !v)}
                className="flex items-center gap-1.5 border border-orange-200 hover:border-orange-400 text-orange-600 text-sm font-semibold px-3 py-2 rounded-lg transition-colors"
              >
                <span>+</span>
                <span>Category</span>
              </button>
              <button
                onClick={() => setCreatePost(true)}
                className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors"
              >
                <span className="text-base font-bold">+</span>
                <span>New Post</span>
              </button>
            </div>
          </div>

          {/* Inline Add Category Bar if toggled */}
          {showInlineCatInput && (
            <div className="mb-4 p-3 bg-orange-50/70 border border-orange-200 rounded-xl flex items-center gap-2">
              <span className="text-xs font-bold text-orange-700 uppercase tracking-wider">New Category:</span>
              <input
                type="text"
                placeholder="e.g. Health & Wellness"
                value={inlineNewCategory}
                onChange={e => setInlineNewCategory(e.target.value)}
                className="flex-1 bg-white border border-orange-300 rounded-lg px-3 py-1.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
              <button
                type="button"
                onClick={() => handleAddBlogCategory(inlineNewCategory)}
                className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition"
              >
                Save Category
              </button>
              <button
                type="button"
                onClick={() => { setShowInlineCatInput(false); setInlineNewCategory(""); }}
                className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1.5"
              >
                Cancel
              </button>
            </div>
          )}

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
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                              (faq.status === "Active" || faq.isActive !== false)
                                ? "bg-green-500 hover:bg-green-600 text-white"
                                : "bg-gray-300 hover:bg-gray-400 text-gray-700"
                            }`}
                          >
                            {faq.status === "Active" || faq.isActive !== false ? "Active" : "Inactive"}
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
        <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-10 overflow-hidden">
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
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      if (res?.url) setImage(res.url);
      toast.success("Image uploaded successfully");
    } catch (err) {
      toast.error("Failed to upload image: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!title || !image) {
      toast.error("Please provide a title and image");
      return;
    }
    setLoading(true);
    try {
      await cmsAPI.createBanner({ title, link: link || "/", image, isActive });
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
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Banner Image <span className="text-red-400">*</span></label>
          <label className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white flex items-center gap-2 cursor-pointer hover:border-gray-300">
            <span>{uploading ? "Uploading..." : "Choose Image File"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} disabled={uploading} />
          </label>
          {image && (
            <div className="mt-2 relative w-full h-32 rounded-lg overflow-hidden border border-gray-200">
              <img src={image} alt="Preview" className="w-full h-full object-cover" />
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
            onClick={() => setIsActive(!isActive)}
            className={`relative w-12 h-6 rounded-full transition-colors ${isActive ? "bg-orange-500" : "bg-gray-200"}`}
          >
            <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${isActive ? "translate-x-6" : "translate-x-0.5"}`} />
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
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isActive, setIsActive] = useState(banner.isActive !== false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadAPI.uploadImage(file);
      if (res?.url) setImage(res.url);
      toast.success("Image uploaded successfully");
    } catch (err) {
      toast.error("Failed to upload image: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await cmsAPI.updateBanner(banner._id, { title, link, image, isActive });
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
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Banner Image</label>
          <label className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-base text-gray-600 bg-white flex items-center gap-2 cursor-pointer hover:border-gray-300">
            <span>{uploading ? "Uploading..." : "Change Image File"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} disabled={uploading} />
          </label>
          {image && (
            <div className="mt-2 relative w-full h-32 rounded-lg overflow-hidden border border-gray-200">
              <img src={image} alt="Preview" className="w-full h-full object-cover" />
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
            onClick={() => setIsActive(!isActive)}
            className={`relative w-12 h-6 rounded-full transition-colors ${isActive ? "bg-orange-500" : "bg-gray-200"}`}
          >
            <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${isActive ? "translate-x-6" : "translate-x-0.5"}`} />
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



function FooterManager() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [form, setForm] = useState({
    footerLogo: "",
    footerAbout: "Your trusted marketplace for premium products. Quality guaranteed, delivered with care.",
    footerFacebook: "https://facebook.com",
    footerTwitter: "https://twitter.com",
    footerInstagram: "https://instagram.com",
    footerYoutube: "https://youtube.com",
    footerAddress: "123 Market Street, San Francisco, CA 94103",
    footerPhone: "+1 (555) 123-4567",
    footerEmail: "support@NAASHYOL.com",
    footerCredit: "Designed and Developed by SciPy Technologies",
    footerCopyright: "NAASHYOL. All rights reserved.",
  });

  useEffect(() => {
    (async () => {
      try {
        const res = await settingsAPI.get();
        if (res) {
          setForm((prev) => ({
            ...prev,
            footerLogo: res.footerLogo || prev.footerLogo,
            footerAbout: res.footerAbout || prev.footerAbout,
            footerFacebook: res.footerFacebook || prev.footerFacebook,
            footerTwitter: res.footerTwitter || prev.footerTwitter,
            footerInstagram: res.footerInstagram || prev.footerInstagram,
            footerYoutube: res.footerYoutube || prev.footerYoutube,
            footerAddress: res.footerAddress || prev.footerAddress,
            footerPhone: res.footerPhone || prev.footerPhone,
            footerEmail: res.supportEmail || res.footerEmail || prev.footerEmail,
            footerCredit: res.footerCredit || "Designed and Developed by SciPy Technologies",
            footerCopyright: res.footerCopyright || prev.footerCopyright,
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
    e.preventDefault();
    setSaving(true);
    try {
      await settingsAPI.update({
        ...form,
        supportEmail: form.footerEmail,
        footerEmail: form.footerEmail,
      });
      toast.success("Footer settings saved successfully!");
    } catch (err) {
      toast.error("Failed to save footer settings: " + err.message);
    } finally {
      setSaving(false);
    }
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
      <div className="border-b border-gray-100 pb-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Footer Management (CMS)</h2>
          <p className="text-sm text-gray-500 mt-1">
            Customize the storefront footer: logo, about text, social links, customer service, contact info, and developer credits.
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
        {/* Section 1: Logo & About Text */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
            <span>🏷️</span> Store Logo & Brand About
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Footer Brand Logo</label>
              <div className="flex items-center gap-4">
                {form.footerLogo ? (
                  <div className="h-14 w-28 bg-white border border-gray-200 rounded-lg p-1.5 flex items-center justify-center overflow-hidden">
                    <img src={form.footerLogo} alt="Footer Logo Preview" className="max-h-full max-w-full object-contain" />
                  </div>
                ) : (
                  <div className="h-14 w-28 bg-gray-100 border border-dashed border-gray-300 rounded-lg flex items-center justify-center text-xs text-gray-400">
                    No Logo
                  </div>
                )}
                <div className="flex-1">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 rounded-lg cursor-pointer">
                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                    {uploadingLogo ? "Uploading..." : "Upload Logo"}
                  </label>
                  <p className="text-[11px] text-gray-400 mt-1">Recommended: PNG/SVG transparent</p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">About Store Text</label>
              <textarea
                rows={3}
                value={form.footerAbout}
                onChange={(e) => setForm({ ...form, footerAbout: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Brief summary of your marketplace..."
              />
            </div>
          </div>
        </div>

        {/* Section 2: Social Media Links & Icons */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
            <span>🌐</span> Social Media Links & Icons
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Facebook URL</label>
              <input
                type="url"
                value={form.footerFacebook}
                onChange={(e) => setForm({ ...form, footerFacebook: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://facebook.com/..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Twitter / X URL</label>
              <input
                type="url"
                value={form.footerTwitter}
                onChange={(e) => setForm({ ...form, footerTwitter: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://x.com/..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Instagram URL</label>
              <input
                type="url"
                value={form.footerInstagram}
                onChange={(e) => setForm({ ...form, footerInstagram: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://instagram.com/..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">YouTube URL</label>
              <input
                type="url"
                value={form.footerYoutube}
                onChange={(e) => setForm({ ...form, footerYoutube: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="https://youtube.com/..."
              />
            </div>
          </div>
        </div>

        {/* Section 3: Customer Service Links */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <h3 className="text-base font-bold text-gray-900 mb-2 flex items-center gap-2">
            <span>🤝</span> Customer Service Links
          </h3>
          <p className="text-xs text-gray-500 mb-3">
            The customer service column automatically links to core platform pages:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-medium text-gray-700">
            <div className="bg-white p-2.5 rounded-lg border border-gray-200">
              <span className="text-orange-600 font-bold">✓</span> Help Center (<code className="text-[11px] text-gray-500">/help-center</code>)
            </div>
            <div className="bg-white p-2.5 rounded-lg border border-gray-200">
              <span className="text-orange-600 font-bold">✓</span> Blog & Guides (<code className="text-[11px] text-gray-500">/blog</code>)
            </div>
            <div className="bg-white p-2.5 rounded-lg border border-gray-200">
              <span className="text-orange-600 font-bold">✓</span> Shipping Info (<code className="text-[11px] text-gray-500">/shipping-info</code>)
            </div>
            <div className="bg-white p-2.5 rounded-lg border border-gray-200">
              <span className="text-orange-600 font-bold">✓</span> Returns & Refunds (<code className="text-[11px] text-gray-500">/returns-refunds</code>)
            </div>
            <div className="bg-white p-2.5 rounded-lg border border-gray-200">
              <span className="text-orange-600 font-bold">✓</span> Privacy Policy (<code className="text-[11px] text-gray-500">/privacy-policy</code>)
            </div>
            <div className="bg-white p-2.5 rounded-lg border border-gray-200">
              <span className="text-orange-600 font-bold">✓</span> Terms & Conditions (<code className="text-[11px] text-gray-500">/terms-conditions</code>)
            </div>
          </div>
        </div>

        {/* Section 4: Contact Us */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
            <span>📍</span> Contact Us Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Store Address</label>
              <input
                type="text"
                value={form.footerAddress}
                onChange={(e) => setForm({ ...form, footerAddress: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="Address line..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Support Phone</label>
              <input
                type="text"
                value={form.footerPhone}
                onChange={(e) => setForm({ ...form, footerPhone: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="+971 ... / +1 ..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Support Email</label>
              <input
                type="email"
                value={form.footerEmail}
                onChange={(e) => setForm({ ...form, footerEmail: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="support@naashyol.com"
              />
            </div>
          </div>
        </div>

        {/* Section 5: Developer Credit & Copyright */}
        <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/80">
          <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
            <span>🛡️</span> Developer Credit & Copyright
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Developer Attribution Credit</label>
              <input
                type="text"
                value="Designed and Developed by SciPy Technologies"
                readOnly
                disabled
                className="w-full text-xs sm:text-sm p-2.5 bg-gray-100 border border-gray-300 rounded-lg font-semibold text-gray-600 cursor-not-allowed select-none"
                placeholder="Designed and Developed by SciPy Technologies"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Copyright Note</label>
              <input
                type="text"
                value={form.footerCopyright}
                onChange={(e) => setForm({ ...form, footerCopyright: e.target.value })}
                className="w-full text-xs sm:text-sm p-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400"
                placeholder="NAASHYOL. All rights reserved."
              />
            </div>
          </div>
        </div>

        {/* Submit */}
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