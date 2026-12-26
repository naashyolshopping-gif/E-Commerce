import Product from "../../../../models/Product.js";
import {
  convertWeightToKg,
  convertDimensionToCm,
  resolveIsoCountryCode,
  normalizeInternationalPhone,
  validateDomesticUaeShipmentData,
  UAE_COUNTRY_CODE,
  UAE_COUNTRY_NAME,
} from "../utils/validation.js";

const DEFAULT_DOMESTIC_WEIGHT_KG = 0.5;

const buildWarehouseParty = (senderCfg = {}) => {
  const senderPhone = normalizeInternationalPhone(senderCfg.phone || "", UAE_COUNTRY_CODE);
  return {
    companyName: senderCfg.companyName || "NASHIA FOR READY MADE CLOTHES TRADING LLC",
    contactName: senderCfg.contactName || "Fulfillment Desk",
    phone: senderPhone.valid ? senderPhone.e164 : String(senderCfg.phone || "").trim(),
    email: String(senderCfg.email || "").trim(),
    addressLine1: String(senderCfg.addressLine1 || "").trim(),
    addressLine2: String(senderCfg.addressLine2 || "").trim(),
    city: String(senderCfg.city || "Sharjah").trim(),
    state: String(senderCfg.state || senderCfg.city || "Sharjah").trim(),
    postalCode: String(senderCfg.postalCode || "00000").trim() || "00000",
    country: UAE_COUNTRY_NAME,
    countryCode: UAE_COUNTRY_CODE,
  };
};

const buildCustomerParty = (addr = {}, customerUser = null) => {
  const hasExplicitCountry = Boolean(String(addr.countryCode || "").trim() || String(addr.country || "").trim());
  const resolvedIso = hasExplicitCountry
    ? resolveIsoCountryCode(addr.countryCode, addr.country)
    : UAE_COUNTRY_CODE;
  const resolvedCountry =
    resolvedIso === UAE_COUNTRY_CODE
      ? UAE_COUNTRY_NAME
      : String(addr.country || addr.countryCode || "").trim();
  const phoneParsed = normalizeInternationalPhone(
    addr.phone || customerUser?.phone || "",
    resolvedIso || UAE_COUNTRY_CODE
  );
  return {
    contactName: String(addr.fullName || customerUser?.name || "").trim(),
    companyName: "",
    phone: phoneParsed.valid ? phoneParsed.e164 : String(addr.phone || customerUser?.phone || "").trim(),
    email: String(customerUser?.email || "").trim(),
    addressLine1: String(addr.street || "").trim(),
    addressLine2: "",
    city: String(addr.city || "").trim(),
    state: String(addr.state || addr.city || "").trim(),
    postalCode: String(addr.pincode || "00000").trim() || "00000",
    country: resolvedCountry,
    countryCode: resolvedIso,
  };
};

/**
 * Builds structured sender, receiver, package, and UAE domestic shipment payloads
 * strictly from real NAASHYOL Order, Product, User, and SkyNet settings data.
 */
export const buildShipmentDraftFromOrder = async ({ order, customerUser = null, config }) => {
  const orderObj = typeof order.toObject === "function" ? order.toObject() : { ...order };
  const productIds = (orderObj.items || [])
    .map((it) => it.productId?._id || it.productId)
    .filter(Boolean);

  const products = productIds.length
    ? await Product.find({ _id: { $in: productIds } })
        .select("title weight weightUnit dimensions fragile packageSize hsCode countryOfOrigin variants")
        .lean()
    : [];
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const sender = buildWarehouseParty(config?.sender || {});
  const receiver = buildCustomerParty(orderObj.address || {}, customerUser);

  const customsItems = [];
  let totalWeightKg = 0;
  let totalDeclaredValue = 0;
  let maxLengthCm = 0;
  let maxWidthCm = 0;
  let sumHeightCm = 0;
  let anyFragile = false;
  let combinedPackageSize = "";
  const itemDescriptions = [];

  for (const item of orderObj.items || []) {
    const prod = productMap.get(String(item.productId?._id || item.productId || "")) || null;
    const qty = Math.max(1, Number(item.quantity) || 1);
    const unitValue = Math.max(0, Number(item.price) || 0);
    const lineValue = Number((unitValue * qty).toFixed(2));
    totalDeclaredValue += lineValue;

    const meta = item.deliveryMeta || {};
    const weightRaw = meta.weight != null ? meta.weight : prod?.weight;
    const weightUnit = meta.weightUnit || prod?.weightUnit || "kg";
    const unitWeightKg = convertWeightToKg(weightRaw, weightUnit);
    const lineWeightKg = unitWeightKg > 0 ? Number((unitWeightKg * qty).toFixed(4)) : DEFAULT_DOMESTIC_WEIGHT_KG;
    totalWeightKg += lineWeightKg;

    const dims = meta.dimensions || prod?.dimensions || {};
    const dimUnit = dims.unit || "cm";
    const lengthCm = convertDimensionToCm(dims.length, dimUnit);
    const widthCm = convertDimensionToCm(dims.width, dimUnit);
    const heightCm = convertDimensionToCm(dims.height, dimUnit);

    if (lengthCm && lengthCm > maxLengthCm) maxLengthCm = lengthCm;
    if (widthCm && widthCm > maxWidthCm) maxWidthCm = widthCm;
    if (heightCm && heightCm > 0) sumHeightCm += heightCm * qty;
    if (Boolean(meta.fragile ?? prod?.fragile)) anyFragile = true;
    if (!combinedPackageSize && (meta.packageSize || prod?.packageSize)) {
      combinedPackageSize = String(meta.packageSize || prod?.packageSize || "").trim();
    }

    const hsCode = String(meta.hsCode || prod?.hsCode || "").trim();
    const countryOfOrigin = resolveIsoCountryCode(
      meta.countryOfOrigin || prod?.countryOfOrigin || UAE_COUNTRY_CODE,
      meta.countryOfOrigin || prod?.countryOfOrigin || UAE_COUNTRY_NAME
    ) || UAE_COUNTRY_CODE;

    const itemTitle = String(item.title || prod?.title || "Item").trim();
    itemDescriptions.push(`${qty}x ${itemTitle}`);

    customsItems.push({
      productId: prod?._id || item.productId || null,
      sku: String(item.sku || "").trim(),
      description: itemTitle,
      quantity: qty,
      unitValue,
      totalValue: lineValue,
      hsCode,
      countryOfOrigin,
      weightKg: lineWeightKg,
    });
  }

  // Fallback aggregate weight if Order.deliveryDetails recorded a weight
  if (totalWeightKg <= 0 && Number(orderObj.deliveryDetails?.totalWeightKg) > 0) {
    totalWeightKg = Number(orderObj.deliveryDetails.totalWeightKg);
  }
  if (totalWeightKg <= 0) {
    totalWeightKg = DEFAULT_DOMESTIC_WEIGHT_KG;
  }

  // Consolidate all order line items into 1 single parcel by default so SkyNet & NAASHYOL
  // generate ONE unified shipping label (1 of 1) instead of duplicate labels per SKU.
  const packages = [
    {
      weightKg: Number(totalWeightKg.toFixed(4)),
      lengthCm: maxLengthCm > 0 ? Number(maxLengthCm.toFixed(2)) : null,
      widthCm: maxWidthCm > 0 ? Number(maxWidthCm.toFixed(2)) : null,
      heightCm: sumHeightCm > 0 ? Number(sumHeightCm.toFixed(2)) : null,
      description: itemDescriptions.join(", ").slice(0, 200) || "Order Parcel",
      fragile: anyFragile,
      packageSize: combinedPackageSize || "Small",
    },
  ];

  const customs = {
    incoterms: String(config?.defaultIncoterms || "DAP").toUpperCase(),
    currency: String(config?.defaultCurrency || "AED").toUpperCase(),
    declaredValue: Number(totalDeclaredValue.toFixed(2)),
    declarationStatement:
      "UAE domestic commercial delivery dispatched by NAASHYOL.",
    commercialInvoiceNumber:
      orderObj.invoiceNumber || `INV-${orderObj.orderNumber || String(orderObj._id).slice(-6).toUpperCase()}`,
    items: customsItems,
    isValid: false,
    missingFields: [],
  };

  const validation = validateDomesticUaeShipmentData({
    sender,
    receiver,
    packages,
  });

  customs.isValid = validation.valid;
  customs.missingFields = validation.missingFields;

  const isCod = String(orderObj.paymentMethod || "").toLowerCase() === "cod";

  return {
    sender,
    receiver,
    packages,
    packageCount: Math.max(1, packages.length),
    totalWeightKg: Number(totalWeightKg.toFixed(4)),
    customs,
    isCod,
    codAmount: isCod ? Number(orderObj.totalAmount || 0) : 0,
    validation,
  };
};

/**
 * Builds a UAE domestic RETURN pickup shipment draft from a Return + Order document.
 * Swaps sender & receiver:
 *   - Sender   = Customer's UAE address (pickup location)
 *   - Receiver = NAASHYOL's Sharjah, UAE warehouse
 * Always prepaid (isCod = false, codAmount = 0).
 */
export const buildReturnShipmentDraft = async ({ returnDoc, order, customerUser = null, config }) => {
  const retObj = typeof returnDoc.toObject === "function" ? returnDoc.toObject() : { ...returnDoc };
  const orderObj = typeof order.toObject === "function" ? order.toObject() : { ...order };

  const returnItems = Array.isArray(retObj.items) && retObj.items.length > 0 ? retObj.items : [];
  const productIds = returnItems
    .map((it) => it.productId?._id || it.productId)
    .filter(Boolean);

  const products = productIds.length
    ? await Product.find({ _id: { $in: productIds } })
        .select("title weight weightUnit dimensions fragile packageSize hsCode countryOfOrigin variants")
        .lean()
    : [];
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const orderItems = Array.isArray(orderObj.items) ? orderObj.items : [];
  const findMatchingOrderItem = (retItem) => {
    const pid = String(retItem.productId?._id || retItem.productId || "");
    return (
      orderItems.find((oi) => retItem.sku && oi.sku === retItem.sku) ||
      orderItems.find((oi) => pid && String(oi.productId?._id || oi.productId || "") === pid) ||
      orderItems[0] ||
      null
    );
  };

  // Swapped for reverse pickup: Customer -> NAASHYOL Warehouse
  const sender = buildCustomerParty(orderObj.address || {}, customerUser);
  const receiver = buildWarehouseParty(config?.sender || {});

  const customsItems = [];
  let totalWeightKg = 0;
  let totalDeclaredValue = 0;
  let maxLengthCm = 0;
  let maxWidthCm = 0;
  let sumHeightCm = 0;
  let anyFragile = false;
  let combinedPackageSize = "";
  const returnDescriptions = [];

  const sourceList = returnItems.length > 0 ? returnItems : orderItems;
  for (const item of sourceList) {
    const prodId = String(item.productId?._id || item.productId || "");
    const prod = productMap.get(prodId) || null;
    const matchedOrderItem = returnItems.length > 0 ? findMatchingOrderItem(item) : item;
    const qty = Math.max(1, Number(item.quantity) || 1);
    const unitValue = Math.max(
      0,
      Number(matchedOrderItem?.price) || Number(retObj.refundAmount) / Math.max(1, qty) || 0
    );
    const lineValue = Number((unitValue * qty).toFixed(2));
    totalDeclaredValue += lineValue;

    const meta = matchedOrderItem?.deliveryMeta || {};
    const weightRaw = meta.weight != null ? meta.weight : prod?.weight;
    const weightUnit = meta.weightUnit || prod?.weightUnit || "kg";
    const unitWeightKg = convertWeightToKg(weightRaw, weightUnit);
    const lineWeightKg = unitWeightKg > 0 ? Number((unitWeightKg * qty).toFixed(4)) : DEFAULT_DOMESTIC_WEIGHT_KG;
    totalWeightKg += lineWeightKg;

    const dims = meta.dimensions || prod?.dimensions || {};
    const dimUnit = dims.unit || "cm";
    const lengthCm = convertDimensionToCm(dims.length, dimUnit);
    const widthCm = convertDimensionToCm(dims.width, dimUnit);
    const heightCm = convertDimensionToCm(dims.height, dimUnit);

    if (lengthCm && lengthCm > maxLengthCm) maxLengthCm = lengthCm;
    if (widthCm && widthCm > maxWidthCm) maxWidthCm = widthCm;
    if (heightCm && heightCm > 0) sumHeightCm += heightCm * qty;
    if (Boolean(meta.fragile ?? prod?.fragile)) anyFragile = true;
    if (!combinedPackageSize && (meta.packageSize || prod?.packageSize)) {
      combinedPackageSize = String(meta.packageSize || prod?.packageSize || "").trim();
    }

    const title = String(
      matchedOrderItem?.title || prod?.title || retObj.productName || "Returned Merchandise"
    ).trim();
    returnDescriptions.push(`${qty}x ${title}`);

    customsItems.push({
      productId: prod?._id || item.productId || null,
      sku: String(item.sku || matchedOrderItem?.sku || "").trim(),
      description: title,
      quantity: qty,
      unitValue,
      totalValue: lineValue,
      hsCode: String(meta.hsCode || prod?.hsCode || "").trim(),
      countryOfOrigin: UAE_COUNTRY_CODE,
      weightKg: lineWeightKg,
    });
  }

  if (totalWeightKg <= 0) {
    totalWeightKg = DEFAULT_DOMESTIC_WEIGHT_KG;
  }

  const packages = [
    {
      weightKg: Number(totalWeightKg.toFixed(4)),
      lengthCm: maxLengthCm > 0 ? Number(maxLengthCm.toFixed(2)) : null,
      widthCm: maxWidthCm > 0 ? Number(maxWidthCm.toFixed(2)) : null,
      heightCm: sumHeightCm > 0 ? Number(sumHeightCm.toFixed(2)) : null,
      description: `Return: ${returnDescriptions.join(", ") || retObj.productName || "Order Item"}`.slice(0, 200),
      fragile: anyFragile,
      packageSize: combinedPackageSize || "Small",
    },
  ];

  if (totalDeclaredValue <= 0) {
    totalDeclaredValue = Math.max(0, Number(retObj.refundAmount) || 0);
  }

  const retShort = String(retObj._id || "").slice(-6).toUpperCase();
  const customs = {
    incoterms: String(config?.defaultIncoterms || "DAP").toUpperCase(),
    currency: String(config?.defaultCurrency || "AED").toUpperCase(),
    declaredValue: Number(totalDeclaredValue.toFixed(2)),
    declarationStatement: "UAE domestic return pickup to NAASHYOL warehouse.",
    commercialInvoiceNumber: `RET-${retShort || orderObj.orderNumber || "000000"}`,
    items: customsItems,
    isValid: false,
    missingFields: [],
  };

  const validation = validateDomesticUaeShipmentData({
    sender,
    receiver,
    packages,
  });

  customs.isValid = validation.valid;
  customs.missingFields = validation.missingFields;

  return {
    sender,
    receiver,
    packages,
    packageCount: Math.max(1, packages.length),
    totalWeightKg: Number(totalWeightKg.toFixed(4)),
    customs,
    isCod: false,
    codAmount: 0,
    validation,
  };
};

export const buildCustomsXmlNodes = (customs = {}) => ({
  Incoterms: customs.incoterms || "DAP",
  CurrencyCode: customs.currency || "AED",
  DeclaredValue: Number(customs.declaredValue || 0).toFixed(2),
  CommercialInvoiceNo: customs.commercialInvoiceNumber || "",
  DeclarationStatement: customs.declarationStatement || "",
  Commodities: {
    Commodity: (customs.items || []).map((it) => ({
      SKU: it.sku || "",
      Description: it.description || "",
      Quantity: Number(it.quantity || 1),
      UnitValue: Number(it.unitValue || 0).toFixed(2),
      TotalValue: Number(it.totalValue || 0).toFixed(2),
      HSCode: it.hsCode || "",
      CountryOfOrigin: it.countryOfOrigin || "",
      WeightKg: Number(it.weightKg || 0).toFixed(3),
    })),
  },
});

