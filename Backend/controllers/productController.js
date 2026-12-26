

import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Inventory from "../models/Inventory.js";
import Vendor from "../models/Vendor.js";
import Warehouse from "../models/Warehouse.js";
import { calculateStatus, syncFaqsToCms } from "./inventoryController.js";
import cacheService, { CACHE_TTLS, normalizeCacheKey } from "../services/cacheService.js";
import { getAllocatableStockCap, assertValidVariantAllocation } from "../services/stockService.js";
import { computeItemValuation, computeAuthoritativePaymentsMap } from "../services/valuationService.js";
import {
  notifyProductCreated,
  notifyProductUpdated,
  notifyProductDeleted,
  notifyInventoryUpdated,
} from "../services/realtimeService.js";
import { buildProductDraftSnapshot } from "../utils/productDraftSnapshot.js";

const escapeRegex = (s) => (s ? String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "");

const normalizeProductReferral = (raw) => {
  if (!raw || typeof raw !== "object") {
    return {
      enabled: false,
      customerDiscountType: "Percentage (%)",
      customerDiscountValue: 0,
      referrerRewardType: "Percentage (%)",
      referrerRewardValue: 5,
    };
  }
  const enabled = Boolean(raw.enabled);
  const rawCustType = String(raw.customerDiscountType || "Percentage (%)");
  const customerDiscountType = rawCustType.toLowerCase().includes("fix")
    ? "Fixed Amount (AED)"
    : "Percentage (%)";
  let customerDiscountValue = Math.max(0, Number(raw.customerDiscountValue) || 0);
  if (customerDiscountType === "Percentage (%)" && customerDiscountValue > 100) {
    customerDiscountValue = 100;
  }

  const rawRefType = String(raw.referrerRewardType || "Percentage (%)");
  const referrerRewardType = rawRefType.toLowerCase().includes("fix")
    ? "Fixed Amount (AED)"
    : "Percentage (%)";
  let referrerRewardValue = Math.max(0, Number(raw.referrerRewardValue) || 0);
  if (referrerRewardType === "Percentage (%)" && referrerRewardValue > 100) {
    referrerRewardValue = 100;
  }

  return {
    enabled,
    customerDiscountType,
    customerDiscountValue,
    referrerRewardType,
    referrerRewardValue,
  };
};

export const calculateAverageRating = (reviews = []) => {
  if (!Array.isArray(reviews) || reviews.length === 0) {
    return { rating: 0, count: 0 };
  }
  let sum = 0;
  let count = 0;
  reviews.forEach((r) => {
    const val = Number(r?.rating);
    if (!Number.isNaN(val) && val >= 1 && val <= 5) {
      sum += val;
      count++;
    }
  });
  if (count === 0) return { rating: 0, count: 0 };
  const avg = Math.round((sum / count) * 10) / 10;
  return { rating: avg, count };
};

export const calculateModeRating = (reviews = []) => {
  // Unified with authoritative 1-decimal arithmetic average so cards and specs always agree
  return calculateAverageRating(reviews);
};

export const COLOR_HEX_MAP = {
  black: "#111827",
  "space black": "#1f242d",
  white: "#f9fafb",
  blue: "#2563eb",
  "midnight blue": "#1e3a8a",
  navy: "#0f172a",
  "navy blue": "#0f172a",
  red: "#dc2626",
  crimson: "#991b1b",
  "crimson reserve": "#881337",
  green: "#16a34a",
  "emerald green": "#059669",
  gold: "#eab308",
  yellow: "#eab308",
  silver: "#94a3b8",
  grey: "#6b7280",
  gray: "#6b7280",
  purple: "#9333ea",
  orange: "#ea580c",
  brown: "#78350f",
  coffee: "#6f4e37",
  beige: "#f5f5dc",
  pink: "#ec4899",
  rose: "#f43f5e",
  titanium: "#78716c",
  natural: "#d6d3d1",
  teal: "#0d9488",
  violet: "#7c3aed",
};

export const normalizeAttributeConfig = (rawAttributes = [], variants = []) => {
  if (!Array.isArray(rawAttributes)) return [];

  const VALID_DISPLAY_TYPES = [
    "image-swatch",
    "color-swatch",
    "button",
    "price-card",
    "dropdown",
    "thumbnail",
    "text-label",
    "image-text-card",
  ];

  return rawAttributes
    .filter((a) => a && typeof a === "object" && a.name && (Array.isArray(a.values) ? a.values.length > 0 : true))
    .map((a, aIdx) => {
      const name = String(a.name || "").trim();
      const label = String(a.label || name).trim();
      const lower = name.toLowerCase();

      // Determine default display type if invalid or unspecified
      let displayType = a.displayType;
      if (!VALID_DISPLAY_TYPES.includes(displayType)) {
        if (lower.includes("color") || lower.includes("colour") || lower.includes("shade")) {
          displayType = "image-swatch";
        } else if (lower.includes("storage") || lower.includes("ram") || lower.includes("memory") || lower.includes("capacity")) {
          displayType = "price-card";
        } else if (lower.includes("size")) {
          displayType = "button";
        } else {
          displayType = "button";
        }
      }

      // Automatically determine if controlsGallery
      const controlsGallery = a.controlsGallery !== undefined
        ? Boolean(a.controlsGallery)
        : (lower.includes("color") || lower.includes("colour") || lower.includes("shade") || displayType === "image-swatch" || displayType === "thumbnail");

      const rawValues = [];
      const normalizedValues = [];

      (Array.isArray(a.values) ? a.values : []).forEach((valItem, vIdx) => {
        let valStr = "";
        let valLabel = "";
        let valImage = "";
        let valColorCode = "";
        let valSecondary = "";
        let isActive = true;
        let displayOrder = vIdx;

        if (typeof valItem === "string") {
          valStr = valItem.trim();
          valLabel = valStr;
          valColorCode = COLOR_HEX_MAP[valStr.toLowerCase()] || "";
        } else if (valItem && typeof valItem === "object") {
          valStr = String(valItem.value || valItem.label || "").trim();
          valLabel = valStr;
          valImage = String(valItem.image || "").trim();
          valColorCode = String(valItem.colorCode || COLOR_HEX_MAP[valStr.toLowerCase()] || "").trim();
          valSecondary = String(valItem.secondaryColorCode || "").trim();
          isActive = valItem.isActive !== false;
          displayOrder = Number(valItem.displayOrder ?? vIdx);
        }

        if (!valStr) return;
        if (rawValues.includes(valStr)) return;

        rawValues.push(valStr);

        // If no image on value, try to find an image from a variant that matches this attribute value
        if (!valImage && Array.isArray(variants)) {
          const matchingVar = variants.find((v) =>
            Array.isArray(v.attributes) &&
            v.attributes.some(
              (va) =>
                va.name.toLowerCase() === name.toLowerCase() &&
                va.value.toLowerCase() === valStr.toLowerCase()
            ) &&
            (v.image || (Array.isArray(v.images) && v.images[0]))
          );
          if (matchingVar) {
            valImage = matchingVar.image || matchingVar.images[0] || "";
          }
        }

        normalizedValues.push({
          id: valItem?.id || `val-${valStr.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${vIdx}`,
          value: valStr,
          label: valLabel || valStr,
          image: valImage,
          colorCode: valColorCode,
          secondaryColorCode: valSecondary,
          isActive,
          displayOrder,
        });
      });

      return {
        id: a.id || `attr-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${aIdx}`,
        name,
        label,
        slug: (a.slug || name).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        displayType,
        displayOrder: Number(a.displayOrder ?? aIdx),
        required: a.required !== false,
        controlsGallery,
        isFilterable: a.isFilterable !== false,
        isVariant: a.isVariant !== false,
        values: normalizedValues,
        rawValues,
      };
    });
};

export const normalizeCombinationKey = (attributes) => {
  if (!Array.isArray(attributes) || attributes.length === 0) return "";
  return [...attributes]
    .map((a) => ({
      name: String(a?.name || "").trim().toLowerCase(),
      value: String(a?.value || "").trim().toLowerCase(),
    }))
    .filter((a) => a.name && a.value)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => `${a.name}:${a.value}`)
    .join("|");
};

export const cartesianProduct = (attributeLists) => {
  if (!attributeLists || attributeLists.length === 0) return [];
  return attributeLists.reduce(
    (acc, list) => {
      const res = [];
      acc.forEach((existingComb) => {
        list.forEach((item) => {
          res.push([...existingComb, item]);
        });
      });
      return res;
    },
    [[]]
  );
};

export const generateVariantsFromAttributes = ({
  attributes = [],
  basePrice = 0,
  compareAtPrice = null,
  baseStock = 0,
  baseSku = "SKU",
  existingVariants = [],
  maxLimit = 150,
}) => {
  const activeAttrs = attributes
    .filter((a) => a && a.name && a.values && a.values.length > 0 && a.isVariant !== false)
    .map((a) => ({
      name: a.name.trim(),
      slug: (a.slug || a.name).trim().toLowerCase().replace(/\s+/g, "-"),
      values: Array.from(new Set(a.values.map((v) => typeof v === "object" ? String(v?.value || v?.label || "").trim() : String(v).trim()).filter(Boolean))),
      isVariant: true,
    }))
    .filter((a) => a.values.length > 0);

  if (activeAttrs.length === 0) {
    return { combinations: [], totalCount: 0, attributes: [] };
  }

  const totalCount = activeAttrs.reduce((acc, a) => acc * a.values.length, 1);
  if (totalCount > maxLimit) {
    throw new Error(`Total combinations (${totalCount}) exceeds maximum safety limit of ${maxLimit}. Please reduce attribute options.`);
  }

  const attrLists = activeAttrs.map((a) =>
    a.values.map((val) => ({ name: a.name, value: val }))
  );

  const rawCombinations = cartesianProduct(attrLists);

  const existingMap = new Map();
  if (Array.isArray(existingVariants)) {
    existingVariants.forEach((v) => {
      const key = v.combinationKey || normalizeCombinationKey(v.attributes);
      if (key) {
        existingMap.set(key, v);
      }
    });
  }

  const cleanBaseSku = String(baseSku || "SKU")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 16);

  const buildAttrSkuToken = (rawVal) => {
    const words = String(rawVal || "")
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return "";
    if (words.length === 1) return words[0].slice(0, 6);
    return words.map((w) => w.slice(0, 3)).join("").slice(0, 8);
  };

  const usedSkusLower = new Set();
  const claimUniqueSku = (candidate) => {
    const base = String(candidate || `${cleanBaseSku}-VAR`).trim();
    let finalSku = base;
    let n = 2;
    while (usedSkusLower.has(finalSku.toLowerCase())) {
      finalSku = `${base}-${n}`;
      n += 1;
    }
    usedSkusLower.add(finalSku.toLowerCase());
    return finalSku;
  };

  rawCombinations.forEach((combAttrs) => {
    const combKey = normalizeCombinationKey(combAttrs);
    const existing = existingMap.get(combKey);
    if (existing?.sku && !usedSkusLower.has(existing.sku.trim().toLowerCase())) {
      usedSkusLower.add(existing.sku.trim().toLowerCase());
    }
  });

  const claimedExistingSkus = new Set();
  const combinations = rawCombinations.map((combAttrs, index) => {
    const combKey = normalizeCombinationKey(combAttrs);
    const existing = existingMap.get(combKey);

    if (existing) {
      let keptSku = String(existing.sku || "").trim();
      if (!keptSku || claimedExistingSkus.has(keptSku.toLowerCase())) {
        const suffix = combAttrs.map((a) => buildAttrSkuToken(a.value)).filter(Boolean).join("-");
        keptSku = claimUniqueSku(`${cleanBaseSku}-${suffix || index + 1}`);
      }
      claimedExistingSkus.add(keptSku.toLowerCase());
      return {
        _id: existing._id,
        sku: keptSku,
        attributes: combAttrs,
        combinationKey: combKey,
        sellingPrice: existing.sellingPrice !== undefined ? Number(existing.sellingPrice) : Number(basePrice) || 0,
        compareAtPrice: existing.compareAtPrice !== undefined ? existing.compareAtPrice : compareAtPrice,
        currentStock: existing.currentStock !== undefined ? Number(existing.currentStock) : Number(baseStock) || 0,
        image: existing.image || "",
        images: existing.images || (existing.image ? [existing.image] : []),
        warehouse: existing.warehouse || "",
        isActive: existing.isActive !== false,
        isExisting: true,
      };
    }

    const suffix = combAttrs
      .map((a) => buildAttrSkuToken(a.value))
      .filter(Boolean)
      .join("-");

    const generatedSku = claimUniqueSku(`${cleanBaseSku}-${suffix || index + 1}`);
    claimedExistingSkus.add(generatedSku.toLowerCase());

    return {
      sku: generatedSku,
      attributes: combAttrs,
      combinationKey: combKey,
      sellingPrice: Number(basePrice) || 0,
      compareAtPrice: compareAtPrice != null && compareAtPrice !== "" ? Number(compareAtPrice) : null,
      currentStock: Number(baseStock) || 0,
      image: "",
      images: [],
      warehouse: "",
      isActive: true,
      isExisting: false,
    };
  });

  return {
    combinations,
    totalCount: combinations.length,
    attributes: activeAttrs,
  };
};

// ── Get All Products ──
export const getProducts = asyncHandler(async (req, res) => {
  const isAdminIncludeInactive = req.query.includeInactive === "true";
  const isSearchQuery = Boolean(req.query.search && String(req.query.search).trim());
  const cacheNamespace = isSearchQuery ? "search" : "product_list";
  const cacheKey = normalizeCacheKey({
    ...req.query,
    scope: isAdminIncludeInactive ? "admin" : "public",
  });
  const ttlMs = isAdminIncludeInactive
    ? 30000
    : isSearchQuery
    ? CACHE_TTLS.search
    : CACHE_TTLS.products;

  const cachedResp = await cacheService.getAsync(cacheNamespace, cacheKey);
  if (cachedResp.hit) {
    res.setHeader("X-Cache", `HIT-${cachedResp.layer.toUpperCase()}`);
    if (!isAdminIncludeInactive) {
      res.setHeader(
        "Cache-Control",
        isSearchQuery
          ? "public, max-age=30, stale-while-revalidate=90"
          : "public, max-age=60, stale-while-revalidate=300"
      );
    } else {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    }
    return res.json(cachedResp.value);
  }

  const {
    search,
    category,
    brand,
    minPrice,
    maxPrice,
    sort = "-createdAt",
    page = 1,
    limit = 20
  } = req.query;

  const filter = {};
  if (req.query.includeInactive !== "true") {
    filter.isActive = true;
  }

  if (search) {
    filter.$text = { $search: search };
  }

  if (category) {
    if (mongoose.Types.ObjectId.isValid(category)) {
      filter.category = category;
    } else {
      const cleanCat = category.trim();
      const firstWord = cleanCat.split(/[\s&]+/)[0];
      const foundCats = await Category.find({
        $or: [
          { name: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
          { slug: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
          { name: { $regex: new RegExp(escapeRegex(firstWord), "i") } },
          { slug: { $regex: new RegExp(escapeRegex(firstWord), "i") } },
        ]
      });

      if (foundCats.length > 0) {
        const catIds = foundCats.map(c => c._id);
        const childCats = await Category.find({ parentCategory: { $in: catIds } });
        const allCatIds = [...catIds, ...childCats.map(c => c._id)];
        filter.category = { $in: allCatIds };
      } else {
        filter.$or = [
          { title: { $regex: new RegExp(escapeRegex(cleanCat), "i") } },
          { description: { $regex: new RegExp(escapeRegex(cleanCat), "i") } }
        ];
      }
    }
  }

  // Deactivated parent category safety: exclude products whose category is inactive on client requests
  if (req.query.includeInactive !== "true") {
    const inactiveCats = await Category.find({ isActive: false }).select("_id").lean();
    if (inactiveCats.length > 0) {
      const inactiveCatIds = inactiveCats.map((c) => c._id);
      if (filter.category) {
        if (typeof filter.category === "object" && filter.category.$in) {
          filter.category.$in = filter.category.$in.filter((id) => !inactiveCatIds.some((ic) => ic.equals(id)));
          if (filter.category.$in.length === 0) {
            return res.json({ products: [], page: 1, pages: 0, total: 0 });
          }
        } else if (inactiveCatIds.some((ic) => ic.toString() === String(filter.category))) {
          return res.json({ products: [], page: 1, pages: 0, total: 0 });
        }
      } else {
        filter.category = { $nin: inactiveCatIds };
      }
    }
  }
  if (brand) filter.brand = brand;

  const subcategory = req.query.subcategory || req.query.subCategory;
  if (subcategory) {
    const cleanSub = String(subcategory).trim();
    if (cleanSub) {
      // Find subcategory names if slug or partial name was passed
      const matchingCats = await Category.find({
        $or: [
          { "subCategories.slug": cleanSub.toLowerCase() },
          { "subCategories.name": new RegExp(escapeRegex(cleanSub), "i") },
        ],
      });

      const matchedSubNames = new Set([cleanSub]);
      matchingCats.forEach((c) => {
        c.subCategories?.forEach((sc) => {
          if (
            sc.slug.toLowerCase() === cleanSub.toLowerCase() ||
            sc.name.toLowerCase().includes(cleanSub.toLowerCase()) ||
            cleanSub.toLowerCase().includes(sc.slug.toLowerCase())
          ) {
            matchedSubNames.add(sc.name);
          }
        });
      });

      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          ...Array.from(matchedSubNames).map((sn) => ({
            subCategory: { $regex: new RegExp(escapeRegex(sn), "i") },
          })),
          { title: { $regex: new RegExp(escapeRegex(cleanSub), "i") } },
        ],
      });
    }
  }

  if (minPrice) filter["variants.sellingPrice"] = { $gte: Number(minPrice) };
  if (maxPrice) filter["variants.sellingPrice"] = { ...filter["variants.sellingPrice"], $lte: Number(maxPrice) };

  // Dynamic attribute filtering (Flipkart style: Color, RAM, Storage, Size, etc.)
  const attributeFilters = [];
  const RESERVED_QUERY_KEYS = [
    "page", "limit", "sort", "keyword", "search", "category", "subcategory",
    "subCategory", "brand", "minPrice", "maxPrice", "includeInactive",
    "inStock", "availableOnly", "section", "featured"
  ];
  Object.keys(req.query).forEach((key) => {
    if (RESERVED_QUERY_KEYS.includes(key)) return;
    const cleanAttrKey = key.startsWith("attr_") ? key.replace(/^attr_/, "") : key;
    const rawVal = req.query[key];
    if (rawVal) {
      const values = Array.isArray(rawVal) ? rawVal : String(rawVal).split(",").map((s) => s.trim()).filter(Boolean);
      if (values.length > 0) {
        attributeFilters.push({
          name: cleanAttrKey,
          values: values.map((v) => new RegExp(`^${escapeRegex(v)}$`, "i")),
        });
      }
    }
  });

  if (attributeFilters.length > 0) {
    filter.$and = filter.$and || [];
    attributeFilters.forEach((af) => {
      filter.$and.push({
        "variants.attributes": {
          $elemMatch: {
            name: new RegExp(`^${escapeRegex(af.name)}$`, "i"),
            value: { $in: af.values },
          },
        },
      });
    });
  }

  if (req.query.inStock === "true") {
    filter["variants"] = {
      $elemMatch: {
        isActive: true,
        currentStock: { $gt: 0 },
      },
    };
  }

  const skip = (page - 1) * limit;

  // ── FAST PUBLIC STOREFRONT PATH (skips admin-only Inventory, Transaction payments & heavy specs/FAQs) ──
  if (!isAdminIncludeInactive) {
    const PUBLIC_LIST_PROJECTION =
      "title name slug sku brand category subCategory price offerPrice originalPrice images featured isActive hasVariants attributeConfiguration variants.sku variants.sellingPrice variants.compareAtPrice variants.currentStock variants.isActive variants.image variants.images variants.attributes variants.combinationKey createdAt updatedAt";

    const [products, total] = await Promise.all([
      Product.find(filter)
        .select(PUBLIC_LIST_PROJECTION)
        .populate("category", "name slug")
        .sort(sort)
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Product.countDocuments(filter),
    ]);

    if (products.length === 0) {
      const emptyPayload = { products: [], total, page: Number(page), limit: Number(limit) };
      await cacheService.setAsync(cacheNamespace, cacheKey, emptyPayload, Math.min(ttlMs, 30000));
      res.setHeader("X-Cache", "MISS");
      res.setHeader(
        "Cache-Control",
        isSearchQuery
          ? "public, max-age=30, stale-while-revalidate=90"
          : "public, max-age=60, stale-while-revalidate=300"
      );
      return res.json(emptyPayload);
    }

    const pIds = products.map((p) => p._id);
    const { default: Review } = await import("../models/Review.js");
    const reviewAgg = await Review.aggregate([
      {
        $match: {
          product: { $in: pIds },
          isApproved: { $ne: false },
          status: { $ne: "disabled" },
          rating: { $gte: 1, $lte: 5 },
        },
      },
      {
        $group: {
          _id: "$product",
          avgRating: { $avg: "$rating" },
          count: { $sum: 1 },
        },
      },
    ]);

    const ratingMap = new Map(
      reviewAgg.map((r) => [
        String(r._id),
        { rating: Math.round(Number(r.avgRating || 0) * 10) / 10, count: Number(r.count || 0) },
      ])
    );

    const enrichedPublicProducts = products.map((p) => {
      const revInfo = ratingMap.get(String(p._id)) || { rating: 0, count: 0 };
      const activeVariants = Array.isArray(p.variants)
        ? p.variants.filter((v) => v && v.isActive !== false)
        : [];
      const totalVariantStock = activeVariants.reduce(
        (sum, v) => sum + Math.max(0, Number(v.currentStock) || 0),
        0
      );
      return {
        ...p,
        rating: revInfo.rating,
        averageRating: revInfo.rating,
        numReviews: revInfo.count,
        reviewsCount: revInfo.count,
        stock: activeVariants.length > 0 ? totalVariantStock : Number(p.stock ?? 0),
      };
    });

    const payload = {
      products: enrichedPublicProducts,
      total,
      page: Number(page),
      limit: Number(limit),
    };
    await cacheService.setAsync(cacheNamespace, cacheKey, payload, ttlMs);
    res.setHeader("X-Cache", "MISS");
    res.setHeader(
      "Cache-Control",
      isSearchQuery
        ? "public, max-age=30, stale-while-revalidate=90"
        : "public, max-age=60, stale-while-revalidate=300"
    );
    return res.json(payload);
  }

  // ── FULL ADMIN PATH (includes Inventory, Order sales counts, Valuation & Authoritative Vendor Payments) ──
  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate("category", "name")
      .populate("variants.currentVendor", "storeName")
      .sort(sort)
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    Product.countDocuments(filter),
  ]);

  if (products.length === 0) {
    const emptyPayload = { products: [], total, page: Number(page), limit: Number(limit) };
    await cacheService.setAsync(cacheNamespace, cacheKey, emptyPayload, Math.min(ttlMs, 30000));
    res.setHeader("X-Cache", "MISS");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return res.json(emptyPayload);
  }

  // Batch-load reviews, targeted order purchase counts, and linked inventories in parallel
  const pIds = products.map((p) => p._id);
  const invIds = products.map((doc) => doc.inventory).filter(Boolean);
  const [{ default: Review }, { default: Order }] = await Promise.all([
    import("../models/Review.js"),
    import("../models/Order.js"),
  ]);

  const [dbReviews, orderPurchaseAgg, linkedInventories] = await Promise.all([
    Review.find({
      product: { $in: pIds },
      isApproved: { $ne: false },
      status: { $ne: "disabled" },
    }).select("product rating").lean(),
    Order.aggregate([
      {
        $match: {
          $or: [{ orderStatus: "delivered" }, { paymentStatus: "paid" }],
          status: { $ne: "cancelled" },
          orderStatus: { $ne: "cancelled" },
          "items.productId": { $in: pIds },
        },
      },
      { $unwind: "$items" },
      { $match: { "items.productId": { $in: pIds } } },
      {
        $group: {
          _id: "$items.productId",
          count: { $sum: { $ifNull: ["$items.quantity", 1] } },
        },
      },
    ]),
    Inventory.find({
      $or: [
        ...(invIds.length > 0 ? [{ _id: { $in: invIds } }] : []),
        { product: { $in: pIds } },
      ],
    }).lean(),
  ]);

  const reviewMap = new Map();
  dbReviews.forEach((r) => {
    const k = String(r.product);
    if (!reviewMap.has(k)) reviewMap.set(k, []);
    reviewMap.get(k).push(r);
  });

  const purchaseCountMap = new Map();
  orderPurchaseAgg.forEach((row) => {
    if (row?._id) purchaseCountMap.set(String(row._id), Number(row.count) || 0);
  });

  const invById = new Map(linkedInventories.map((i) => [String(i._id), i]));
  const invByProductId = new Map(linkedInventories.filter((i) => i.product).map((i) => [String(i.product), i]));

  const payDescriptors = [];
  const productWithVal = products.map((doc) => {
    const p = { ...doc };
    const linkedInv = (p.inventory && invById.get(String(p.inventory))) || invByProductId.get(String(p._id)) || null;
    const valuation = computeItemValuation(linkedInv, p);
    const skus = [
      p.sku,
      linkedInv?.sku,
      ...((p.variants || []).map((v) => v.sku).filter(Boolean)),
    ].filter(Boolean);

    payDescriptors.push({
      key: String(p._id),
      productId: p._id,
      inventoryId: linkedInv?._id || p.inventory || null,
      skus,
      title: p.title,
      payableAmount: valuation.totalPurchasedValue,
    });
    return { p, valuation, linkedInv };
  });

  const paymentsMap = await computeAuthoritativePaymentsMap(payDescriptors);

  const enrichedProducts = productWithVal.map(({ p, valuation, linkedInv }) => {
    // Use ONLY authoritative Review collection records (never double-count legacy embedded p.reviews)
    const revs = reviewMap.get(String(p._id)) || [];
    const { rating, count } = calculateAverageRating(revs);
    const payInfo = paymentsMap.get(String(p._id)) || {
      paidAmount: 0,
      pendingAmount: valuation.totalPurchasedValue,
      paymentStatus: "Unpaid",
      paymentTransactionsCount: 0,
    };
    p.rating = rating;
    p.averageRating = rating;
    p.numReviews = count;
    p.reviewsCount = count;
    p.salesCount = purchaseCountMap.get(String(p._id)) || 0;
    p.purchasesCount = p.salesCount;
    p.legacyPaidAmount = Number(p.paidAmount || 0);
    p.paidAmount = payInfo.paidAmount;
    p.pendingAmount = payInfo.pendingAmount;
    p.paymentStatus = payInfo.paymentStatus;
    p.paymentTransactionsCount = payInfo.paymentTransactionsCount;
    p.valuation = valuation;
    p.sellingValuation = valuation.sellingValuation;
    p.purchaseCostValuation = valuation.purchaseCostValuation;
    p.inventoryValuation = valuation.inventoryValuation;
    p.priceDisplay = valuation.priceDisplay;
    p.stock = valuation.currentAvailableStock;
    p.inventoryStock = linkedInv ? Number(linkedInv.currentStock ?? 0) : valuation.currentAvailableStock;
    p.purchasePrice =
      linkedInv?.purchaseCost != null && Number(linkedInv.purchaseCost) >= 0
        ? Number(linkedInv.purchaseCost)
        : p.purchasePrice != null && Number(p.purchasePrice) >= 0
          ? Number(p.purchasePrice)
          : null;
    if (!p.warehouse && (linkedInv?.warehouse || p.variants?.[0]?.warehouse)) {
      p.warehouse = linkedInv?.warehouse || p.variants?.[0]?.warehouse || "";
    }
    return p;
  });

  const payload = {
    products: enrichedProducts,
    total,
    page: Number(page),
    limit: Number(limit),
  };
  await cacheService.setAsync(cacheNamespace, cacheKey, payload, ttlMs);
  res.setHeader("X-Cache", "MISS");
  if (!isAdminIncludeInactive) {
    res.setHeader(
      "Cache-Control",
      isSearchQuery
        ? "public, max-age=30, stale-while-revalidate=90"
        : "public, max-age=60, stale-while-revalidate=300"
    );
  } else {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  }
  res.json(payload);

});




// ── Get Single Product ──
export const getProductById = asyncHandler(async (req, res) => {
  const rawId = String(req.params.id || "").trim();
  if (!rawId) {
    return res.status(404).json({ message: "Product not found" });
  }

  const productCacheKey = normalizeCacheKey({ id: rawId });
  const { value: cachedProduct, cacheStatus } = await cacheService.getOrSet(
    "product",
    productCacheKey,
    async () => {
      const isObjectId = mongoose.Types.ObjectId.isValid(rawId) && /^[0-9a-fA-F]{24}$/.test(rawId);
      const query = isObjectId ? { _id: rawId } : { slug: rawId };

      const product = await Product.findOne(query)
        .populate("category", "name parentCategory")
        .populate("variants.currentVendor", "storeName");

      if (!product) {
        return null;
      }

      const Review = (await import("../models/Review.js")).default;
      const dbReviews = await Review.find({
        product: product._id,
        isApproved: { $ne: false },
        status: { $ne: "disabled" },
      }).select("product rating").lean();

      const { rating, count } = calculateAverageRating(dbReviews);

      const pObj = product.toObject ? product.toObject() : { ...product };
      pObj.rating = rating;
      pObj.averageRating = rating;
      pObj.numReviews = count;
      pObj.reviewsCount = count;

      const Order = (await import("../models/Order.js")).default;
      const prodIdStr = product._id.toString();
      let prodObjId;
      try {
        prodObjId = new mongoose.Types.ObjectId(prodIdStr);
      } catch (_) {
        prodObjId = product._id;
      }

      const productOrders = await Order.find({
    $and: [
      {
        $or: [
          { "items.productId": prodObjId },
          { "items.productId": prodIdStr },
        ],
      },
      { orderStatus: { $nin: ["cancelled"] } },
      { status: { $nin: ["cancelled"] } },
    ],
  })
    .select("orderNumber totalAmount items orderStatus paymentStatus createdAt user address")
    .populate("user", "name email")
    .sort({ createdAt: -1 })
    .lean();

  // Generate rolling 6 months for sales report
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const now = new Date();
  const salesByMonth = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mName = monthNames[d.getMonth()];
    const yr = d.getFullYear();
    salesByMonth.push({
      key: `${yr}-${d.getMonth()}`,
      month: `${mName}${yr !== now.getFullYear() ? ` '${String(yr).slice(-2)}` : ""}`,
      sales: 0,
      revenue: 0,
      orders: 0,
    });
  }

  let totalUnitsSold = 0;
  let totalRevenue = 0;
  let completedPurchases = 0;
  const recentOrders = [];

  for (const order of productOrders) {
    const isCompleted = order.orderStatus === "delivered" || order.paymentStatus === "paid";
    if (isCompleted) {
      completedPurchases++;
    }

    const orderDate = new Date(order.createdAt);
    const monthKey = `${orderDate.getFullYear()}-${orderDate.getMonth()}`;
    const monthBucket = salesByMonth.find((b) => b.key === monthKey);

    let orderProductUnits = 0;
    let orderProductRevenue = 0;

    for (const item of (order.items || [])) {
      const itId = item.productId ? item.productId.toString() : "";
      if (itId === prodIdStr) {
        const qty = Number(item.quantity) || 1;
        const price = Number(item.price) || 0;
        const lineTotal = qty * price;

        totalUnitsSold += qty;
        totalRevenue += lineTotal;
        orderProductUnits += qty;
        orderProductRevenue += lineTotal;
      }
    }

    if (orderProductUnits > 0) {
      if (monthBucket) {
        monthBucket.sales += orderProductUnits;
        monthBucket.revenue = Math.round((monthBucket.revenue + orderProductRevenue) * 100) / 100;
        monthBucket.orders += 1;
      }

      if (recentOrders.length < 10) {
        recentOrders.push({
          orderId: order._id,
          orderNumber: order.orderNumber || `#ORD-${order._id.toString().slice(-6).toUpperCase()}`,
          customerName: order.user?.name || order.address?.fullName || "Customer",
          customerEmail: order.user?.email || "",
          date: order.createdAt,
          quantity: orderProductUnits,
          revenue: Math.round(orderProductRevenue * 100) / 100,
          status: order.orderStatus || "pending",
          paymentStatus: order.paymentStatus || "pending",
        });
      }
    }
  }

  pObj.salesCount = completedPurchases;
  pObj.purchasesCount = completedPurchases;

  // Normalize attributes to provide full Flipkart-style dynamic configuration
  pObj.attributes = normalizeAttributeConfig(pObj.attributes, pObj.variants);
  pObj.hasVariants = Boolean(
    pObj.variants &&
      pObj.variants.length > 0 &&
      pObj.attributes &&
      pObj.attributes.length > 0 &&
      pObj.variants.some((v) => v.attributes && v.attributes.length > 0)
  );

  pObj.analytics = {
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    totalUnitsSold,
    totalOrdersCount: productOrders.length,
    completedPurchases,
    averageRating: rating,
    modeRating: rating,
    totalReviews: count,
    salesReport: salesByMonth.map(({ month, sales, revenue, orders }) => ({
      month,
      sales,
      revenue,
      orders,
    })),
    recentOrders,
  };

  // Attach centralized variant-level valuation & authoritative VendorPayment ledger totals
  const linkedInvSingle = (pObj.inventory
    ? await Inventory.findById(pObj.inventory).lean()
    : await Inventory.findOne({ product: pObj._id }).lean());
  const singleValuation = computeItemValuation(linkedInvSingle, pObj);
  const singleSkus = [
    pObj.sku,
    linkedInvSingle?.sku,
    ...((pObj.variants || []).map((v) => v.sku).filter(Boolean)),
  ].filter(Boolean);
  const singlePayMap = await computeAuthoritativePaymentsMap([
    {
      key: String(pObj._id),
      productId: pObj._id,
      inventoryId: linkedInvSingle?._id || pObj.inventory || null,
      skus: singleSkus,
      title: pObj.title,
      payableAmount: singleValuation.totalPurchasedValue,
    },
  ]);
  const singlePayInfo = singlePayMap.get(String(pObj._id)) || {
    paidAmount: 0,
    pendingAmount: singleValuation.totalPurchasedValue,
    paymentStatus: "Unpaid",
    paymentTransactionsCount: 0,
  };
  pObj.legacyPaidAmount = Number(pObj.paidAmount || 0);
  pObj.paidAmount = singlePayInfo.paidAmount;
  pObj.pendingAmount = singlePayInfo.pendingAmount;
  pObj.paymentStatus = singlePayInfo.paymentStatus;
  pObj.paymentTransactionsCount = singlePayInfo.paymentTransactionsCount;
  pObj.valuation = singleValuation;
  pObj.sellingValuation = singleValuation.sellingValuation;
  pObj.purchaseCostValuation = singleValuation.purchaseCostValuation;
  pObj.inventoryValuation = singleValuation.inventoryValuation;
  pObj.priceDisplay = singleValuation.priceDisplay;
  pObj.stock = singleValuation.currentAvailableStock;
  pObj.inventoryStock = linkedInvSingle ? Number(linkedInvSingle.currentStock ?? 0) : singleValuation.currentAvailableStock;
  pObj.purchasePrice =
    linkedInvSingle?.purchaseCost != null && Number(linkedInvSingle.purchaseCost) >= 0
      ? Number(linkedInvSingle.purchaseCost)
      : pObj.purchasePrice != null && Number(pObj.purchasePrice) >= 0
        ? Number(pObj.purchasePrice)
        : null;
  if (!pObj.warehouse && (linkedInvSingle?.warehouse || pObj.variants?.[0]?.warehouse)) {
    pObj.warehouse = linkedInvSingle?.warehouse || pObj.variants?.[0]?.warehouse || "";
  }

      return pObj;
    },
    CACHE_TTLS.product
  );

  if (!cachedProduct) {
    return res.status(404).json({ message: "Product not found" });
  }

  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
  res.json(cachedProduct);
});


// ── Helper: Attach authoritative Review ratings to product lists ──
const attachRatingsToProducts = async (products = []) => {
  if (!Array.isArray(products) || products.length === 0) return [];
  const Review = (await import("../models/Review.js")).default;
  const pIds = products.map((p) => p._id);
  const dbReviews = await Review.find({
    product: { $in: pIds },
    isApproved: { $ne: false },
    status: { $ne: "disabled" },
  }).select("product rating").lean();

  const reviewMap = new Map();
  dbReviews.forEach((r) => {
    const k = String(r.product);
    if (!reviewMap.has(k)) reviewMap.set(k, []);
    reviewMap.get(k).push(r);
  });

  return products.map((p) => {
    const obj = p.toObject ? p.toObject() : { ...p };
    const { rating, count } = calculateAverageRating(reviewMap.get(String(obj._id)) || []);
    obj.rating = rating;
    obj.averageRating = rating;
    obj.numReviews = count;
    obj.reviewsCount = count;
    return obj;
  });
};

// ── Featured Products ──
export const getFeaturedProducts = asyncHandler(async (req, res) => {
  const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
  const { value: enriched, cacheStatus } = await cacheService.getOrSet(
    "product_list",
    normalizeCacheKey({ kind: "featured", limit }),
    async () => {
      const products = await Product.find({
        isActive: true,
        featured: true,
      })
        .populate("category", "name")
        .sort("-createdAt")
        .limit(limit)
        .lean();
      return attachRatingsToProducts(products);
    },
    CACHE_TTLS.products
  );

  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(enriched);
});


// ── Offer Products ──
export const getOffers = asyncHandler(async (req, res) => {
  const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
  const { value: enriched, cacheStatus } = await cacheService.getOrSet(
    "product_list",
    normalizeCacheKey({ kind: "offers", limit }),
    async () => {
      const products = await Product.find({
        isActive: true,
        $or: [
          { offerPrice: { $gt: 0 } },
          { "variants.compareAtPrice": { $gt: 0 } },
        ],
      })
        .populate("category", "name")
        .sort("-createdAt")
        .limit(limit)
        .lean();
      return attachRatingsToProducts(products);
    },
    CACHE_TTLS.products
  );

  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(enriched);
});


// ── Active Brands Listing (Public, 30m TTL) ──
export const getBrands = asyncHandler(async (req, res) => {
  const { value: brands, cacheStatus } = await cacheService.getOrSet(
    "brands",
    "active_list",
    async () => {
      const grouped = await Product.aggregate([
        { $match: { isActive: true, brand: { $exists: true, $ne: "" } } },
        {
          $group: {
            _id: { $trim: { input: "$brand" } },
            productCount: { $sum: 1 },
            sampleImage: { $first: { $arrayElemAt: ["$images", 0] } },
          },
        },
        { $match: { _id: { $ne: "" } } },
        { $sort: { productCount: -1, _id: 1 } },
        { $project: { _id: 0, name: "$_id", productCount: 1, image: "$sampleImage" } },
      ]);
      return grouped;
    },
    CACHE_TTLS.brands
  );

  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=1800");
  res.json({ success: true, count: brands.length, data: brands });
});


// ── Search Suggestions / Autocomplete (Public, 1m TTL) ──
export const getSearchSuggestions = asyncHandler(async (req, res) => {
  const q = String(req.query.q || req.query.search || "").trim();
  const limit = Math.min(15, Math.max(1, Number(req.query.limit) || 8));

  if (q.length < 2) {
    return res.json({ success: true, suggestions: [] });
  }

  const cacheKey = normalizeCacheKey({ q, limit });
  const { value: suggestions, cacheStatus } = await cacheService.getOrSet(
    "search_suggestions",
    cacheKey,
    async () => {
      const regex = new RegExp(escapeRegex(q), "i");
      const matches = await Product.find({
        isActive: true,
        $or: [{ title: regex }, { brand: regex }, { subCategory: regex }],
      })
        .select("_id title slug brand images category variants.sellingPrice offerPrice price")
        .populate("category", "name")
        .sort("-createdAt")
        .limit(limit)
        .lean();

      return matches.map((p) => {
        const v = p.variants?.[0] || {};
        return {
          id: p._id,
          title: p.title,
          slug: p.slug || p._id,
          brand: p.brand || "",
          category: p.category?.name || "",
          price: Number(v.sellingPrice || p.offerPrice || p.price || 0),
          image: p.images?.[0] || "",
        };
      });
    },
    CACHE_TTLS.search_suggestions
  );

  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  res.json({ success: true, suggestions });
});




// ── Create Product (Admin) ──
export const createProduct = asyncHandler(async (req, res) => {
  let categoryId = req.body.category;

  if (categoryId && typeof categoryId === "string" && !mongoose.Types.ObjectId.isValid(categoryId)) {
    const cleanCat = categoryId.trim();
    const firstWord = cleanCat.split(/[\s&]+/)[0];
    const foundCategory = await Category.findOne({
      $or: [
        { name: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
        { slug: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
        { name: { $regex: new RegExp(escapeRegex(firstWord), "i") } },
        { slug: { $regex: new RegExp(escapeRegex(firstWord), "i") } },
      ]
    });
    if (foundCategory) {
      categoryId = foundCategory._id;
    } else {
      const firstCat = await Category.findOne({});
      if (firstCat) categoryId = firstCat._id;
    }
  }

  const title = req.body.title || req.body.name || "New Product";
  const brand = req.body.brand || req.body.vendor || "Generic";
  const description = req.body.description || "Product description";

  let specifications = req.body.specifications;
  if (typeof specifications === "string") {
    try {
      specifications = JSON.parse(specifications);
    } catch (e) {
      specifications = [];
    }
  }
  if (Array.isArray(specifications)) {
    specifications = specifications
      .map(s => ({
        key: typeof s?.key === "string" ? s.key.trim() : String(s?.key || "").trim(),
        value: typeof s?.value === "string" ? s.value.trim() : String(s?.value || "").trim(),
      }))
      .filter(s => s.key || s.value);
  } else {
    specifications = [];
  }

  let faqs = req.body.faqs || [];
  if (typeof faqs === "string") {
    try {
      faqs = JSON.parse(faqs);
    } catch (e) {
      faqs = [];
    }
  }
  if (Array.isArray(faqs)) {
    faqs = faqs
      .map(f => ({
        question: typeof f?.question === "string" ? f.question.trim() : String(f?.question || "").trim(),
        answer: typeof f?.answer === "string" ? f.answer.trim() : String(f?.answer || "").trim(),
      }))
      .filter(f => f.question || f.answer);
  } else {
    faqs = [];
  }

  let inventoryDoc = null;
  const inventoryId = req.body.inventoryId || req.body.inventory || null;
  if (inventoryId) {
    inventoryDoc = await Inventory.findById(inventoryId);
  }
  if (!inventoryDoc && req.body.sku) {
    inventoryDoc = await Inventory.findOne({ sku: req.body.sku });
  }
  if (!inventoryDoc && title) {
    inventoryDoc = await Inventory.findOne({
      title: { $regex: new RegExp(`^${escapeRegex(title)}$`, "i") },
      isAddedToProducts: { $ne: true },
    });
  }

  const finalInventoryId = inventoryDoc?._id || inventoryId || null;
  const finalSku = req.body.sku || inventoryDoc?.sku || `SKU-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  let variants = req.body.variants;
  const seenSkus = new Set();
  const seenCombKeys = new Set();

  // Resolve top-level Original Price & Discounted (Selling) Price
  const rawOrigInput =
    req.body.originalPrice !== undefined && req.body.originalPrice !== "" && req.body.originalPrice !== null
      ? Number(req.body.originalPrice)
      : (req.body.compareAtPrice !== undefined && req.body.compareAtPrice !== "" && req.body.compareAtPrice !== null
          ? Number(req.body.compareAtPrice)
          : null);
  const rawDiscountInput =
    req.body.discountedPrice !== undefined && req.body.discountedPrice !== "" && req.body.discountedPrice !== null
      ? Number(req.body.discountedPrice)
      : (req.body.offerPrice !== undefined && req.body.offerPrice !== "" && req.body.offerPrice !== null
          ? Number(req.body.offerPrice)
          : null);
  const rawPriceInput =
    req.body.price !== undefined && req.body.price !== "" && req.body.price !== null
      ? Number(req.body.price)
      : null;

  const baseSellingPrice =
    rawDiscountInput != null && !isNaN(rawDiscountInput) && rawDiscountInput > 0
      ? rawDiscountInput
      : (rawPriceInput != null && !isNaN(rawPriceInput) && rawPriceInput >= 0
          ? rawPriceInput
          : (rawOrigInput != null && !isNaN(rawOrigInput) && rawOrigInput > 0
              ? rawOrigInput
              : (inventoryDoc?.price || 99)));
  const baseCompareAtPrice =
    rawOrigInput != null && !isNaN(rawOrigInput) && rawOrigInput > baseSellingPrice
      ? rawOrigInput
      : null;

  const resolvedPurchasePrice =
    req.body.purchasePrice !== undefined && req.body.purchasePrice !== "" && req.body.purchasePrice !== null
      ? Math.max(0, Number(req.body.purchasePrice) || 0)
      : inventoryDoc && inventoryDoc.purchaseCost !== null && inventoryDoc.purchaseCost !== undefined
        ? Math.max(0, Number(inventoryDoc.purchaseCost) || 0)
        : null;

  if (!variants || !Array.isArray(variants) || variants.length === 0) {
    const stock = req.body.stock !== undefined ? Number(req.body.stock) : (inventoryDoc?.currentStock ?? 10);
    variants = [{
      sku: finalSku,
      attributes: [],
      combinationKey: "",
      sellingPrice: baseSellingPrice,
      compareAtPrice: baseCompareAtPrice,
      currentVendorPrice: resolvedPurchasePrice,
      currentStock: stock,
      warehouse: req.body.warehouse || inventoryDoc?.warehouse || "",
      isActive: req.body.isActive !== undefined ? req.body.isActive : true,
    }];
  } else {
    variants = variants.map((v, idx) => {
      const combKey = normalizeCombinationKey(v.attributes);
      let sku = v.sku?.trim() || `${finalSku}-VAR-${idx + 1}`;
      if (seenSkus.has(sku.toLowerCase())) {
        const baseDup = sku;
        let suffixNum = 2;
        while (seenSkus.has(`${baseDup}-${suffixNum}`.toLowerCase())) {
          suffixNum += 1;
        }
        sku = `${baseDup}-${suffixNum}`;
      }
      seenSkus.add(sku.toLowerCase());
      if (combKey) seenCombKeys.add(combKey);

      const vOrigInput =
        v.originalPrice != null && v.originalPrice !== "" ? Number(v.originalPrice) : null;
      const vDiscInput =
        v.discountedPrice != null && v.discountedPrice !== "" ? Number(v.discountedPrice) : null;

      let vSell;
      let vCompare;
      if (vOrigInput != null && !isNaN(vOrigInput) && vOrigInput > 0) {
        if (vDiscInput != null && !isNaN(vDiscInput) && vDiscInput > 0 && vDiscInput < vOrigInput) {
          vSell = vDiscInput;
          vCompare = vOrigInput;
        } else {
          vSell = vOrigInput;
          vCompare = null;
        }
      } else {
        vSell = Number(v.sellingPrice) >= 0 ? Number(v.sellingPrice) : baseSellingPrice;
        const vRawCompare =
          v.compareAtPrice != null && v.compareAtPrice !== ""
            ? Number(v.compareAtPrice)
            : (v.compareAtPrice === undefined && variants.length === 1 ? baseCompareAtPrice : null);
        vCompare = vRawCompare != null && !isNaN(vRawCompare) && vRawCompare > vSell ? vRawCompare : null;
      }

      const rawVarVendor =
        v.currentVendorPrice !== undefined && v.currentVendorPrice !== "" && v.currentVendorPrice !== null
          ? v.currentVendorPrice
          : v.vendorPurchasePrice !== undefined && v.vendorPurchasePrice !== "" && v.vendorPurchasePrice !== null
            ? v.vendorPurchasePrice
            : undefined;
      const vVendorPrice =
        rawVarVendor !== undefined
          ? Math.max(0, Number(rawVarVendor) || 0)
          : resolvedPurchasePrice;

      return {
        ...v,
        sku,
        attributes: Array.isArray(v.attributes) ? v.attributes : [],
        combinationKey: combKey,
        sellingPrice: vSell,
        compareAtPrice: vCompare,
        currentVendorPrice: vVendorPrice,
        currentStock: Number(v.currentStock) >= 0 ? Number(v.currentStock) : (Number(req.body.stock) || 0),
        image: v.image || (Array.isArray(v.images) && v.images[0]) || "",
        images: Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []),
        warehouse: v.warehouse || req.body.warehouse || inventoryDoc?.warehouse || "",
        isActive: v.isActive !== false,
      };
    });
  }

  // Derive top-level originalPrice & offerPrice from primary variant for consistent storefront & offer queries
  const primaryVariantForPrice = variants.find((v) => v.isActive !== false) || variants[0];
  const resolvedOriginalPrice =
    primaryVariantForPrice?.compareAtPrice && primaryVariantForPrice.compareAtPrice > primaryVariantForPrice.sellingPrice
      ? primaryVariantForPrice.compareAtPrice
      : (rawOrigInput && rawOrigInput > (primaryVariantForPrice?.sellingPrice ?? 0)
          ? rawOrigInput
          : (primaryVariantForPrice?.sellingPrice ?? null));
  const resolvedOfferPrice =
    primaryVariantForPrice?.compareAtPrice && primaryVariantForPrice.compareAtPrice > primaryVariantForPrice.sellingPrice
      ? primaryVariantForPrice.sellingPrice
      : null;

  const maxPurchasedStock = await getAllocatableStockCap(
    { purchasedStock: Number(req.body.purchasedStock || 0) },
    inventoryDoc,
    Number(req.body.stock ?? 0)
  );
  let totalAllocatedVariantStock = 0;
  try {
    totalAllocatedVariantStock = assertValidVariantAllocation(variants, maxPurchasedStock, {
      enforceWhenZeroCap: Boolean(inventoryDoc),
    });
  } catch (allocErr) {
    res.status(allocErr.statusCode || 400);
    throw allocErr;
  }

  const rawSubCategory = req.body.subCategory || req.body.subcategory || "";
  const subCategory = typeof rawSubCategory === "string" ? rawSubCategory.trim() : "";

  // Standard & Product Images: if empty or placeholder, pick a random image from variants
  let productImages = req.body.images;
  if (!Array.isArray(productImages)) {
    productImages = productImages ? [productImages] : [];
  }
  productImages = productImages.filter(img => img && typeof img === "string" && !img.includes("placehold.co"));

  if (productImages.length === 0) {
    const allVariantImgs = Array.from(new Set(
      variants.flatMap(v => Array.isArray(v.images) ? v.images : (v.image ? [v.image] : [])).filter(img => img && typeof img === "string" && !img.includes("placehold.co"))
    ));
    if (allVariantImgs.length > 0) {
      const randomImg = allVariantImgs[Math.floor(Math.random() * allVariantImgs.length)];
      const rest = allVariantImgs.filter(img => img !== randomImg);
      productImages = [randomImg, ...rest];
    } else {
      productImages = ["https://placehold.co/300x300?text=No+Image"];
    }
  }

  let attributes = [];
  if (Array.isArray(req.body.attributes)) {
    attributes = normalizeAttributeConfig(req.body.attributes, variants);
  }
  const hasVariants = Boolean(
    variants &&
      variants.length > 0 &&
      attributes &&
      attributes.length > 0 &&
      variants.some((v) => v.attributes && v.attributes.length > 0)
  );

  // Derive top-level purchasePrice from active variant vendor purchase prices when provided
  const activeVarVendorPrices = variants
    .filter((v) => v.isActive !== false && v.currentVendorPrice !== null && v.currentVendorPrice !== undefined && Number(v.currentVendorPrice) >= 0)
    .map((v) => Number(v.currentVendorPrice));
  const finalProductPurchasePrice =
    activeVarVendorPrices.length > 0
      ? Math.min(...activeVarVendorPrices)
      : resolvedPurchasePrice;

  // If re-adding from a restored Inventory item that preserved its previous Product ID,
  // reuse that ObjectId (when free) so CMS Featured Products, Reviews, Wishlists & links reconnect seamlessly.
  let preservedProductId = null;
  const candidatePrevId = inventoryDoc?.savedProductDraft?.previousProductId;
  if (candidatePrevId && mongoose.Types.ObjectId.isValid(candidatePrevId)) {
    const idTaken = await Product.exists({ _id: candidatePrevId });
    if (!idTaken) {
      preservedProductId = new mongoose.Types.ObjectId(candidatePrevId);
    }
  }

  const productData = {
    ...req.body,
    ...(preservedProductId ? { _id: preservedProductId } : {}),
    isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    featured:
      req.body.featured !== undefined
        ? Boolean(req.body.featured)
        : Boolean(inventoryDoc?.savedProductDraft?.featured),
    images: productImages,
    title,
    brand: brand || inventoryDoc?.brand || "Generic",
    vendor: req.body.vendor || req.body.vendorId || inventoryDoc?.vendor || null,
    paymentMethod: req.body.paymentMethod || "Bank Transfer",
    paidAmount: Number(req.body.paidAmount) || inventoryDoc?.paidAmount || 0,
    warehouse: req.body.warehouse || inventoryDoc?.warehouse || "",
    description: description || inventoryDoc?.description || "",
    category: categoryId,
    subCategory,
    attributes,
    variants,
    hasVariants,
    originalPrice: resolvedOriginalPrice,
    offerPrice: resolvedOfferPrice,
    purchasePrice: finalProductPurchasePrice,
    deliveryCharge: Number(req.body.deliveryCharge) || 0,
    weight: req.body.weight !== undefined && req.body.weight !== "" && req.body.weight !== null ? Number(req.body.weight) : null,
    weightUnit: ["kg", "g", "lb", "oz"].includes(req.body.weightUnit) ? req.body.weightUnit : "kg",
    dimensions: req.body.dimensions && typeof req.body.dimensions === "object"
      ? {
          length: req.body.dimensions.length !== "" && req.body.dimensions.length != null ? Number(req.body.dimensions.length) : null,
          width: req.body.dimensions.width !== "" && req.body.dimensions.width != null ? Number(req.body.dimensions.width) : null,
          height: req.body.dimensions.height !== "" && req.body.dimensions.height != null ? Number(req.body.dimensions.height) : null,
          unit: ["cm", "in", "mm", "m"].includes(req.body.dimensions.unit) ? req.body.dimensions.unit : "cm",
        }
      : { length: null, width: null, height: null, unit: "cm" },
    fragile: Boolean(req.body.fragile),
    packageSize: typeof req.body.packageSize === "string" ? req.body.packageSize.trim() : "",
    purchasedStock: maxPurchasedStock,
    stock: totalAllocatedVariantStock,
    specifications,
    faqs: faqs.length > 0 ? faqs : (inventoryDoc?.faqs || []),
    productReferral: normalizeProductReferral(req.body.productReferral),
    inventory: finalInventoryId,
    createdBy: req.user?._id || new mongoose.Types.ObjectId(),
  };

  console.log("productData.variants BEFORE SAVE:", JSON.stringify(productData.variants, null, 2));

  const product = new Product(productData);
  const createdProduct = await product.save();

  if (Array.isArray(createdProduct.faqs) && createdProduct.faqs.length > 0) {
    try {
      await syncFaqsToCms(createdProduct.faqs, "Products");
    } catch (faqErr) {
      console.error("Failed to sync FAQs to CMS:", faqErr);
    }
  }

  if (inventoryDoc) {
    try {
      inventoryDoc.isAddedToProducts = true;
      inventoryDoc.product = createdProduct._id;
      inventoryDoc.deletedFromInventory = false;
      inventoryDoc.deletedFromInventoryAt = null;
      inventoryDoc.savedProductDraft = null;
      if (createdProduct.title) inventoryDoc.title = createdProduct.title;
      if (createdProduct.brand) inventoryDoc.brand = createdProduct.brand;
      if (createdProduct.vendor) inventoryDoc.vendor = createdProduct.vendor;
      if (createdProduct.category) {
        inventoryDoc.category = createdProduct.category;
        const catDoc = await Category.findById(createdProduct.category).lean();
        if (catDoc) {
          inventoryDoc.categoryName = catDoc.name || inventoryDoc.categoryName;
          inventoryDoc.categoryCode = catDoc.code || "";
          const matchedSub = catDoc.subCategories?.find(
            (sc) => (sc.name || "").toLowerCase() === String(createdProduct.subCategory || "").toLowerCase()
          );
          inventoryDoc.subCategoryCode = matchedSub?.code || "";
        }
      }
      if (createdProduct.subCategory !== undefined) {
        inventoryDoc.subCategory = createdProduct.subCategory || "";
      }
      if (createdProduct.warehouse) {
        inventoryDoc.warehouse = createdProduct.warehouse;
      }
      if (createdProduct.deliveryCharge !== undefined) {
        inventoryDoc.deliveryCharge = Number(createdProduct.deliveryCharge) || 0;
      }
      if (createdProduct.description !== undefined) {
        inventoryDoc.description = createdProduct.description;
      }
      if (Array.isArray(createdProduct.specifications)) {
        inventoryDoc.specifications = createdProduct.specifications;
      }
      if (Array.isArray(createdProduct.faqs)) {
        inventoryDoc.faqs = createdProduct.faqs;
      }
      const cleanProdImgs = (createdProduct.images || []).filter(
        (img) => typeof img === "string" && img.trim() && !img.includes("placehold.co")
      );
      if (cleanProdImgs.length > 0) {
        inventoryDoc.images = cleanProdImgs;
      }
      // Keep inventoryDoc.price aligned with primary selling price; only sync purchaseCost if explicitly set on variants/product
      if (primaryVariantForPrice?.sellingPrice != null && Number(primaryVariantForPrice.sellingPrice) >= 0) {
        inventoryDoc.price = Number(primaryVariantForPrice.sellingPrice);
      }
      if (finalProductPurchasePrice != null && (inventoryDoc.purchaseCost == null || Number(inventoryDoc.purchaseCost) === 0 || activeVarVendorPrices.length > 0)) {
        inventoryDoc.purchaseCost = Number(finalProductPurchasePrice);
      }
      await inventoryDoc.save();
      cacheService.invalidateInventory(inventoryDoc._id);
    } catch (invErr) {
      console.error("Error linking inventory item:", invErr);
    }
  } else if (finalInventoryId) {
    try {
      await Inventory.findByIdAndUpdate(finalInventoryId, {
        isAddedToProducts: true,
        product: createdProduct._id,
        deletedFromInventory: false,
        deletedFromInventoryAt: null,
        savedProductDraft: null,
      });
      cacheService.invalidateInventory(finalInventoryId);
    } catch (invErr) {
      console.error("Error linking inventory item:", invErr);
    }
  }

  cacheService.invalidateProduct(createdProduct._id);
  // Real-time synchronization event for product creation
  notifyProductCreated(createdProduct);

  res.status(201).json(createdProduct);
});


// ── Update Product (Admin) ──
export const updateProduct = asyncHandler(async (req, res) => {

  const product = await Product.findById(req.params.id);

  if (!product) {
    res.status(404);
    throw new Error("Product not found");
  }

  if (
    req.body.price !== undefined ||
    req.body.stock !== undefined ||
    req.body.originalPrice !== undefined ||
    req.body.discountedPrice !== undefined ||
    req.body.compareAtPrice !== undefined
  ) {
    const rawOrig =
      req.body.originalPrice !== undefined && req.body.originalPrice !== "" && req.body.originalPrice !== null
        ? Number(req.body.originalPrice)
        : (req.body.compareAtPrice !== undefined && req.body.compareAtPrice !== "" && req.body.compareAtPrice !== null
            ? Number(req.body.compareAtPrice)
            : null);
    const rawDisc =
      req.body.discountedPrice !== undefined && req.body.discountedPrice !== "" && req.body.discountedPrice !== null
        ? Number(req.body.discountedPrice)
        : null;
    const resolvedSell =
      rawDisc != null && !isNaN(rawDisc) && rawDisc > 0
        ? rawDisc
        : (req.body.price !== undefined && req.body.price !== "" ? Number(req.body.price) : (rawOrig ?? product.variants?.[0]?.sellingPrice ?? 0));
    const resolvedCompare = rawOrig != null && !isNaN(rawOrig) && rawOrig > resolvedSell ? rawOrig : null;

    if (!product.variants || product.variants.length === 0) {
      product.variants = [{
        sku: `SKU-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        sellingPrice: resolvedSell,
        compareAtPrice: resolvedCompare,
        currentStock: Number(req.body.stock) || 0,
        isActive: true,
      }];
    } else if (!req.body.variants || req.body.variants.length === 0) {
      if (req.body.price !== undefined || req.body.discountedPrice !== undefined || req.body.originalPrice !== undefined) {
        product.variants[0].sellingPrice = resolvedSell;
      }
      if (req.body.originalPrice !== undefined || req.body.compareAtPrice !== undefined || req.body.discountedPrice !== undefined) {
        product.variants[0].compareAtPrice = resolvedCompare;
      }
      if (req.body.stock !== undefined) product.variants[0].currentStock = Number(req.body.stock);
    }
    product.markModified("variants");
  }

  const updateData = { ...req.body };

  if (updateData.variants && Array.isArray(updateData.variants)) {
    const existingVariants = product.variants || [];
    const existingById = new Map();
    const existingByKey = new Map();
    existingVariants.forEach((v) => {
      if (v._id) existingById.set(v._id.toString(), v);
      const k = v.combinationKey || normalizeCombinationKey(v.attributes);
      if (k) existingByKey.set(k, v);
    });

    const baseSku = product.variants?.[0]?.sku ? product.variants[0].sku.split('-VAR-')[0] : `SKU-${Date.now()}`;
    const reconciledVariants = [];
    const seenSkus = new Set();
    let hasExplicitVariantVendorPrice = false;

    updateData.variants.forEach((v, idx) => {
      const combKey = normalizeCombinationKey(v.attributes);
      const existing =
        (v._id && existingById.get(v._id.toString())) ||
        (combKey && existingByKey.get(combKey)) ||
        (v.sku && existingVariants.find((ev) => ev.sku === v.sku.trim()));

      let sku = v.sku?.trim() || existing?.sku || `${baseSku}-VAR-${idx + 1}`;
      if (seenSkus.has(sku.toLowerCase())) {
        const baseDup = sku;
        let suffixNum = 2;
        while (seenSkus.has(`${baseDup}-${suffixNum}`.toLowerCase())) {
          suffixNum += 1;
        }
        sku = `${baseDup}-${suffixNum}`;
      }
      seenSkus.add(sku.toLowerCase());

      const vOrigInput =
        v.originalPrice != null && v.originalPrice !== "" ? Number(v.originalPrice) : null;
      const vDiscInput =
        v.discountedPrice != null && v.discountedPrice !== "" ? Number(v.discountedPrice) : null;

      let vSell;
      let vCompare;
      if (vOrigInput != null && !isNaN(vOrigInput) && vOrigInput > 0) {
        if (vDiscInput != null && !isNaN(vDiscInput) && vDiscInput > 0 && vDiscInput < vOrigInput) {
          vSell = vDiscInput;
          vCompare = vOrigInput;
        } else {
          vSell = vOrigInput;
          vCompare = null;
        }
      } else {
        vSell = Number(v.sellingPrice) >= 0 ? Number(v.sellingPrice) : (existing?.sellingPrice || 0);
        const vRawCompare = v.compareAtPrice != null && v.compareAtPrice !== "" ? Number(v.compareAtPrice) : null;
        vCompare = vRawCompare != null && !isNaN(vRawCompare) && vRawCompare > vSell ? vRawCompare : null;
      }

      // Preserve existing variant stock when stock is not explicitly provided
      const parsedStock =
        v.currentStock !== undefined && v.currentStock !== "" && v.currentStock !== null
          ? Number(v.currentStock)
          : (existing ? Number(existing.currentStock || 0) : 0);

      const rawVarVendor =
        v.currentVendorPrice !== undefined && v.currentVendorPrice !== "" && v.currentVendorPrice !== null
          ? v.currentVendorPrice
          : v.vendorPurchasePrice !== undefined && v.vendorPurchasePrice !== "" && v.vendorPurchasePrice !== null
            ? v.vendorPurchasePrice
            : undefined;
      if (rawVarVendor !== undefined && Number.isFinite(Number(rawVarVendor)) && Number(rawVarVendor) >= 0) {
        hasExplicitVariantVendorPrice = true;
      }

      reconciledVariants.push({
        _id: existing?._id || (v._id && mongoose.Types.ObjectId.isValid(v._id) ? v._id : new mongoose.Types.ObjectId()),
        sku,
        attributes: Array.isArray(v.attributes) ? v.attributes : [],
        combinationKey: combKey,
        sellingPrice: vSell,
        compareAtPrice: vCompare,
        currentVendorPrice:
          rawVarVendor !== undefined && Number.isFinite(Number(rawVarVendor)) && Number(rawVarVendor) >= 0
            ? Math.max(0, Number(rawVarVendor))
            : (existing?.currentVendorPrice ?? product.purchasePrice ?? undefined),
        currentStock: parsedStock,
        image: v.image || (Array.isArray(v.images) && v.images[0]) || existing?.image || "",
        images: Array.isArray(v.images) ? v.images : (v.image ? [v.image] : (existing?.images || [])),
        warehouse: v.warehouse || existing?.warehouse || product.warehouse || "",
        currentVendor: v.currentVendor || existing?.currentVendor || product.vendor || null,
        isActive: v.isActive !== false,
      });
    });

    // Guard against accidentally deleting a variant that still holds stock (> 0)
    if (!req.body.forceDeleteWithStock) {
      const retainedIds = new Set(reconciledVariants.map((v) => String(v._id)));
      const retainedSkus = new Set(reconciledVariants.map((v) => v.sku));
      const deletedWithStock = existingVariants.filter(
        (ev) => !retainedIds.has(String(ev._id)) && !retainedSkus.has(ev.sku) && Number(ev.currentStock || 0) > 0
      );
      if (deletedWithStock.length > 0) {
        const names = deletedWithStock.map((v) => `${v.sku} (${v.currentStock} units)`).join(", ");
        res.status(400);
        throw new Error(
          `Cannot delete variant(s) with remaining stock: ${names}. Set their stock to 0 or reallocate before deleting.`
        );
      }
    }

    const linkedInvDoc = product.inventory
      ? await Inventory.findById(product.inventory).lean()
      : await Inventory.findOne({ product: product._id }).lean();

    const maxCap = await getAllocatableStockCap(product, linkedInvDoc, Number(req.body.stock ?? 0));
    try {
      assertValidVariantAllocation(reconciledVariants, maxCap, {
        enforceWhenZeroCap: Boolean(linkedInvDoc),
      });
    } catch (allocErr) {
      res.status(allocErr.statusCode || 400);
      throw allocErr;
    }

    if (maxCap > 0) {
      updateData.purchasedStock = Math.max(Number(product.purchasedStock) || 0, Number(linkedInvDoc?.purchasedStock) || maxCap);
    }
    updateData.variants = reconciledVariants;

    // Synchronize top-level originalPrice & offerPrice from reconciled primary variant
    const primaryVar = reconciledVariants.find((v) => v.isActive !== false) || reconciledVariants[0];
    if (primaryVar) {
      if (primaryVar.compareAtPrice && primaryVar.compareAtPrice > primaryVar.sellingPrice) {
        updateData.originalPrice = primaryVar.compareAtPrice;
        updateData.offerPrice = primaryVar.sellingPrice;
      } else {
        updateData.originalPrice = primaryVar.sellingPrice;
        updateData.offerPrice = null;
      }
    }

    // When admin explicitly enters per-variant vendor purchase prices, keep top-level purchasePrice aligned with active minimum
    if (hasExplicitVariantVendorPrice) {
      const explicitVarCosts = reconciledVariants
        .filter((v) => v.isActive !== false && v.currentVendorPrice != null && Number(v.currentVendorPrice) >= 0)
        .map((v) => Number(v.currentVendorPrice));
      if (explicitVarCosts.length > 0) {
        updateData.purchasePrice = Math.min(...explicitVarCosts);
        updateData._syncPurchaseCostToInventory = true;
      }
    }
  } else if (
    req.body.originalPrice !== undefined ||
    req.body.discountedPrice !== undefined ||
    req.body.compareAtPrice !== undefined ||
    req.body.price !== undefined
  ) {
    const primaryVar = product.variants?.find((v) => v.isActive !== false) || product.variants?.[0];
    if (primaryVar) {
      if (primaryVar.compareAtPrice && primaryVar.compareAtPrice > primaryVar.sellingPrice) {
        updateData.originalPrice = primaryVar.compareAtPrice;
        updateData.offerPrice = primaryVar.sellingPrice;
      } else {
        updateData.originalPrice = primaryVar.sellingPrice;
        updateData.offerPrice = null;
      }
    }
  }

  if (Array.isArray(req.body.attributes)) {
    const varsForAttr = updateData.variants || product.variants || [];
    updateData.attributes = normalizeAttributeConfig(req.body.attributes, varsForAttr);
    updateData.hasVariants = Boolean(
      varsForAttr.length > 0 &&
        updateData.attributes.length > 0 &&
        varsForAttr.some((v) => v.attributes && v.attributes.length > 0)
    );
  }

  if (req.body.subCategory !== undefined || req.body.subcategory !== undefined) {
    const rawSubCat = req.body.subCategory !== undefined ? req.body.subCategory : req.body.subcategory;
    updateData.subCategory = typeof rawSubCat === "string" ? rawSubCat.trim() : "";
  }

  // Resolve category if provided (string name or ObjectId)
  if (req.body.category) {
    let categoryId = req.body.category;
    if (typeof categoryId === "string" && !mongoose.Types.ObjectId.isValid(categoryId)) {
      const cleanCat = categoryId.trim();
      const firstWord = cleanCat.split(/[\s&]+/)[0];
      const foundCategory = await Category.findOne({
        $or: [
          { name: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
          { slug: { $regex: new RegExp(`^${escapeRegex(cleanCat)}$`, "i") } },
          { name: { $regex: new RegExp(escapeRegex(firstWord), "i") } },
          { slug: { $regex: new RegExp(escapeRegex(firstWord), "i") } },
        ]
      });
      if (foundCategory) {
        updateData.category = foundCategory._id;
      } else {
        delete updateData.category;
      }
    } else if (mongoose.Types.ObjectId.isValid(categoryId)) {
      updateData.category = categoryId;
    } else {
      delete updateData.category;
    }
  }

  if (req.body.specifications !== undefined) {
    let specifications = req.body.specifications;
    if (typeof specifications === "string") {
      try {
        specifications = JSON.parse(specifications);
      } catch (e) {
        specifications = [];
      }
    }
    if (Array.isArray(specifications)) {
      updateData.specifications = specifications
        .map(s => ({
          key: typeof s?.key === "string" ? s.key.trim() : String(s?.key || "").trim(),
          value: typeof s?.value === "string" ? s.value.trim() : String(s?.value || "").trim(),
        }))
        .filter(s => s.key || s.value);
    } else {
      updateData.specifications = [];
    }
  }

  if (req.body.faqs !== undefined) {
    let faqs = req.body.faqs;
    if (typeof faqs === "string") {
      try {
        faqs = JSON.parse(faqs);
      } catch (e) {
        faqs = [];
      }
    }
    if (Array.isArray(faqs)) {
      updateData.faqs = faqs
        .map(f => ({
          question: typeof f?.question === "string" ? f.question.trim() : String(f?.question || "").trim(),
          answer: typeof f?.answer === "string" ? f.answer.trim() : String(f?.answer || "").trim(),
        }))
        .filter(f => f.question || f.answer);
      if (updateData.faqs.length > 0) {
        try {
          await syncFaqsToCms(updateData.faqs, "Products");
        } catch (faqErr) {
          console.error("Failed to sync FAQs to CMS on update:", faqErr);
        }
      }
    } else {
      updateData.faqs = [];
    }
  }

  // Handle images on update: if empty or placeholder, pick random image from variants
  if (updateData.images !== undefined) {
    let finalImgs = Array.isArray(updateData.images) ? updateData.images : (updateData.images ? [updateData.images] : []);
    finalImgs = finalImgs.filter(img => img && typeof img === "string" && !img.includes("placehold.co"));
    if (finalImgs.length === 0) {
      const vars = updateData.variants || product.variants || [];
      const allVariantImgs = Array.from(new Set(
        vars.flatMap(v => Array.isArray(v.images) ? v.images : (v.image ? [v.image] : [])).filter(img => img && typeof img === "string" && !img.includes("placehold.co"))
      ));
      if (allVariantImgs.length > 0) {
        const randomImg = allVariantImgs[Math.floor(Math.random() * allVariantImgs.length)];
        const rest = allVariantImgs.filter(img => img !== randomImg);
        finalImgs = [randomImg, ...rest];
      }
    }
    if (finalImgs.length > 0) {
      updateData.images = finalImgs;
    }
  }

  delete updateData.price;
  delete updateData.stock;
  const shouldSyncPurchaseCostToInv = Boolean(updateData._syncPurchaseCostToInventory) || req.body.purchasePrice !== undefined;
  delete updateData._syncPurchaseCostToInventory;
  // Never allow product edits to independently overwrite vendor payment ledger totals or vendor purchase price unless explicitly passed
  delete updateData.paidAmount;
  if (req.body.purchasePrice === undefined && !shouldSyncPurchaseCostToInv) {
    delete updateData.purchasePrice;
  }

  if (updateData.productReferral !== undefined) {
    const existingRef = product.productReferral?.toObject
      ? product.productReferral.toObject()
      : (product.productReferral || {});
    updateData.productReferral = normalizeProductReferral({
      ...existingRef,
      ...(updateData.productReferral && typeof updateData.productReferral === "object" ? updateData.productReferral : {}),
    });
  }

  const previousTitle = product.title;
  const previousVendorId = product.vendor;

  // Keep product.vendor ObjectId & variant currentVendor synced when brand/vendor is edited
  if (req.body.brand !== undefined || req.body.vendor !== undefined) {
    const vendorLookup = String(req.body.vendor || req.body.brand || "").trim();
    if (vendorLookup) {
      if (mongoose.Types.ObjectId.isValid(vendorLookup)) {
        updateData.vendor = new mongoose.Types.ObjectId(vendorLookup);
        const foundVendor = await Vendor.findById(updateData.vendor).select("storeName name");
        if (foundVendor && !req.body.brand) {
          updateData.brand = foundVendor.storeName || foundVendor.name || updateData.brand;
        }
      } else {
        const foundVendor = await Vendor.findOne({
          $or: [
            { storeName: { $regex: new RegExp(`^${escapeRegex(vendorLookup)}$`, "i") } },
            { name: { $regex: new RegExp(`^${escapeRegex(vendorLookup)}$`, "i") } },
          ],
        });
        if (foundVendor) {
          updateData.vendor = foundVendor._id;
          updateData.brand = foundVendor.storeName || foundVendor.name || vendorLookup;
        }
      }
    }
  }

  Object.assign(product, updateData);
  if (updateData.vendor && Array.isArray(product.variants)) {
    product.variants.forEach((v) => {
      v.currentVendor = updateData.vendor;
    });
    product.markModified("variants");
  }
  if (req.body.warehouse !== undefined && product.warehouse && Array.isArray(product.variants)) {
    product.variants.forEach((v) => {
      v.warehouse = product.warehouse;
    });
    product.markModified("variants");
  }
  if (updateData.productReferral !== undefined && typeof product.markModified === "function") {
    product.markModified("productReferral");
  }

  const totalVariantStock = product.variants && product.variants.length > 0
    ? product.variants.reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0)
    : (req.body.stock !== undefined ? Number(req.body.stock) : product.stock);
  product.stock = totalVariantStock;

  const updatedProduct = await product.save();

  // Sync ALL shared Product Edit fields bidirectionally to linked inventory item(s)
  try {
    const newPrice = req.body.price !== undefined ? Number(req.body.price) : product.variants?.[0]?.sellingPrice;
    const newTitle = req.body.title || product.title;

    // Resolve Category name & codes once if category or subCategory was updated
    let resolvedCatDoc = null;
    if (product.category && (req.body.category !== undefined || req.body.subCategory !== undefined || req.body.subcategory !== undefined)) {
      resolvedCatDoc = await Category.findById(product.category).lean();
    }

    const invOrConditions = [
      ...(product.inventory ? [{ _id: product.inventory }] : []),
      { product: product._id },
      ...((product.variants || []).map((v) => v.sku).filter(Boolean).map((sku) => ({ sku }))),
      ...(product.title ? [{ title: { $regex: new RegExp(`^${escapeRegex(product.title.trim())}$`, "i") } }] : []),
      ...(previousTitle && previousTitle !== product.title
        ? [{ title: { $regex: new RegExp(`^${escapeRegex(previousTitle.trim())}$`, "i") } }]
        : []),
    ];

    if (invOrConditions.length > 0) {
      const invItems = await Inventory.find({ $or: invOrConditions });
      for (const inv of invItems) {
        let changed = false;
        const oldInvWarehouse = inv.warehouse;

        if (!inv.product) {
          inv.product = product._id;
          inv.isAddedToProducts = true;
          changed = true;
        }
        if (product.purchasedStock && (!inv.purchasedStock || inv.purchasedStock < product.purchasedStock)) {
          inv.purchasedStock = product.purchasedStock;
          changed = true;
        }
        // NOTE: Do NOT inflate inv.currentStock upward from product edits — physical inventory is authoritative and only changes via Inventory Adjust / Purchase Receipt.
        // NOTE: On single-variant products, keep inv.price in sync; on multi-variant products, keep inv.price aligned with primary variant sellingPrice while valuationService strictly computes per-variant totals.
        if (newPrice !== undefined && !isNaN(newPrice) && inv.price !== newPrice) {
          inv.price = newPrice;
          changed = true;
        }
        if (shouldSyncPurchaseCostToInv && product.purchasePrice != null && Number(product.purchasePrice) >= 0 && inv.purchaseCost !== Number(product.purchasePrice)) {
          inv.purchaseCost = Number(product.purchasePrice);
          changed = true;
        }
        if (newTitle && inv.title !== newTitle) {
          inv.title = newTitle;
          changed = true;
        }
        if ((req.body.brand !== undefined || req.body.vendor !== undefined) && product.brand && inv.brand !== product.brand) {
          inv.brand = product.brand;
          changed = true;
        }
        if (product.vendor && String(inv.vendor || "") !== String(product.vendor)) {
          inv.vendor = product.vendor;
          changed = true;
        }
        if (req.body.category !== undefined && product.category) {
          if (String(inv.category || "") !== String(product.category)) {
            inv.category = product.category;
            changed = true;
          }
          if (resolvedCatDoc) {
            if (inv.categoryName !== resolvedCatDoc.name) {
              inv.categoryName = resolvedCatDoc.name;
              changed = true;
            }
            if (inv.categoryCode !== (resolvedCatDoc.code || "")) {
              inv.categoryCode = resolvedCatDoc.code || "";
              changed = true;
            }
          }
        }
        if (req.body.subCategory !== undefined || req.body.subcategory !== undefined) {
          const nextSub = product.subCategory || "";
          if (inv.subCategory !== nextSub) {
            inv.subCategory = nextSub;
            changed = true;
          }
          if (resolvedCatDoc) {
            const matchedSub = resolvedCatDoc.subCategories?.find(
              (sc) =>
                (sc.name || "").toLowerCase() === nextSub.toLowerCase() ||
                (sc.slug || "").toLowerCase() === nextSub.toLowerCase()
            );
            const nextSubCode = matchedSub?.code || "";
            if (inv.subCategoryCode !== nextSubCode) {
              inv.subCategoryCode = nextSubCode;
              changed = true;
            }
          }
        }
        if (req.body.warehouse !== undefined && product.warehouse && inv.warehouse !== product.warehouse) {
          inv.warehouse = product.warehouse;
          changed = true;
        }
        if (req.body.deliveryCharge !== undefined) {
          const nextCharge = Number(product.deliveryCharge) || 0;
          if (Number(inv.deliveryCharge || 0) !== nextCharge) {
            inv.deliveryCharge = nextCharge;
            changed = true;
          }
        }
        if (req.body.description !== undefined && inv.description !== (product.description ?? "")) {
          inv.description = product.description ?? "";
          changed = true;
        }
        if (updateData.specifications !== undefined) {
          inv.specifications = product.specifications;
          changed = true;
        }
        if (updateData.faqs !== undefined) {
          inv.faqs = updateData.faqs;
          changed = true;
        }
        if (req.body.images !== undefined) {
          const cleanImgs = (product.images || []).filter(
            (img) => typeof img === "string" && img.trim() && !img.includes("placehold.co")
          );
          inv.images = cleanImgs;
          changed = true;
        }
        if (Array.isArray(updateData.attributes)) {
          inv.attributes = product.attributes;
          inv.markModified("attributes");
          changed = true;
        }
        if (Array.isArray(updateData.variants)) {
          inv.variants = (product.variants || []).map((v) => ({
            _id: v._id,
            sku: v.sku,
            attributes: v.attributes || [],
            combinationKey: v.combinationKey || "",
            currentVendorPrice: v.currentVendorPrice,
            sellingPrice: v.sellingPrice,
            compareAtPrice: v.compareAtPrice,
            currentStock: Number(v.currentStock || 0),
            image: v.image || "",
            images: Array.isArray(v.images) ? v.images : [],
            warehouse: v.warehouse || inv.warehouse || "",
            isActive: v.isActive !== false,
          }));
          inv.markModified("variants");
          changed = true;
        }
        if (changed) {
          await inv.save();
          if (oldInvWarehouse && inv.warehouse && oldInvWarehouse !== inv.warehouse && Number(inv.currentStock) > 0) {
            try {
              await Warehouse.findOneAndUpdate(
                { $or: [{ name: oldInvWarehouse }, { code: oldInvWarehouse }] },
                { $inc: { currentOccupancy: -Number(inv.currentStock) } }
              );
              await Warehouse.findOneAndUpdate(
                { $or: [{ name: inv.warehouse }, { code: inv.warehouse }] },
                { $inc: { currentOccupancy: Number(inv.currentStock) } }
              );
            } catch (whErr) {
              console.error("Failed to sync warehouse occupancy on product edit:", whErr);
            }
          }
          cacheService.invalidateInventory(inv._id);
          notifyInventoryUpdated({
            inventoryId: inv._id,
            productId: product._id,
            currentStock: inv.currentStock,
          });
        }
      }
    }
  } catch (syncErr) {
    console.error("Error syncing product update to inventory:", syncErr);
  }

  if (previousVendorId && String(previousVendorId) !== String(updatedProduct.vendor || "")) {
    cacheService.invalidateVendor(previousVendorId);
  }
  if (updatedProduct.vendor) {
    cacheService.invalidateVendor(updatedProduct.vendor);
  }
  cacheService.invalidateProduct(updatedProduct._id);
  // Real-time synchronization event for product update
  notifyProductUpdated(updatedProduct);

  res.json(updatedProduct);

});


// ── Delete Product ──
export const deleteProduct = asyncHandler(async (req, res) => {

  const product = await Product.findById(req.params.id).populate("category", "name code");

  if (!product) {
    // If not found, still ensure any inventory linked to this ID is freed
    await Inventory.updateMany(
      { $or: [{ product: req.params.id }, { _id: req.params.id }] },
      { $set: { isAddedToProducts: false, product: null } }
    );
    res.status(404);
    throw new Error("Product not found");
  }

  const skus = (product.variants || []).map((v) => v.sku).filter(Boolean);

  // Unlink and reset all inventory items linked to this product, preserving a complete Product draft snapshot
  const orConditions = [
    { product: product._id },
    ...(product.inventory ? [{ _id: product.inventory }] : []),
    ...(skus.length > 0 ? [{ sku: { $in: skus } }] : []),
    ...(product.title ? [{ title: product.title }] : []),
  ];

  const linkedInventories = await Inventory.find({ $or: orConditions });
  for (const inv of linkedInventories) {
    const draft = buildProductDraftSnapshot(product, inv);
    inv.isAddedToProducts = false;
    inv.product = null;
    if (draft) {
      inv.savedProductDraft = draft;
      inv.markModified("savedProductDraft");
      if (Array.isArray(draft.images) && draft.images.length > 0) inv.images = draft.images;
      if (Array.isArray(draft.specifications)) inv.specifications = draft.specifications;
      if (Array.isArray(draft.faqs)) inv.faqs = draft.faqs;
      if (draft.deliveryCharge != null) inv.deliveryCharge = Number(draft.deliveryCharge) || 0;
      if (draft.description !== undefined) inv.description = draft.description;
      if (Array.isArray(draft.attributes) && draft.attributes.length > 0) {
        inv.attributes = draft.attributes;
        inv.markModified("attributes");
      }
      if (Array.isArray(draft.variants) && draft.variants.length > 0) {
        inv.variants = draft.variants;
        inv.markModified("variants");
      }
    }
    await inv.save();
    cacheService.invalidateInventory(inv._id);
  }

  await Product.findByIdAndDelete(req.params.id);
  cacheService.invalidateProduct(req.params.id);

  // Real-time synchronization event for product deletion
  notifyProductDeleted(req.params.id);

  res.json({ message: "Product deleted successfully" });

});

// ── Generate Product Variants (Cartesian Product) ──
export const generateProductVariants = asyncHandler(async (req, res) => {
  const { attributes, basePrice, compareAtPrice, baseStock, baseSku, existingVariants, maxLimit } = req.body;

  try {
    const result = generateVariantsFromAttributes({
      attributes,
      basePrice,
      compareAtPrice,
      baseStock,
      baseSku,
      existingVariants,
      maxLimit,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
});

// ── Get Product Variants ──
export const getProductVariants = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    res.status(404);
    throw new Error("Product not found");
  }
  res.json({
    success: true,
    variants: product.variants || [],
    attributes: product.attributes || [],
  });
});

// ── Update Single Product Variant ──
export const updateProductVariant = asyncHandler(async (req, res) => {
  const { id, variantId } = req.params;
  const product = await Product.findById(id);
  if (!product) {
    res.status(404);
    throw new Error("Product not found");
  }

  const variant = product.variants.id(variantId);
  if (!variant) {
    res.status(404);
    throw new Error("Variant not found");
  }

  const { sku, sellingPrice, compareAtPrice, currentStock, image, isActive, warehouse } = req.body;
  if (sku) variant.sku = sku.trim();
  if (sellingPrice !== undefined) variant.sellingPrice = Number(sellingPrice);
  if (compareAtPrice !== undefined) variant.compareAtPrice = compareAtPrice ? Number(compareAtPrice) : null;
  if (currentStock !== undefined) {
    const nextQty = Number(currentStock);
    if (!Number.isFinite(nextQty) || nextQty < 0) {
      res.status(400);
      throw new Error("Variant stock cannot be negative.");
    }
    variant.currentStock = nextQty;
  }
  if (image !== undefined) variant.image = image;
  if (warehouse !== undefined) variant.warehouse = warehouse;
  if (isActive !== undefined) variant.isActive = Boolean(isActive);

  // Enforce strict variant allocation ceiling against authoritative allocatable inventory
  const linkedInvDoc = product.inventory
    ? await Inventory.findById(product.inventory).lean()
    : await Inventory.findOne({ product: product._id }).lean();
  const maxCap = await getAllocatableStockCap(product, linkedInvDoc, product.stock);
  let totalVariantStock = 0;
  try {
    totalVariantStock = assertValidVariantAllocation(product.variants, maxCap, {
      enforceWhenZeroCap: Boolean(linkedInvDoc),
    });
  } catch (allocErr) {
    res.status(allocErr.statusCode || 400);
    throw allocErr;
  }

  product.stock = totalVariantStock;
  await product.save();
  cacheService.invalidateProduct(product._id);

  notifyProductUpdated(product);
  if (currentStock !== undefined) {
    notifyInventoryUpdated({
      productId: product._id,
      variantId: variant._id,
      sku: variant.sku,
      currentStock: Number(currentStock),
      totalProductStock: totalVariantStock,
      reorderPoint: variant.reorderPoint || 10,
      title: product.title,
    });
  }

  res.json({
    success: true,
    message: "Variant updated successfully",
    data: variant,
  });
});

// ── Toggle Single Product Variant Status ──
export const toggleVariantStatus = asyncHandler(async (req, res) => {
  const { id, variantId } = req.params;
  const product = await Product.findById(id);
  if (!product) {
    res.status(404);
    throw new Error("Product not found");
  }

  const variant = product.variants.id(variantId);
  if (!variant) {
    res.status(404);
    throw new Error("Variant not found");
  }

  variant.isActive = !variant.isActive;
  await product.save();

  notifyProductUpdated(product);

  res.json({
    success: true,
    message: `Variant status updated to ${variant.isActive ? "active" : "inactive"}`,
    data: variant,
  });
});