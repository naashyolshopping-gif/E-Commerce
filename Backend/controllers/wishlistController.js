import asyncHandler from "express-async-handler";
import Wishlist from "../models/Wishlist.js";
import Product from "../models/Product.js";

const getOrCreateWishlist = async (userId) => {
  let wl = await Wishlist.findOne({ user: userId }).populate("products");
  if (!wl) wl = await Wishlist.create({ user: userId, products: [] });
  return wl;
};

const enrichWishlistProducts = async (products) => {
  if (!Array.isArray(products) || products.length === 0) return [];
  const Review = (await import("../models/Review.js")).default;
  const { calculateModeRating } = await import("./productController.js");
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

  return products.map((doc) => {
    const p = doc.toObject ? doc.toObject() : { ...doc };
    const revs = reviewMap.get(String(p._id)) || [];
    const { rating, count } = calculateModeRating(revs);
    p.rating = rating;
    p.averageRating = rating;
    p.numReviews = count;
    p.reviewsCount = count;
    return p;
  });
};

export const getWishlist = asyncHandler(async (req, res) => {
  const wl = await getOrCreateWishlist(req.user._id);
  const products = wl.products.filter((p) => p && p.isActive);
  const enriched = await enrichWishlistProducts(products);
  res.json(enriched);
});

export const addToWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.body;
  const product = await Product.findById(productId);
  if (!product || !product.isActive) {
    res.status(404);
    throw new Error("Product not found");
  }
  let wl = await Wishlist.findOne({ user: req.user._id });
  if (!wl) wl = await Wishlist.create({ user: req.user._id, products: [] });
  if (wl.products.some((p) => p.toString() === productId)) {
    const list = await Wishlist.findById(wl._id).populate("products");
    const products = list.products.filter((p) => p && p.isActive);
    const enriched = await enrichWishlistProducts(products);
    return res.json(enriched);
  }
  wl.products.push(productId);
  await wl.save();
  const list = await Wishlist.findById(wl._id).populate("products");
  const products = list.products.filter((p) => p && p.isActive);
  const enriched = await enrichWishlistProducts(products);
  res.json(enriched);
});

export const removeFromWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const wl = await Wishlist.findOne({ user: req.user._id });
  if (!wl) return res.json([]);
  wl.products = wl.products.filter((p) => p.toString() !== productId);
  await wl.save();
  const list = await Wishlist.findById(wl._id).populate("products");
  const products = list.products.filter((p) => p && p.isActive);
  const enriched = await enrichWishlistProducts(products);
  res.json(enriched);
});
