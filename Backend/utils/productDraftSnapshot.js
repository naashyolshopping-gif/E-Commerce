/**
 * Captures a complete, lossless snapshot of every Add/Edit Product form field
 * from a Product document so that if the item is removed from Inventory (and Products)
 * and later restored to Inventory & re-added to Products, zero details are lost:
 * images, specs, FAQs, Delivery & Shipping Details, pricing, dynamic variant
 * attributes (display types, color codes, swatch images), and variant combinations.
 */
export const buildProductDraftSnapshot = (productDoc, invDoc = null) => {
  if (!productDoc) return null;
  const p = typeof productDoc.toObject === "function" ? productDoc.toObject() : { ...productDoc };

  const cleanImages = (Array.isArray(p.images) ? p.images : []).filter(
    (img) => typeof img === "string" && img.trim() && !img.includes("placehold.co")
  );

  const variants = (Array.isArray(p.variants) ? p.variants : []).map((v) => ({
    sku: v.sku || "",
    attributes: Array.isArray(v.attributes)
      ? v.attributes.map((a) => ({ name: a?.name || "", value: a?.value || "" }))
      : [],
    combinationKey: v.combinationKey || "",
    sellingPrice: v.sellingPrice != null ? Number(v.sellingPrice) : 0,
    compareAtPrice: v.compareAtPrice != null && v.compareAtPrice !== "" ? Number(v.compareAtPrice) : null,
    currentVendorPrice:
      v.currentVendorPrice != null && v.currentVendorPrice !== ""
        ? Number(v.currentVendorPrice)
        : (invDoc?.purchaseCost != null ? Number(invDoc.purchaseCost) : null),
    currentStock: Number(v.currentStock || 0),
    image: v.image || (Array.isArray(v.images) ? v.images[0] : "") || "",
    images: Array.isArray(v.images) ? v.images.filter(Boolean) : v.image ? [v.image] : [],
    warehouse: v.warehouse || p.warehouse || invDoc?.warehouse || "",
    isActive: v.isActive !== false,
  }));

  const primaryVar = variants.find((v) => v.isActive !== false) || variants[0] || null;
  const derivedSelling = primaryVar ? Number(primaryVar.sellingPrice || 0) : Number(p.offerPrice ?? p.originalPrice ?? 0);
  const derivedCompare =
    primaryVar && primaryVar.compareAtPrice && primaryVar.compareAtPrice > derivedSelling
      ? Number(primaryVar.compareAtPrice)
      : (p.originalPrice != null && Number(p.originalPrice) > derivedSelling ? Number(p.originalPrice) : null);

  return {
    previousProductId: p._id ? String(p._id) : null,
    title: p.title || invDoc?.title || "",
    brand: p.brand || invDoc?.brand || "",
    category: p.category?._id || p.category || invDoc?.category || null,
    categoryName: p.category?.name || invDoc?.categoryName || "",
    subCategory: p.subCategory || invDoc?.subCategory || "",
    warehouse: p.warehouse || invDoc?.warehouse || "",
    description: p.description || "",
    price: derivedSelling,
    originalPrice: derivedCompare || p.originalPrice || derivedSelling || null,
    offerPrice: derivedCompare ? derivedSelling : (p.offerPrice ?? null),
    compareAtPrice: derivedCompare,
    purchasePrice: p.purchasePrice ?? invDoc?.purchaseCost ?? null,
    paidAmount: Number(p.paidAmount ?? invDoc?.paidAmount ?? 0),
    deliveryCharge: Number(p.deliveryCharge ?? invDoc?.deliveryCharge ?? 0),
    weight: p.weight != null ? Number(p.weight) : null,
    weightUnit: p.weightUnit || "kg",
    dimensions: {
      length: p.dimensions?.length != null ? Number(p.dimensions.length) : null,
      width: p.dimensions?.width != null ? Number(p.dimensions.width) : null,
      height: p.dimensions?.height != null ? Number(p.dimensions.height) : null,
      unit: p.dimensions?.unit || "cm",
    },
    fragile: Boolean(p.fragile),
    packageSize: p.packageSize || "",
    isActive: p.isActive !== false,
    featured: Boolean(p.featured),
    images: cleanImages,
    specifications: Array.isArray(p.specifications)
      ? p.specifications.map((s) => ({ key: s?.key || "", value: s?.value || "" }))
      : [],
    faqs: Array.isArray(p.faqs)
      ? p.faqs.map((f) => ({ question: f?.question || "", answer: f?.answer || "" }))
      : [],
    hasVariants: Boolean(p.hasVariants || variants.some((v) => v.attributes.length > 0)),
    attributes: Array.isArray(p.attributes) ? JSON.parse(JSON.stringify(p.attributes)) : [],
    variants,
    productReferral: p.productReferral ? JSON.parse(JSON.stringify(p.productReferral)) : null,
    seo: p.seo ? { title: p.seo.title || "", description: p.seo.description || "" } : null,
    savedAt: new Date(),
  };
};
