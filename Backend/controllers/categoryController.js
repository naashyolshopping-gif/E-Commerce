import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import Category from "../models/Category.js";
import Product from "../models/Product.js";
import cacheService, { CACHE_TTLS } from "../services/cacheService.js";

const escapeRegex = (s) => (s ? String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "");

/* ================= CREATE CATEGORY / SUBCATEGORY ================= */

const VALID_POSTER_POSITIONS = new Set([
  "top-left",
  "top-center",
  "top-right",
  "middle-left",
  "center",
  "middle-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
]);

const normalizePosterPosition = (raw) => {
  const clean = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return VALID_POSTER_POSITIONS.has(clean) ? clean : "bottom-left";
};

export const createCategory = asyncHandler(async (req, res) => {
  const {
    name,
    slug,
    code,
    description,
    icon,
    image,
    posterImage,
    posterTitle,
    posterTitlePosition,
    parentCategory,
    isActive,
  } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({
      success: false,
      message: "Category name is required",
    });
  }

  const categorySlug =
    slug?.trim() ||
    name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

  // If a parentCategory ID is provided, add as a subcategory to that parent
  if (parentCategory && parentCategory !== "" && parentCategory !== "null") {
    const parent = await Category.findById(parentCategory);
    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Selected parent category not found",
      });
    }

    const slugExists = parent.subCategories.some(
      (sc) => sc.slug.toLowerCase() === categorySlug.toLowerCase()
    );
    if (slugExists) {
      return res.status(400).json({
        success: false,
        message: `Subcategory with slug "${categorySlug}" already exists in ${parent.name}`,
      });
    }

    const subCode =
      code?.trim() ||
      `SUB-${name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase() || "SUB"}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newSubCategory = {
      name: name.trim(),
      slug: categorySlug,
      code: subCode,
      description: description || "",
      icon: icon || "📁",
      image: image || "",
      posterImage: typeof posterImage === "string" ? posterImage.trim() : "",
      posterTitle: typeof posterTitle === "string" ? posterTitle.trim() : "",
      posterTitlePosition: normalizePosterPosition(posterTitlePosition),
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    };

    parent.subCategories.push(newSubCategory);
    await parent.save();

    const createdSub = parent.subCategories[parent.subCategories.length - 1];
    cacheService.invalidateCategories();

    return res.status(201).json({
      success: true,
      message: "Subcategory added successfully",
      data: createdSub,
      parentCategory: parent._id,
    });
  }

  // Otherwise, create as a top-level parent category
  const existingCategory = await Category.findOne({
    slug: categorySlug,
    parentCategory: null,
  });

  if (existingCategory) {
    return res.status(400).json({
      success: false,
      message: `Category with slug "${categorySlug}" already exists`,
    });
  }

  const highestOrderCat = await Category.findOne().sort({ order: -1 }).select("order");
  const nextOrder = (highestOrderCat?.order || 0) + 1;

  const catCode =
    code?.trim() ||
    `CAT-${name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase() || "GEN"}-${Math.floor(1000 + Math.random() * 9000)}`;

  const category = await Category.create({
    name: name.trim(),
    slug: categorySlug,
    code: catCode,
    order: req.body.order !== undefined ? Number(req.body.order) : nextOrder,
    description: description || "",
    icon: icon || "📦",
    image: image || "",
    posterImage: typeof posterImage === "string" ? posterImage.trim() : "",
    posterTitle: typeof posterTitle === "string" ? posterTitle.trim() : "",
    posterTitlePosition: normalizePosterPosition(posterTitlePosition),
    parentCategory: null,
    isActive: isActive !== undefined ? Boolean(isActive) : true,
    subCategories: [],
    attributes: Array.isArray(req.body.attributes) ? req.body.attributes : [],
  });

  cacheService.invalidateCategories();

  res.status(201).json({
    success: true,
    message: "Category created successfully",
    data: category,
  });
});

/* ================= GET ALL CATEGORIES ================= */

export const getCategories = asyncHandler(async (req, res) => {
  const query = {};
  const includeDisabled = req.query.all === "true" || req.query.includeDisabled === "true";
  const cacheKey = includeDisabled ? "all" : "active";
  const cached = await cacheService.getAsync("categories", cacheKey);
  if (cached.hit) {
    res.setHeader("X-Cache", `HIT-${cached.layer.toUpperCase()}`);
    if (!includeDisabled) {
      res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    } else {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    }
    return res.json(cached.value);
  }
  if (!includeDisabled) {
    query.isActive = { $ne: false };
  }

  const categories = await Category.find(query).sort({ order: 1, name: 1 }).lean();

  // Compute live product counts for each category and each subcategory in parallel
  const [productCounts, subCategoryCounts] = await Promise.all([
    Product.aggregate([
      { $match: { category: { $ne: null } } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]),
    Product.aggregate([
      {
        $match: {
          category: { $ne: null },
          subCategory: { $exists: true, $ne: "" },
        },
      },
      {
        $group: {
          _id: {
            category: "$category",
            subCategory: "$subCategory",
          },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const countMap = {};
  productCounts.forEach((item) => {
    if (item._id) countMap[item._id.toString()] = item.count;
  });

  const subCountMap = {};
  subCategoryCounts.forEach((item) => {
    if (item._id && item._id.category && item._id.subCategory) {
      const key = `${item._id.category.toString()}_${item._id.subCategory.trim().toLowerCase()}`;
      subCountMap[key] = (subCountMap[key] || 0) + item.count;
    }
  });

  const enrichedCategories = categories.map((cat) => {
    const catIdStr = cat._id.toString();
    const pCount = countMap[catIdStr] || 0;

    let subCategories = (cat.subCategories || []).map((sc) => {
      const nameKey = `${catIdStr}_${(sc.name || "").trim().toLowerCase()}`;
      const slugKey = `${catIdStr}_${(sc.slug || "").trim().toLowerCase()}`;
      const scCount = subCountMap[nameKey] || subCountMap[slugKey] || 0;

      const scCode =
        sc.code ||
        `SUB-${(sc.slug ? sc.slug.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4) : (sc.name || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 4)).toUpperCase() || "SUB"}-${(sc._id ? sc._id.toString().slice(-4).toUpperCase() : Math.floor(1000 + Math.random() * 9000))}`;

      return {
        ...sc,
        code: scCode,
        posterImage: sc.posterImage || "",
        posterTitle: sc.posterTitle || "",
        posterTitlePosition: normalizePosterPosition(sc.posterTitlePosition),
        isActive: sc.isActive !== false,
        icon: sc.icon || "📁",
        productCount: scCount,
      };
    });

    if (!includeDisabled) {
      subCategories = subCategories.filter((sc) => sc.isActive !== false);
    }

    const catCode =
      cat.code ||
      `CAT-${(cat.slug ? cat.slug.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4) : (cat.name || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 4)).toUpperCase() || "GEN"}-${cat._id ? cat._id.toString().slice(-4).toUpperCase() : "0000"}`;

    return {
      ...cat,
      code: catCode,
      posterImage: cat.posterImage || "",
      posterTitle: cat.posterTitle || "",
      posterTitlePosition: normalizePosterPosition(cat.posterTitlePosition),
      isActive: cat.isActive !== false,
      icon: cat.icon || "📦",
      productCount: pCount,
      subCategories,
    };
  });

  const payload = {
    success: true,
    count: enrichedCategories.length,
    data: enrichedCategories,
  };
  await cacheService.setAsync(
    "categories",
    cacheKey,
    payload,
    includeDisabled ? 60000 : CACHE_TTLS.categories
  );
  res.setHeader("X-Cache", "MISS");
  if (!includeDisabled) {
    res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
  } else {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  }
  res.json(payload);
});

/* ================= GET CATEGORY BY ID ================= */

export const getCategoryById = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id).populate(
    "parentCategory",
    "name"
  );

  if (category) {
    return res.json({
      success: true,
      data: category,
    });
  }

  // Check if it's a subcategory
  const parent = await Category.findOne({ "subCategories._id": req.params.id });
  if (parent) {
    const sub = parent.subCategories.id(req.params.id);
    return res.json({
      success: true,
      data: {
        ...sub.toObject(),
        parentCategory: parent._id,
        parentName: parent.name,
      },
    });
  }

  res.status(404).json({
    success: false,
    message: "Category not found",
  });
});

/* ================= UPDATE CATEGORY / SUBCATEGORY ================= */

export const updateCategory = asyncHandler(async (req, res) => {
  const {
    name,
    slug,
    description,
    icon,
    image,
    posterImage,
    posterTitle,
    posterTitlePosition,
    parentCategory,
    isActive,
  } = req.body;
  const { id } = req.params;

  // 1. Try finding as top-level category
  let category = await Category.findById(id);

  if (category) {
    if (name) category.name = name.trim();
    if (slug) category.slug = slug.trim();
    if (description !== undefined) category.description = description;
    if (icon) category.icon = icon;
    if (image !== undefined) category.image = image;
    if (posterImage !== undefined) {
      category.posterImage = typeof posterImage === "string" ? posterImage.trim() : "";
    }
    if (posterTitle !== undefined) {
      category.posterTitle = typeof posterTitle === "string" ? posterTitle.trim() : "";
    }
    if (posterTitlePosition !== undefined) {
      category.posterTitlePosition = normalizePosterPosition(posterTitlePosition);
    }
    if (isActive !== undefined) {
      category.isActive = Boolean(isActive);
      if (category.isActive) {
        // Cascade activation to all embedded subcategories
        if (Array.isArray(category.subCategories)) {
          category.subCategories.forEach((sc) => {
            sc.isActive = true;
          });
        }
        // Cascade activation to standalone child categories and products
        await Category.updateMany({ parentCategory: category._id }, { $set: { isActive: true } });
        await Product.updateMany({ category: category._id }, { $set: { isActive: true } });
      } else {
        // Cascade deactivation to all embedded subcategories
        if (Array.isArray(category.subCategories)) {
          category.subCategories.forEach((sc) => {
            sc.isActive = false;
          });
        }
        // Cascade deactivation to standalone child categories and products
        await Category.updateMany({ parentCategory: category._id }, { $set: { isActive: false } });
        await Product.updateMany({ category: category._id }, { $set: { isActive: false } });
      }
    }
    if (Array.isArray(req.body.attributes)) category.attributes = req.body.attributes;

    const updatedCategory = await category.save();

    cacheService.invalidateCategories();
    return res.json({
      success: true,
      message: "Category updated successfully",
      data: updatedCategory,
    });
  }

  // 2. Try finding as subcategory inside a parent category
  const parent = await Category.findOne({ "subCategories._id": id });
  if (parent) {
    const sub = parent.subCategories.id(id);
    if (!sub) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found",
      });
    }

    if (name) sub.name = name.trim();
    if (slug) sub.slug = slug.trim();
    if (description !== undefined) sub.description = description;
    if (icon) sub.icon = icon;
    if (image !== undefined) sub.image = image;
    if (posterImage !== undefined) {
      sub.posterImage = typeof posterImage === "string" ? posterImage.trim() : "";
    }
    if (posterTitle !== undefined) {
      sub.posterTitle = typeof posterTitle === "string" ? posterTitle.trim() : "";
    }
    if (posterTitlePosition !== undefined) {
      sub.posterTitlePosition = normalizePosterPosition(posterTitlePosition);
    }
    if (isActive !== undefined) sub.isActive = Boolean(isActive);

    // If changing parent category
    if (parentCategory && parentCategory.toString() !== parent._id.toString()) {
      const newParent = await Category.findById(parentCategory);
      if (newParent) {
        parent.subCategories.pull({ _id: id });
        await parent.save();

        newParent.subCategories.push(sub);
        await newParent.save();

        cacheService.invalidateCategories();
        return res.json({
          success: true,
          message: "Subcategory moved and updated successfully",
          data: sub,
        });
      }
    }

    await parent.save();
    cacheService.invalidateCategories();

    return res.json({
      success: true,
      message: "Subcategory updated successfully",
      data: sub,
    });
  }

  res.status(404).json({
    success: false,
    message: "Category or subcategory not found",
  });
});

/* ================= DELETE CATEGORY / SUBCATEGORY ================= */

export const deleteCategory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { force } = req.query;

  // 1. Check if top-level category
  const category = await Category.findById(id);
  if (category) {
    const productCount = await Product.countDocuments({ category: category._id });
    if (productCount > 0 && force !== "true") {
      return res.status(400).json({
        success: false,
        message: `Cannot delete category "${category.name}" because it contains ${productCount} active products. Please reassign or delete them first, or use force delete.`,
        productCount,
      });
    }
    await category.deleteOne();
    cacheService.invalidateCategories();
    return res.json({
      success: true,
      message: "Category deleted successfully",
    });
  }

  // 2. Check if subcategory
  const parent = await Category.findOne({ "subCategories._id": id });
  if (parent) {
    const sub = parent.subCategories.id(id);
    if (sub) {
      const subProductCount = await Product.countDocuments({
        category: parent._id,
        $or: [
          { subCategory: new RegExp(`^${sub.name}$`, "i") },
          { subCategory: new RegExp(`^${sub.slug}$`, "i") },
        ],
      });
      if (subProductCount > 0 && force !== "true") {
        return res.status(400).json({
          success: false,
          message: `Cannot delete subcategory "${sub.name}" because it contains ${subProductCount} products. Please reassign or delete them first.`,
          productCount: subProductCount,
        });
      }
    }
    parent.subCategories.pull({ _id: id });
    await parent.save();
    cacheService.invalidateCategories();
    return res.json({
      success: true,
      message: "Subcategory deleted successfully",
    });
  }

  res.status(404).json({
    success: false,
    message: "Category or subcategory not found",
  });
});

/* ================= ACTIVATE / DEACTIVATE ================= */

export const toggleCategoryStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // 1. Check if top-level category
  const category = await Category.findById(id);
  if (category) {
    category.isActive = !category.isActive;

    if (!category.isActive) {
      // Deactivating parent category cascades to all its subcategories and associated products
      if (Array.isArray(category.subCategories)) {
        category.subCategories.forEach((sc) => {
          sc.isActive = false;
        });
      }
      await Category.updateMany({ parentCategory: category._id }, { $set: { isActive: false } });
      await Product.updateMany({ category: category._id }, { $set: { isActive: false } });
    } else {
      // Activating parent category cascades to all its subcategories and associated products
      if (Array.isArray(category.subCategories)) {
        category.subCategories.forEach((sc) => {
          sc.isActive = true;
        });
      }
      await Category.updateMany({ parentCategory: category._id }, { $set: { isActive: true } });
      await Product.updateMany({ category: category._id }, { $set: { isActive: true } });
    }

    await category.save();
    cacheService.invalidateCategories();

    return res.json({
      success: true,
      message: `Category ${category.isActive ? "activated" : "deactivated"} successfully`,
      data: category,
    });
  }

  // 2. Check if subcategory
  const parent = await Category.findOne({ "subCategories._id": id });
  if (parent) {
    const sub = parent.subCategories.id(id);
    if (!sub) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found",
      });
    }

    sub.isActive = !sub.isActive;
    await parent.save();
    cacheService.invalidateCategories();

    return res.json({
      success: true,
      message: `Subcategory ${sub.isActive ? "activated" : "deactivated"} successfully`,
      data: sub,
    });
  }

  res.status(404).json({
    success: false,
    message: "Category or subcategory not found",
  });
});

/* ================= SEARCH CATEGORY ================= */

export const searchCategories = asyncHandler(async (req, res) => {
  const { keyword } = req.query;
  const includeDisabled = req.query.all === "true" || req.query.includeDisabled === "true";

  const query = {
    $or: [
      { name: { $regex: keyword, $options: "i" } },
      { slug: { $regex: keyword, $options: "i" } },
      { "subCategories.name": { $regex: keyword, $options: "i" } },
    ],
  };

  if (!includeDisabled) {
    query.isActive = { $ne: false };
  }

  const categories = await Category.find(query);

  res.json({
    success: true,
    count: categories.length,
    data: categories,
  });
});

/* ================= GET CATEGORY ATTRIBUTES ================= */

export const getCategoryAttributes = asyncHandler(async (req, res) => {
  const { id } = req.params;
  let category = null;

  if (mongoose.Types.ObjectId.isValid(id)) {
    category = await Category.findById(id);
    if (!category) {
      category = await Category.findOne({ "subCategories._id": id });
    }
  }

  if (!category) {
    category = await Category.findOne({
      $or: [
        { name: new RegExp(`^${escapeRegex(id)}$`, "i") },
        { slug: new RegExp(`^${escapeRegex(id)}$`, "i") },
      ],
    });
  }

  // Predefined smart templates by category keywords
  const getTemplateAttributes = (catName = "") => {
    const n = catName.toLowerCase();
    if (n.includes("elect") || n.includes("tech") || n.includes("gadget") || n.includes("gaming") || n.includes("laptop") || n.includes("phone")) {
      return [
        { name: "Color", slug: "color", inputType: "select", values: ["Space Black", "Silver", "Midnight Blue", "Gold"], isVariant: true, required: false },
        { name: "RAM", slug: "ram", inputType: "select", values: ["8GB", "12GB", "16GB", "32GB"], isVariant: true, required: false },
        { name: "Storage", slug: "storage", inputType: "select", values: ["128GB", "256GB", "512GB", "1TB"], isVariant: true, required: false },
      ];
    }
    if (n.includes("cloth") || n.includes("fashion") || n.includes("apparel") || n.includes("wear") || n.includes("shirt") || n.includes("pant")) {
      return [
        { name: "Color", slug: "color", inputType: "select", values: ["Black", "White", "Navy Blue", "Red", "Olive Green"], isVariant: true, required: false },
        { name: "Size", slug: "size", inputType: "select", values: ["XS", "S", "M", "L", "XL", "XXL"], isVariant: true, required: false },
        { name: "Material", slug: "material", inputType: "select", values: ["100% Cotton", "Polyester", "Linen", "Denim"], isVariant: true, required: false },
      ];
    }
    if (n.includes("shoe") || n.includes("footwear") || n.includes("sneaker")) {
      return [
        { name: "Color", slug: "color", inputType: "select", values: ["Black", "White", "Grey", "Brown", "Navy"], isVariant: true, required: false },
        { name: "Size", slug: "size", inputType: "select", values: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"], isVariant: true, required: false },
      ];
    }
    if (n.includes("furn") || n.includes("home") || n.includes("decor")) {
      return [
        { name: "Color", slug: "color", inputType: "select", values: ["Walnut", "Oak", "Black", "Grey", "Beige", "Emerald Green"], isVariant: true, required: false },
        { name: "Material", slug: "material", inputType: "select", values: ["Solid Wood", "Velvet", "Genuine Leather", "Metal"], isVariant: true, required: false },
      ];
    }
    if (n.includes("grocer") || n.includes("food") || n.includes("beauty") || n.includes("care") || n.includes("skin")) {
      return [
        { name: "Volume / Weight", slug: "volume", inputType: "select", values: ["50ml", "100ml", "200ml", "500ml", "1kg"], isVariant: true, required: false },
      ];
    }
    return [
      { name: "Color", slug: "color", inputType: "select", values: ["Black", "White", "Grey"], isVariant: true, required: false },
      { name: "Size", slug: "size", inputType: "select", values: ["S", "M", "L", "XL"], isVariant: true, required: false },
    ];
  };

  const attrs = (category?.attributes && category.attributes.length > 0)
    ? category.attributes
    : getTemplateAttributes(category?.name || id);

  res.json({
    success: true,
    category: category ? { _id: category._id, name: category.name } : null,
    data: attrs,
  });
});

/* ================= UPDATE CATEGORY ATTRIBUTES ================= */

export const updateCategoryAttributes = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { attributes } = req.body;

  if (!Array.isArray(attributes)) {
    res.status(400);
    throw new Error("Attributes must be an array");
  }

  const category = await Category.findById(id);
  if (!category) {
    res.status(404);
    throw new Error("Category not found");
  }

  category.attributes = attributes;
  await category.save();

  res.json({
    success: true,
    message: "Category attributes updated successfully",
    data: category.attributes,
  });
});