import asyncHandler from "express-async-handler";
import Banner from "../models/Banner.js";
import Category from "../models/Category.js";
import cacheService, { CACHE_TTLS } from "../services/cacheService.js";

function inferTargetPage(targetPage, position) {
  if (targetPage && ["homepage", "category", "product_grid", "all"].includes(targetPage)) {
    return targetPage;
  }
  const pos = String(position || "").toLowerCase();
  if (pos.includes("category")) return "category";
  if (pos.includes("product grid")) return "product_grid";
  return "homepage";
}

// Public: Get active banners
export const getBanners = asyncHandler(async (req, res) => {
  const { value: banners, cacheStatus } = await cacheService.getOrSet(
    "banners",
    "public",
    async () =>
      Banner.find({ isActive: true })
        .populate("targetCategory", "name slug isActive")
        .sort({ sortOrder: 1 })
        .lean(),
    CACHE_TTLS.banners
  );
  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(banners);
});

// Admin: Get all banners
export const getAllBanners = asyncHandler(async (req, res) => {
  const banners = await Banner.find()
    .populate("targetCategory", "name slug isActive")
    .sort({ sortOrder: 1 })
    .lean();
  res.json(banners);
});

// Admin: Create banner
export const createBanner = asyncHandler(async (req, res) => {
  const {
    title,
    subtitle,
    image,
    mobileImage,
    link,
    linkText,
    ctaText,
    type,
    position,
    targetPage,
    targetCategory,
    targetCategoryName,
    sortOrder,
    isActive,
  } = req.body;

  const cleanDesktopImage = typeof image === "string" ? image.trim() : "";
  const cleanMobileImage = typeof mobileImage === "string" ? mobileImage.trim() : "";

  if (!cleanDesktopImage && !cleanMobileImage) {
    res.status(400);
    throw new Error("Please upload at least one image (Desktop or Mobile).");
  }

  const resolvedTargetPage = inferTargetPage(targetPage, position);
  let resolvedCatId = null;
  let resolvedCatName = "";

  if (resolvedTargetPage === "category") {
    if (targetCategory) {
      const catDoc = await Category.findById(targetCategory).select("name isActive").lean();
      if (catDoc) {
        resolvedCatId = catDoc._id;
        resolvedCatName = catDoc.name;
      }
    } else if (targetCategoryName) {
      resolvedCatName = String(targetCategoryName).trim();
    }
  }

  const cleanTitle = typeof title === "string" ? title.trim() : "";
  const cleanSubtitle = typeof subtitle === "string" ? subtitle.trim() : "";
  const cleanLink = typeof link === "string" ? link.trim() : "";
  const cleanLinkText =
    typeof linkText === "string"
      ? linkText.trim()
      : typeof ctaText === "string"
        ? ctaText.trim()
        : "";

  const banner = await Banner.create({
    title: cleanTitle,
    subtitle: cleanSubtitle,
    image: cleanDesktopImage,
    mobileImage: cleanMobileImage,
    link: cleanLink,
    linkText: cleanLinkText,
    type: type || "card",
    position: position || "Homepage Hero",
    targetPage: resolvedTargetPage,
    targetCategory: resolvedCatId,
    targetCategoryName: resolvedCatName,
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

  const updates = { ...req.body };
  if (updates.ctaText !== undefined && updates.linkText === undefined) {
    updates.linkText = updates.ctaText;
  }

  if (updates.targetPage !== undefined || updates.position !== undefined) {
    updates.targetPage = inferTargetPage(
      updates.targetPage ?? banner.targetPage,
      updates.position ?? banner.position
    );
  }

  const effectiveTargetPage = updates.targetPage ?? banner.targetPage;
  if (effectiveTargetPage === "category") {
    if (updates.targetCategory) {
      const catDoc = await Category.findById(updates.targetCategory).select("name").lean();
      if (catDoc) {
        updates.targetCategory = catDoc._id;
        updates.targetCategoryName = catDoc.name;
      }
    } else if (updates.targetCategory === "" || updates.targetCategory === null) {
      updates.targetCategory = null;
      updates.targetCategoryName = updates.targetCategoryName || "";
    }
  } else if (updates.targetPage !== undefined) {
    updates.targetCategory = null;
    updates.targetCategoryName = "";
  }

  Object.assign(banner, updates);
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

