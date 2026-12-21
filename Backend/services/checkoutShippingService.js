import Setting from "../models/Setting.js";
import { getSkyNetRuntimeConfig } from "../modules/shipping/skynet/client/endpoint.config.js";
import { fetchInternationalRates } from "../modules/shipping/skynet/services/rate.service.js";
import {
  convertWeightToKg,
  resolveIsoCountryCode,
  resolveCountryNameFromIso,
} from "../modules/shipping/skynet/utils/validation.js";

const DEFAULT_FALLBACK_WEIGHT_KG = 0.5;
const QUOTE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const quoteCache = new Map();

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const getCachedRate = (key) => {
  const hit = quoteCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    quoteCache.delete(key);
    return null;
  }
  return hit.value;
};

const setCachedRate = (key, value) => {
  if (quoteCache.size > 500) {
    const oldestKey = quoteCache.keys().next().value;
    if (oldestKey) quoteCache.delete(oldestKey);
  }
  quoteCache.set(key, { value, expiresAt: Date.now() + QUOTE_CACHE_TTL_MS });
};

/**
 * Computes total shipment weight in kg from cart or order items.
 * Falls back to 0.5 kg minimum courier parcel weight if products have no weight set.
 */
export const calculateCartWeightKg = (items = []) => {
  let rawWeightKg = 0;
  for (const item of items) {
    const qty = Math.max(1, Number(item?.quantity) || 1);
    const weightVal =
      item?.deliveryMeta?.weight ??
      item?.variant?.weight ??
      item?.product?.weight ??
      item?.weight ??
      0;
    const weightUnit =
      item?.deliveryMeta?.weightUnit ??
      item?.product?.weightUnit ??
      item?.weightUnit ??
      "kg";
    const unitKg = convertWeightToKg(weightVal, weightUnit);
    if (unitKg > 0) {
      rawWeightKg += unitKg * qty;
    }
  }

  const roundedRaw = Math.round(rawWeightKg * 1000) / 1000;
  if (roundedRaw > 0) {
    return { weightKg: roundedRaw, usedDefaultWeight: false };
  }
  return { weightKg: DEFAULT_FALLBACK_WEIGHT_KG, usedDefaultWeight: true };
};

/**
 * Authoritative checkout shipping calculator shared across:
 *   - POST /api/shipping/checkout-quote (Client Checkout live preview)
 *   - POST /api/payments/create-intent-cart (Stripe PaymentIntent)
 *   - POST /api/orders (Order Creation)
 *
 * Activation rule (Standard Free Shipping):
 *   - If shippingOn is false -> shipping is disabled (AED 0).
 *   - If freeShippingThreshold > 0 && itemsSubtotal >= freeShippingThreshold ->
 *       FREE shipping (AED 0); shipping calculator is NOT activated.
 *   - When itemsSubtotal < freeShippingThreshold (or threshold === 0 && subtotal > 0) ->
 *       shipping calculator IS activated using live SkyNet API rates (Naashyol origin -> customer country),
 *       falling back cleanly to Admin's configured shippingCharge if SkyNet returns no rate.
 */
export const resolveCheckoutShipping = async ({
  itemsSubtotal = 0,
  cartItems = [],
  destinationCountryCode = "",
  destinationCountry = "",
  destinationCity = "",
  destinationPostalCode = "",
}) => {
  const [shippingOnSetting, shippingChargeSetting, freeShippingThresholdSetting, skynetCfg] =
    await Promise.all([
      Setting.findOne({ key: "shippingOn" }).lean(),
      Setting.findOne({ key: "shippingCharge" }).lean(),
      Setting.findOne({ key: "freeShippingThreshold" }).lean(),
      getSkyNetRuntimeConfig(),
    ]);

  const shippingEnabled = shippingOnSetting?.value !== false;
  const fallbackShippingCharge = shippingChargeSetting
    ? Math.max(0, Number(shippingChargeSetting.value) || 0)
    : 10;
  const freeShippingThreshold = freeShippingThresholdSetting
    ? Math.max(0, Number(freeShippingThresholdSetting.value) || 0)
    : 100;

  const subtotalNum = Math.max(0, Number(itemsSubtotal) || 0);

  const originCode = resolveIsoCountryCode(
    skynetCfg?.sender?.countryCode || "AE",
    skynetCfg?.sender?.country || "United Arab Emirates"
  ) || "AE";
  const originCountry =
    String(skynetCfg?.sender?.country || resolveCountryNameFromIso(originCode) || "United Arab Emirates").trim();
  const originCity = String(skynetCfg?.sender?.city || "Sharjah").trim();

  const origin = {
    city: originCity,
    country: originCountry,
    countryCode: originCode,
  };

  const destCode = resolveIsoCountryCode(destinationCountryCode, destinationCountry);
  const destCountry = String(
    destinationCountry || resolveCountryNameFromIso(destCode) || ""
  ).trim();
  const destCity = String(destinationCity || "").trim();
  const destPostal = String(destinationPostalCode || "").trim();

  const destination = {
    city: destCity,
    country: destCountry,
    countryCode: destCode,
    postalCode: destPostal,
  };

  const { weightKg, usedDefaultWeight } = calculateCartWeightKg(cartItems);

  // 1. Shipping disabled globally
  if (!shippingEnabled) {
    return {
      shippingEnabled: false,
      isActivated: false,
      needsCountry: false,
      isFreeShipping: true,
      shippingFee: 0,
      currency: skynetCfg?.defaultCurrency || "AED",
      baseAmount: 0,
      surcharges: [],
      serviceCode: "",
      serviceName: "Free Shipping",
      provider: "NAASHYOL",
      source: "disabled",
      reason: "shipping_disabled",
      freeShippingThreshold,
      fallbackShippingCharge,
      weightKg,
      usedDefaultWeight,
      origin,
      destination,
    };
  }

  // 2. Standard Free Shipping rule: FREE when subtotal >= freeShippingThreshold; activate calculator when subtotal < freeShippingThreshold
  const shouldActivate =
    subtotalNum > 0 &&
    (freeShippingThreshold > 0 ? subtotalNum < freeShippingThreshold : true);

  const amountForFreeShipping =
    freeShippingThreshold > 0 && subtotalNum < freeShippingThreshold
      ? roundMoney(freeShippingThreshold - subtotalNum)
      : 0;

  if (!shouldActivate) {
    return {
      shippingEnabled: true,
      isActivated: false,
      needsCountry: false,
      isFreeShipping: true,
      shippingFee: 0,
      currency: skynetCfg?.defaultCurrency || "AED",
      baseAmount: 0,
      surcharges: [],
      serviceCode: "",
      serviceName: "Free Shipping",
      provider: "NAASHYOL",
      source: "free_threshold",
      reason: "free_shipping_threshold_reached",
      freeShippingThreshold,
      amountForFreeShipping: 0,
      fallbackShippingCharge,
      weightKg,
      usedDefaultWeight,
      origin,
      destination,
    };
  }

  // 3. Calculator is activated — require destination country
  if (!destCode && !destCountry) {
    return {
      shippingEnabled: true,
      isActivated: true,
      needsCountry: true,
      isFreeShipping: false,
      shippingFee: 0,
      currency: skynetCfg?.defaultCurrency || "AED",
      baseAmount: 0,
      surcharges: [],
      serviceCode: "",
      serviceName: "",
      provider: "SkyNet Worldwide Express",
      source: "needs_country",
      reason: "country_required",
      freeShippingThreshold,
      amountForFreeShipping,
      fallbackShippingCharge,
      weightKg,
      usedDefaultWeight,
      origin,
      destination,
    };
  }

  // 4. Query SkyNet live rates (with 5-min in-memory cache), fallback to Admin flat shippingCharge
  const cacheKey = [
    originCode,
    originCity.toLowerCase(),
    destCode || destCountry.toLowerCase(),
    destCity.toLowerCase(),
    weightKg.toFixed(3),
  ].join("|");

  if (skynetCfg?.enabled !== false) {
    const cached = getCachedRate(cacheKey);
    if (cached) {
      return {
        ...cached,
        freeShippingThreshold,
        amountForFreeShipping,
        fallbackShippingCharge,
        origin,
        destination: {
          ...destination,
          resolvedName: cached.destination?.resolvedName || destCity || destCountry,
        },
        cached: true,
      };
    }

    try {
      const rateRes = await fetchInternationalRates({
        originCountryCode: originCode,
        originCountry,
        originCity,
        destinationCountryCode: destCode,
        destinationCountry: destCountry,
        destinationCity: destCity,
        destinationPostalCode: destPostal,
        weightKg,
        packageCount: 1,
        currency: skynetCfg?.defaultCurrency || "AED",
        customsValue: subtotalNum,
      });

      const validRates = (rateRes?.rates || []).filter(
        (r) => Number.isFinite(Number(r?.totalAmount)) && Number(r.totalAmount) > 0
      );

      if (validRates.length > 0) {
        validRates.sort((a, b) => Number(a.totalAmount) - Number(b.totalAmount));
        const primary = validRates[0];
        const fee = roundMoney(primary.totalAmount);

        const quoteResult = {
          shippingEnabled: true,
          isActivated: true,
          needsCountry: false,
          isFreeShipping: false,
          shippingFee: fee,
          currency: primary.currency || skynetCfg?.defaultCurrency || "AED",
          baseAmount: roundMoney(primary.baseAmount),
          surcharges: Array.isArray(primary.surcharges) ? primary.surcharges : [],
          serviceCode: primary.serviceCode || skynetCfg?.defaultServiceCode || "EN",
          serviceName: primary.serviceName || "SkyNet Express",
          provider: "SkyNet Worldwide Express",
          source: "skynet",
          reason: "calculated_skynet_rate",
          freeShippingThreshold,
          amountForFreeShipping,
          fallbackShippingCharge,
          weightKg,
          usedDefaultWeight,
          origin,
          destination: {
            ...destination,
            resolvedName: rateRes.destinationName || destCity || destCountry,
          },
          cached: false,
        };

        setCachedRate(cacheKey, quoteResult);
        return quoteResult;
      }
    } catch (err) {
      console.warn(
        `[CheckoutShipping] SkyNet rate lookup failed for ${originCity} (${originCode}) -> ${destCity || destCountry} (${destCode}), using fallback AED ${fallbackShippingCharge}:`,
        err?.message || err
      );
    }
  }

  // Fallback to Admin configured flat shippingCharge
  return {
    shippingEnabled: true,
    isActivated: true,
    needsCountry: false,
    isFreeShipping: fallbackShippingCharge <= 0,
    shippingFee: roundMoney(fallbackShippingCharge),
    currency: skynetCfg?.defaultCurrency || "AED",
    baseAmount: roundMoney(fallbackShippingCharge),
    surcharges: [],
    serviceCode: "STANDARD",
    serviceName: "Standard Shipping",
    provider: "NAASHYOL Standard Delivery",
    source: "fallback",
    reason: "skynet_fallback_rate",
    freeShippingThreshold,
    amountForFreeShipping,
    fallbackShippingCharge,
    weightKg,
    usedDefaultWeight,
    origin,
    destination,
    cached: false,
  };
};
