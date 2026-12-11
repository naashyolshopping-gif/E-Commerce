import asyncHandler from "express-async-handler";
import Banner from "../models/Banner.js";
import cacheService from "../services/cacheService.js";

// Public: Get active banners
export const getBanners = asyncHandler(async (req, res) => {
  const cached = cacheService.get("banners", "public");
  if (cached) {
    res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=60");
    return res.json(cached);
  }
  const banners = await Banner.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
  cacheService.set("banners", "public", banners, 30000);
  res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=60");
  res.json(banners);
});

// Admin: Get all banners
export const getAllBanners = asyncHandler(async (req, res) => {
  const banners = await Banner.find().sort({ sortOrder: 1 }).lean();
  res.json(banners);
});

// Admin: Create banner
export const createBanner = asyncHandler(async (req, res) => {
  const { title, subtitle, image, link, linkText, ctaText, type, position, sortOrder, isActive } = req.body;
  const banner = await Banner.create({
    title: title || "New Banner",
    subtitle: subtitle || "",
    image: image || "https://placehold.co/1200x400?text=Banner+Image",
    link: link || "/",
    linkText: linkText || ctaText || "Shop Now",
    type: type || "card",
    position: position || "Homepage Hero",
    sortOrder: sortOrder !== undefined ? Number(sortOrder) : 0,
    isActive: isActive !== undefined ? isActive : true,
  });
  cacheService.invalidateBanners();
  res.status(201).json(banner);
});

// Admin: Update banner
export const updateBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.findById(req.params.id);
  if (!banner) {
    res.status(404);
    throw new Error("Banner not found");
  }
  Object.assign(banner, req.body);
  const updated = await banner.save();
  cacheService.invalidateBanners();
  res.json(updated);
});

// Admin: Delete banner
export const deleteBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.findById(req.params.id);
  if (!banner) {
    res.status(404);
    throw new Error("Banner not found");
  }
  await banner.deleteOne();
  cacheService.invalidateBanners();
  res.json({ message: "Banner deleted" });
});

// Public: Record click on banner
export const clickBanner = asyncHandler(async (req, res) => {
  const updated = await Banner.findByIdAndUpdate(
    req.params.id,
    { $inc: { clicks: 1 } },
    { new: true }
  ).select("clicks").lean();
  if (!updated) {
    res.status(404);
    throw new Error("Banner not found");
  }
  res.json({ message: "Click recorded", clicks: updated.clicks });
});

