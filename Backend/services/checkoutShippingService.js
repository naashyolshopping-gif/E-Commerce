import Setting from "../models/Setting.js";
import {
  getSkyNetRuntimeConfig,
  UAE_COUNTRY_CODE,
  UAE_COUNTRY_NAME,
} from "../modules/shipping/skynet/client/endpoint.config.js";
import { fetchDomesticUaeRates } from "../modules/shipping/skynet/services/rate.service.js";
import {
  convertWeightToKg,
  resolveIsoCountryCode,
  normalizeUaeEmirate,
  UAE_ONLY_ERROR_MESSAGE,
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
  destinationState = "",
  destinationPostalCode = "",
}) => {
  const [
    shippingOnSetting,
    shippingChargeSetting,
    freeShippingThresholdSetting,
    customerShippingPctSetting,
    skynetCfg,
  ] = await Promise.all([
    Setting.findOne({ key: "shippingOn" }).lean(),
    Setting.findOne({ key: "shippingCharge" }).lean(),
    Setting.findOne({ key: "freeShippingThreshold" }).lean(),
    Setting.findOne({ key: "customerShippingPercentage" }).lean(),
    getSkyNetRuntimeConfig(),
  ]);

  const shippingEnabled = shippingOnSetting?.value !== false;
  const fallbackShippingCharge = shippingChargeSetting
    ? Math.max(0, Number(shippingChargeSetting.value) || 0)
    : 10;
  const freeShippingThreshold = freeShippingThresholdSetting
    ? Math.max(0, Number(freeShippingThresholdSetting.value) || 0)
    : 100;
  const rawPct = customerShippingPctSetting?.value;
  const customerShippingPercentage =
    rawPct !== undefined && rawPct !== null && Number.isFinite(Number(rawPct))
      ? Math.max(0, Math.min(100, Number(rawPct)))
      : 100;

  const applyCustomerShippingSplit = (actualAmount) => {
    const actual = roundMoney(Math.max(0, Number(actualAmount) || 0));
    const customerFee = roundMoney((actual * customerShippingPercentage) / 100);
    const subsidy = roundMoney(Math.max(0, actual - customerFee));
    return {
      actualShippingFee: actual,
      customerShippingFee: customerFee,
      shippingSubsidyAmount: subsidy,
      customerShippingPercentage,
    };
  };

  const subtotalNum = Math.max(0, Number(itemsSubtotal) || 0);

  const originCode = UAE_COUNTRY_CODE;
  const originCountry = UAE_COUNTRY_NAME;
  const originCity = String(skynetCfg?.sender?.city || "Sharjah").trim();

  const origin = {
    city: originCity,
    country: originCountry,
    countryCode: originCode,
  };

  const rawDestProvided = Boolean(
    String(destinationCountryCode || "").trim() || String(destinationCountry || "").trim()
  );
  const resolvedDestCode = rawDestProvided
    ? resolveIsoCountryCode(destinationCountryCode, destinationCountry)
    : UAE_COUNTRY_CODE;
  const isUnsupportedCountry = rawDestProvided && resolvedDestCode !== UAE_COUNTRY_CODE;

  const destCode = isUnsupportedCountry ? resolvedDestCode : UAE_COUNTRY_CODE;
  const destCountry = isUnsupportedCountry
    ? String(destinationCountry || destinationCountryCode || "").trim()
    : UAE_COUNTRY_NAME;
  const destCity = String(destinationCity || "").trim();
  const destPostal = String(destinationPostalCode || "00000").trim();

  const destination = {
    city: destCity,
    country: destCountry,
    countryCode: destCode,
    postalCode: destPostal,
  };

  const { weightKg, usedDefaultWeight } = calculateCartWeightKg(cartItems);

  // 0. Reject any international / non-UAE destination immediately
  if (isUnsupportedCountry) {
    return {
      shippingEnabled,
      domesticOnly: true,
      unsupportedCountry: true,
      error: UAE_ONLY_ERROR_MESSAGE,
      isActivated: true,
      needsCountry: false,
      isFreeShipping: false,
      shippingFee: 0,
      currency: skynetCfg?.defaultCurrency || "AED",
      baseAmount: 0,
      surcharges: [],
      serviceCode: "",
      serviceName: "",
      provider: "SkyNet Worldwide Express",
      source: "unsupported_country",
      reason: "uae_only_delivery",
      freeShippingThreshold,
      amountForFreeShipping: 0,
      fallbackShippingCharge,
      weightKg,
      usedDefaultWeight,
      origin,
      destination,
    };
  }

  // 1. Shipping disabled globally
  if (!shippingEnabled) {
    return {
      shippingEnabled: false,
      domesticOnly: true,
      unsupportedCountry: false,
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
      domesticOnly: true,
      unsupportedCountry: false,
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

  // 3. Query SkyNet live UAE domestic rates (with 5-min in-memory cache), fallback to Admin flat shippingCharge
  const resolvedEmirate = normalizeUaeEmirate(destinationState) || normalizeUaeEmirate(destCity);
  const resolvedDestCity = resolvedEmirate || destCity || "Dubai";
  const cacheKey = [
    originCode,
    originCity.toLowerCase(),
    UAE_COUNTRY_CODE,
    resolvedDestCity.toLowerCase(),
    weightKg.toFixed(3),
  ].join("|");

  if (skynetCfg?.enabled !== false) {
    const cached = getCachedRate(cacheKey);
    if (cached) {
      const split = applyCustomerShippingSplit(cached.actualShippingFee ?? cached.shippingFee);
      return {
        ...cached,
        domesticOnly: true,
        unsupportedCountry: false,
        isFreeShipping: split.customerShippingFee <= 0,
        shippingFee: split.customerShippingFee,
        actualShippingFee: split.actualShippingFee,
        customerShippingPercentage: split.customerShippingPercentage,
        shippingSubsidyAmount: split.shippingSubsidyAmount,
        baseAmount: split.customerShippingPercentage < 100 ? split.customerShippingFee : cached.baseAmount,
        surcharges: split.customerShippingPercentage < 100 ? [] : cached.surcharges,
        freeShippingThreshold,
        amountForFreeShipping,
        fallbackShippingCharge,
        origin,
        destination: {
          ...destination,
          resolvedName: cached.destination?.resolvedName || resolvedDestCity,
        },
        cached: true,
      };
    }

    try {
      const rateRes = await fetchDomesticUaeRates({
        originCountryCode: originCode,
        originCountry,
        originCity,
        destinationCountryCode: UAE_COUNTRY_CODE,
        destinationCountry: UAE_COUNTRY_NAME,
        destinationCity: resolvedDestCity,
        destinationState: resolvedEmirate || destinationState,
        destinationPostalCode: destPostal,
        weightKg,
        packageCount: 1,
        serviceCode: skynetCfg?.defaultServiceCode || "EDO",
        currency: skynetCfg?.defaultCurrency || "AED",
        customsValue: subtotalNum,
      });

      const validRates = (rateRes?.rates || []).filter(
        (r) => Number.isFinite(Number(r?.totalAmount)) && Number(r.totalAmount) > 0
      );

      if (validRates.length > 0) {
        validRates.sort((a, b) => Number(a.totalAmount) - Number(b.totalAmount));
        const primary = validRates[0];
        const actualFee = roundMoney(primary.totalAmount);
        const split = applyCustomerShippingSplit(actualFee);

        const rawCarrierQuote = {
          shippingEnabled: true,
          domesticOnly: true,
          unsupportedCountry: false,
          isActivated: true,
          needsCountry: false,
          isFreeShipping: split.customerShippingFee <= 0,
          shippingFee: split.customerShippingFee,
          actualShippingFee: split.actualShippingFee,
          customerShippingPercentage: split.customerShippingPercentage,
          shippingSubsidyAmount: split.shippingSubsidyAmount,
          currency: primary.currency || skynetCfg?.defaultCurrency || "AED",
          baseAmount:
            split.customerShippingPercentage < 100
              ? split.customerShippingFee
              : roundMoney(primary.baseAmount),
          surcharges:
            split.customerShippingPercentage < 100
              ? []
              : Array.isArray(primary.surcharges)
                ? primary.surcharges
                : [],
          serviceCode: primary.serviceCode || skynetCfg?.defaultServiceCode || "EDO",
          serviceName: primary.serviceName || "UAE Domestic Express",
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
            resolvedName: rateRes.destinationName || resolvedDestCity,
          },
          cached: false,
        };

        // Cache the underlying carrier price so live changes to customerShippingPercentage take effect immediately
        setCachedRate(cacheKey, {
          ...rawCarrierQuote,
          baseAmount: roundMoney(primary.baseAmount),
          surcharges: Array.isArray(primary.surcharges) ? primary.surcharges : [],
        });
        return rawCarrierQuote;
      }
    } catch (err) {
      console.warn(
        `[CheckoutShipping] SkyNet UAE domestic rate lookup failed for ${originCity} (AE) -> ${resolvedDestCity} (AE), using fallback AED ${fallbackShippingCharge}:`,
        err?.message || err
      );
    }
  }

  // Fallback to Admin configured flat shippingCharge (with customer shipping percentage applied)
  const fallbackSplit = applyCustomerShippingSplit(fallbackShippingCharge);
  return {
    shippingEnabled: true,
    domesticOnly: true,
    unsupportedCountry: false,
    isActivated: true,
    needsCountry: false,
    isFreeShipping: fallbackSplit.customerShippingFee <= 0,
    shippingFee: fallbackSplit.customerShippingFee,
    actualShippingFee: fallbackSplit.actualShippingFee,
    customerShippingPercentage: fallbackSplit.customerShippingPercentage,
    shippingSubsidyAmount: fallbackSplit.shippingSubsidyAmount,
    currency: skynetCfg?.defaultCurrency || "AED",
    baseAmount: fallbackSplit.customerShippingFee,
    surcharges: [],
    serviceCode: "STANDARD",
    serviceName: "UAE Standard Shipping",
    provider: "NAASHYOL UAE Delivery",
    source: "fallback",
    reason: "skynet_fallback_rate",
    freeShippingThreshold,
    amountForFreeShipping,
    fallbackShippingCharge: fallbackSplit.customerShippingFee,
    weightKg,
    usedDefaultWeight,
    origin,
    destination,
    cached: false,
  };
};
