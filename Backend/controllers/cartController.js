import asyncHandler from "express-async-handler";
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";

const getOrCreateCart = async (userId) => {
  let cart = await Cart.findOne({ user: userId }).populate("items.product");
  if (!cart) cart = await Cart.create({ user: userId, items: [] });
  return cart;
};

export const getCart = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  const items = cart.items
    .filter((i) => i.product)
    .map((i) => {
      const variant = (i.variantId && i.product.variants.id(i.variantId)) ||
        i.product.variants.find((v) => v.sku === i.sku) ||
        i.product.variants[0];
      const price = variant ? variant.sellingPrice : 0;
      return {
        product: i.product,
        sku: i.sku,
        variantId: variant?._id || i.variantId,
        quantity: i.quantity,
        productId: i.product._id,
        variant,
        attributes: (i.attributes && i.attributes.length > 0) ? i.attributes : (variant?.attributes || []),
        price,
        productReferralCode: i.productReferralCode || null,
      };
    });
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  res.json({ items, subtotal, count: items.reduce((s, i) => s + i.quantity, 0) });
});

export const addToCart = asyncHandler(async (req, res) => {
  const { productId, sku, variantId, quantity = 1, attributes, productReferralCode } = req.body;
  const product = await Product.findById(productId);
  if (!product || !product.isActive) {
    res.status(404);
    throw new Error("Product not found");
  }

  let variant = null;
  if (variantId) {
    variant = product.variants.id(variantId);
  }
  if (!variant && sku && sku !== productId) {
    variant = product.variants.find((v) => v.sku === sku);
  }
  if (!variant) {
    variant = product.variants.find((v) => v.isActive !== false && v.currentStock > 0) ||
      product.variants.find((v) => v.isActive !== false);
  }

  if (!variant || variant.isActive === false) {
    res.status(404);
    throw new Error("Product variant not found or inactive");
  }

  if (variant.currentStock < quantity) {
    res.status(400);
    throw new Error("Insufficient stock for this variant");
  }

  let cart = await Cart.findOne({ user: req.user._id });
  if (!cart) cart = await Cart.create({ user: req.user._id, items: [] });

  const cartSku = variant.sku;
  const variantAttrs = attributes || variant.attributes || [];
  const isProductRefEnabled = Boolean(product.productReferral?.enabled);
  const cleanPref =
    isProductRefEnabled && typeof productReferralCode === "string" && productReferralCode.trim()
      ? productReferralCode.toUpperCase().trim()
      : null;
  const existing = cart.items.find((i) => i.product.toString() === productId && i.sku === cartSku);
  if (existing) {
    const newQty = existing.quantity + quantity;
    if (variant.currentStock < newQty) {
      res.status(400);
      throw new Error("Insufficient stock");
    }
    existing.quantity = newQty;
    existing.variantId = variant._id;
    if (variantAttrs && variantAttrs.length > 0) existing.attributes = variantAttrs;
    // Set referral code strictly from how the item was added (null when added directly without a referral link)
    existing.productReferralCode = cleanPref;
  } else {
    cart.items.push({
      product: productId,
      variantId: variant._id,
      sku: cartSku,
      quantity,
      attributes: variantAttrs,
      productReferralCode: cleanPref,
    });
  }
  await cart.save();
  
  res.status(200).json({ message: "Item added to cart" });
});

export const updateQuantity = asyncHandler(async (req, res) => {
  const { productId, sku, quantity } = req.body;
  
  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    res.status(404);
    throw new Error("Cart not found");
  }

  const item = cart.items.find(
    (i) => i.product.toString() === productId?.toString() && (!sku || i.sku === sku)
  );
  if (!item) {
    res.status(404);
    throw new Error("Item not in cart");
  }

  if (quantity < 1) {
    cart.items = cart.items.filter(
      (i) => !(i.product.toString() === productId?.toString() && (!sku || i.sku === sku))
    );
  } else {
    const product = await Product.findById(productId);
    const variant = product?.variants?.find((v) => v.sku === item.sku) || product?.variants?.[0];
    if (!variant || variant.currentStock < quantity) {
      res.status(400);
      throw new Error("Invalid quantity or insufficient stock");
    }
    item.quantity = quantity;
  }

  await cart.save();
  res.status(200).json({ message: "Cart updated" });
});

export const removeFromCart = asyncHandler(async (req, res) => {
  const { productId, sku: paramSku } = req.params;
  const sku = paramSku || req.query.sku || req.body?.sku;
  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) return res.json({ message: "Cart is empty" });

  cart.items = cart.items.filter((i) => {
    const isSameProduct = i.product?.toString() === productId?.toString();
    if (!isSameProduct) return true;
    if (sku) {
      return i.sku !== sku;
    }
    return false;
  });

  await cart.save();
  res.status(200).json({ message: "Item removed from cart" });
});

