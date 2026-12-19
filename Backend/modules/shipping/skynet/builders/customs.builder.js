import Product from "../../../../models/Product.js";
import {
  convertWeightToKg,
  convertDimensionToCm,
  resolveIsoCountryCode,
  normalizeInternationalPhone,
  validateInternationalShipmentData,
} from "../utils/validation.js";

/**
 * Builds structured sender, receiver, package, and international customs payloads
 * strictly from real NAASHYOL Order, Product, User, and SkyNet settings data.
 * NEVER fabricates HS codes, country of origin, weights, or dimensions.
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

  const addr = orderObj.address || {};
  const receiverIso = resolveIsoCountryCode(addr.countryCode, addr.country);
  const receiverPhone = normalizeInternationalPhone(
    addr.phone || customerUser?.phone || "",
    receiverIso || undefined
  );

  const senderCfg = config?.sender || {};
  const senderIso = resolveIsoCountryCode(senderCfg.countryCode, senderCfg.country);
  const senderPhone = normalizeInternationalPhone(senderCfg.phone || "", senderIso || undefined);

  const sender = {
    companyName: senderCfg.companyName || "NAASHYOL",
    contactName: senderCfg.contactName || "Fulfillment Desk",
    phone: senderPhone.valid ? senderPhone.e164 : String(senderCfg.phone || "").trim(),
    email: String(senderCfg.email || "").trim(),
    addressLine1: String(senderCfg.addressLine1 || "").trim(),
    addressLine2: String(senderCfg.addressLine2 || "").trim(),
    city: String(senderCfg.city || "").trim(),
    state: String(senderCfg.state || "").trim(),
    postalCode: String(senderCfg.postalCode || "").trim(),
    country: String(senderCfg.country || "").trim(),
    countryCode: senderIso,
  };

  const receiver = {
    contactName: String(addr.fullName || customerUser?.name || "").trim(),
    companyName: "",
    phone: receiverPhone.valid ? receiverPhone.e164 : String(addr.phone || customerUser?.phone || "").trim(),
    email: String(customerUser?.email || "").trim(),
    addressLine1: String(addr.street || "").trim(),
    addressLine2: "",
    city: String(addr.city || "").trim(),
    state: String(addr.state || "").trim(),
    postalCode: String(addr.pincode || "").trim(),
    country: String(addr.country || "").trim(),
    countryCode: receiverIso,
  };

  const customsItems = [];
  const packages = [];
  let totalWeightKg = 0;
  let totalDeclaredValue = 0;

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
    const lineWeightKg = Number((unitWeightKg * qty).toFixed(4));
    totalWeightKg += lineWeightKg;

    const dims = meta.dimensions || prod?.dimensions || {};
    const dimUnit = dims.unit || "cm";
    const lengthCm = convertDimensionToCm(dims.length, dimUnit);
    const widthCm = convertDimensionToCm(dims.width, dimUnit);
    const heightCm = convertDimensionToCm(dims.height, dimUnit);

    const hsCode = String(meta.hsCode || prod?.hsCode || "").trim();
    const countryOfOrigin = resolveIsoCountryCode(
      meta.countryOfOrigin || prod?.countryOfOrigin || "",
      meta.countryOfOrigin || prod?.countryOfOrigin || ""
    );

    customsItems.push({
      productId: prod?._id || item.productId || null,
      sku: String(item.sku || "").trim(),
      description: String(item.title || prod?.title || "").trim(),
      quantity: qty,
      unitValue,
      totalValue: lineValue,
      hsCode,
      countryOfOrigin,
      weightKg: lineWeightKg,
    });

    packages.push({
      weightKg: lineWeightKg,
      lengthCm,
      widthCm,
      heightCm,
      description: String(item.title || prod?.title || "").trim(),
      fragile: Boolean(meta.fragile ?? prod?.fragile),
      packageSize: String(meta.packageSize || prod?.packageSize || "").trim(),
    });
  }

  // Fallback aggregate weight if Order.deliveryDetails recorded a weight
  if (totalWeightKg <= 0 && Number(orderObj.deliveryDetails?.totalWeightKg) > 0) {
    totalWeightKg = Number(orderObj.deliveryDetails.totalWeightKg);
  }

  const customs = {
    incoterms: String(config?.defaultIncoterms || "DAP").toUpperCase(),
    currency: String(config?.defaultCurrency || "AED").toUpperCase(),
    declaredValue: Number(totalDeclaredValue.toFixed(2)),
    declarationStatement:
      "I hereby certify that the information on this commercial invoice is true and correct and that the contents and value of this shipment are as stated.",
    commercialInvoiceNumber: orderObj.invoiceNumber || `INV-${orderObj.orderNumber || String(orderObj._id).slice(-6).toUpperCase()}`,
    items: customsItems,
    isValid: false,
    missingFields: [],
  };

  const validation = validateInternationalShipmentData({
    sender,
    receiver,
    packages,
    customs,
    supportedCountries: config?.supportedDestinationCountries || [],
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

