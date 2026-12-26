import asyncHandler from "express-async-handler";
import jwt from "jsonwebtoken";
import Setting from "../models/Setting.js";
import User from "../models/User.js";
import cacheService, { CACHE_TTLS } from "../services/cacheService.js";

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const clampPercentage = (raw, fallback = 100) => {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, n));
};

const isAdminRequest = async (req) => {
  try {
    const authHeader = req.headers?.authorization || "";
    if (!authHeader.startsWith("Bearer ")) return false;
    const token = authHeader.split(" ")[1];
    if (!token) return false;
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded?.id) return false;
    const user = await User.findById(decoded.id).select("role").lean();
    const role = String(user?.role || "").toLowerCase();
    return ["admin", "superadmin", "ghost_admin"].includes(role);
  } catch {
    return false;
  }
};

// @desc    Get all settings
// @route   GET /api/settings
// @access  Public (Admin gets full internal shipping percentage; Public gets silently discounted shippingCharge only)
export const getSettings = asyncHandler(async (req, res) => {
  const adminView = await isAdminRequest(req);
  const cacheKey = adminView ? "all_admin" : "all_public";
  const cached = await cacheService.getAsync("settings", cacheKey);
  if (cached.hit) {
    res.setHeader("X-Cache", `HIT-${cached.layer.toUpperCase()}`);
    if (!adminView) {
      res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=180");
    } else {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    }
    return res.json(cached.value);
  }

  const settingsList = await Setting.find().lean();
  const settingsMap = {};
  settingsList.forEach((s) => {
    settingsMap[s.key] = s.value;
  });

  // Ensure bidirectional synchronization between supportEmail and footerEmail
  const syncedEmail = settingsMap.supportEmail || settingsMap.footerEmail;
  if (syncedEmail !== undefined) {
    settingsMap.supportEmail = syncedEmail;
    settingsMap.footerEmail = syncedEmail;
  }

  // Ensure rewardPointValue always has a positive numeric default (1 pt = 1 AED)
  if (settingsMap.rewardPointValue === undefined || !(Number(settingsMap.rewardPointValue) > 0)) {
    settingsMap.rewardPointValue = 1;
  } else {
    settingsMap.rewardPointValue = Number(settingsMap.rewardPointValue);
  }

  // Default rewardPointsEnabled to true unless explicitly turned off by admin
  settingsMap.rewardPointsEnabled = settingsMap.rewardPointsEnabled !== false;

  // Minimum checkout value (AED, 0 = disabled)
  settingsMap.minimumCheckoutValue =
    settingsMap.minimumCheckoutValue !== undefined
      ? roundMoney(Math.max(0, Number(settingsMap.minimumCheckoutValue) || 0))
      : 0;

  const customerShippingPct = clampPercentage(settingsMap.customerShippingPercentage, 100);
  const rawShippingCharge =
    settingsMap.shippingCharge !== undefined ? Math.max(0, Number(settingsMap.shippingCharge) || 0) : 10;

  if (adminView) {
    settingsMap.customerShippingPercentage = customerShippingPct;
    settingsMap.shippingCharge = rawShippingCharge;
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  } else {
    // Public/Customer view: silently apply percentage to fallback shippingCharge and NEVER expose the percentage setting
    delete settingsMap.customerShippingPercentage;
    delete settingsMap.deliveryLocations;
    settingsMap.shippingCharge = roundMoney((rawShippingCharge * customerShippingPct) / 100);
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=180");
  }

  await cacheService.setAsync("settings", cacheKey, settingsMap, CACHE_TTLS.settings);
  res.setHeader("X-Cache", "MISS");
  res.json(settingsMap);
});

// @desc    Update or create settings
// @route   PUT /api/settings
// @access  Private/Admin
export const updateSettings = asyncHandler(async (req, res) => {
  const settings = req.body; // e.g., { storeName: "Nashyol", taxRate: 5, ... }

  if (typeof settings !== "object" || settings === null) {
    res.status(400);
    throw new Error("Invalid settings payload");
  }

  // Bidirectional sync between supportEmail and footerEmail:
  // Whichever one was supplied in this update payload becomes the unified email for both
  if (settings.supportEmail !== undefined || settings.footerEmail !== undefined) {
    const unifiedEmail = settings.supportEmail !== undefined ? settings.supportEmail : settings.footerEmail;
    settings.supportEmail = unifiedEmail;
    settings.footerEmail = unifiedEmail;
  }

  if (settings.rewardPointValue !== undefined) {
    const parsedRate = Number(settings.rewardPointValue);
    if (isNaN(parsedRate) || parsedRate <= 0) {
      res.status(400);
      throw new Error("Reward point conversion rate must be a number greater than 0");
    }
    settings.rewardPointValue = parsedRate;
  }

  if (settings.rewardPointsEnabled !== undefined) {
    settings.rewardPointsEnabled = Boolean(settings.rewardPointsEnabled);
  }

  if (settings.customerShippingPercentage !== undefined) {
    const parsedPct = Number(settings.customerShippingPercentage);
    if (isNaN(parsedPct) || parsedPct < 0 || parsedPct > 100) {
      res.status(400);
      throw new Error("Customer shipping percentage must be between 0 and 100");
    }
    settings.customerShippingPercentage = Math.round(parsedPct * 100) / 100;
  }

  if (settings.minimumCheckoutValue !== undefined) {
    const parsedMin = Number(settings.minimumCheckoutValue);
    if (isNaN(parsedMin) || parsedMin < 0) {
      res.status(400);
      throw new Error("Minimum checkout value must be 0 or greater");
    }
    settings.minimumCheckoutValue = roundMoney(parsedMin);
  }

  const updated = {};
  for (const [key, value] of Object.entries(settings)) {
    const setting = await Setting.findOneAndUpdate(
      { key },
      { key, value },
      { upsert: true, new: true }
    );
    updated[setting.key] = setting.value;
  }

  // Guarantee that if either was updated, both keys in DB have the synchronized value
  if (settings.supportEmail !== undefined || settings.footerEmail !== undefined) {
    const finalEmail = settings.supportEmail || settings.footerEmail || "";
    await Setting.findOneAndUpdate({ key: "supportEmail" }, { key: "supportEmail", value: finalEmail }, { upsert: true });
    await Setting.findOneAndUpdate({ key: "footerEmail" }, { key: "footerEmail", value: finalEmail }, { upsert: true });
    updated.supportEmail = finalEmail;
    updated.footerEmail = finalEmail;
  }

  cacheService.invalidateSettings();
  res.json(updated);
});
