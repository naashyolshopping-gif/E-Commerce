import asyncHandler from "express-async-handler";
import Setting from "../models/Setting.js";
import cacheService from "../services/cacheService.js";

// @desc    Get all settings
// @route   GET /api/settings
// @access  Public
export const getSettings = asyncHandler(async (req, res) => {
  const cached = cacheService.get("settings", "all");
  if (cached) {
    res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=60");
    return res.json(cached);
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

  cacheService.set("settings", "all", settingsMap, 30000);
  res.setHeader("Cache-Control", "public, max-age=20, stale-while-revalidate=60");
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
