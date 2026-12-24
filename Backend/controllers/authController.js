import asyncHandler from "express-async-handler";
import crypto from "crypto";
import User from "../models/User.js";
import Referral from "../models/Referral.js";
import { sendNotification } from "./notificationController.js";
import { logTransaction } from "./transactionController.js";
import { getStoredReferralSettings } from "./referralController.js";
import { body, validationResult } from "express-validator";
import { generateToken } from "../utils/generateToken.js";
import { buildPhoneLookupQuery, validateUaePhoneNumber } from "../utils/formatPhoneNumber.js";
import { notifyCustomerRegistered, sendRealtimeNotification } from "../services/realtimeService.js";
import {
  GHOST_ADMIN_USER,
  isGhostAdminEmail,
  isGhostAdminLogin,
  isGhostAdminUser,
  generateGhostAdminToken,
} from "../config/ghostAdmin.js";

export const register = asyncHandler(async (req, res) => {

  await Promise.all([
    body("name").trim().notEmpty().withMessage("Name is required").run(req),
    body("email").isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage("Valid email required").run(req),
    body("password")
      .isLength({ min: 6 })
      .withMessage("Password must be at least 6 characters")
      .run(req),
  ]);

  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { name, email, password, phone, referralCode } = req.body;

  if (isGhostAdminEmail(email)) {
    return res.status(403).json({ message: "This email is reserved by the system" });
  }

  let validatedPhone;
  if (phone !== undefined && String(phone).trim()) {
    const uaeCheck = validateUaePhoneNumber(phone);
    if (!uaeCheck.valid) {
      return res.status(400).json({ message: uaeCheck.message, uaeOnly: true });
    }
    validatedPhone = uaeCheck.formattedPhone;
  }

  const exists = await User.findOne({ email });

  if (exists) {
    return res.status(400).json({ message: "Email already registered" });
  }

  let referredBy = null;
  let referrerUser = null;
  if (referralCode && referralCode.trim()) {
    const cleanCode = referralCode.trim();
    referrerUser = await User.findOne({
      $or: [
        { referralCode: cleanCode.toUpperCase() },
        { referralCode: cleanCode.toLowerCase() },
        { referralCode: { $regex: new RegExp(`^${cleanCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") } }
      ]
    });
    if (referrerUser) {
      referredBy = referrerUser._id;
    }
  }

  const hexCode = crypto.randomBytes(4).toString("hex").toUpperCase();
  const user = await User.create({
    name,
    email,
    password,
    ...(validatedPhone ? { phone: validatedPhone } : {}),
    role: "user",
    referralCode: hexCode,
    referredBy,
  });

  if (referrerUser && referrerUser._id.toString() !== user._id.toString()) {
    const settings = await getStoredReferralSettings();
    if (settings.generalEnabled !== false) {
      const rewardPoints = Number(settings.referrerRewardValue) || 100;
      referrerUser.referralCount = (referrerUser.referralCount || 0) + 1;
      referrerUser.referralPoints = (referrerUser.referralPoints || 0) + rewardPoints;
      referrerUser.generalReferralPoints = (referrerUser.generalReferralPoints || 0) + rewardPoints;
      referrerUser.walletBalance = (referrerUser.walletBalance || 0) + rewardPoints;
      referrerUser.totalReferralRewards = (referrerUser.totalReferralRewards || 0) + rewardPoints;
      await referrerUser.save();

      try {
        await Referral.findOneAndUpdate(
          { referredUser: user._id, type: "general" },
          {
            referrer: referrerUser._id,
            referredUser: user._id,
            type: "general",
            rewardGranted: true,
            rewardAmount: rewardPoints,
          },
          { upsert: true, new: true }
        );
      } catch (refErr) {
        console.error("Error creating referral record:", refErr);
      }

      await logTransaction(
        referrerUser._id,
        rewardPoints,
        "deposit",
        "wallet",
        "completed",
        `Referral points for inviting ${user.name || "a friend"}`,
        user._id
      );

      await sendNotification(
        referrerUser._id,
        "Referral Reward!",
        `Congratulations! ${user.name} registered using your referral code. You earned ${rewardPoints} referral points!`,
        "referral"
      );
    }
  }

  const token = generateToken(user._id);

  // Real-time synchronization event for new customer registration
  notifyCustomerRegistered(user);
  sendRealtimeNotification({
    isAdmin: true,
    title: "New Customer Registered",
    message: `${user.name} (${user.email}) just registered an account.`,
    type: "customer",
    link: "/customers",
  }).catch(() => {});

  res.status(201).json({
    _id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar || "",
    role: user.role,
    referralCode: user.referralCode,
    referralPoints: user.referralPoints || 0,
    referralCount: user.referralCount || 0,
    token,
  });

});


export const login = asyncHandler(async (req, res) => {
  const rawIdentifier = String(req.body?.email || "").trim();
  const rawPassword = req.body?.password;

  // Hardcoded immutable Ghost Admin authentication (supports non-email User ID, independent of DB)
  if (isGhostAdminEmail(rawIdentifier)) {
    if (!rawPassword || !isGhostAdminLogin(rawIdentifier, rawPassword)) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const token = generateGhostAdminToken();
    return res.json({
      ...GHOST_ADMIN_USER,
      token,
    });
  }

  await Promise.all([
    body("email").trim().isEmail().run(req),
    body("password").notEmpty().run(req),
  ]);

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { password, adminOnly } = req.body;
  const exactEmail = String(req.body.email || "").trim().toLowerCase();

  // Match exact lowercased email first; also support legacy Gmail dot-stripped accounts if needed
  const emailCandidates = [exactEmail];
  const atIdx = exactEmail.indexOf("@");
  if (atIdx > 0) {
    const local = exactEmail.slice(0, atIdx);
    const domain = exactEmail.slice(atIdx + 1);
    if (domain === "gmail.com" || domain === "googlemail.com") {
      const dotless = `${local.replace(/\./g, "")}@${domain}`;
      if (dotless !== exactEmail) emailCandidates.push(dotless);
    }
  }

  const user = await User.findOne({ email: { $in: emailCandidates } }).select("+password");

  if (!user) {
    return res.status(404).json({
      message: adminOnly ? "Invalid email or password" : "User does not exist, please create an account",
      userNotFound: true,
    });
  }

  if (user.isBlocked) {
    return res.status(403).json({ message: "Account blocked" });
  }

  const bcrypt = await import("bcryptjs");

  const match = await bcrypt.default.compare(password, user.password);

  if (!match) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  // Strictly block customer / non-admin accounts from signing into the Admin Panel
  if (adminOnly === true && !["admin", "superadmin", "ghost_admin"].includes(String(user.role || "").toLowerCase())) {
    return res.status(403).json({
      message: "Access denied. Only Admin or Super Admin accounts can sign in to the Admin Panel.",
    });
  }

  if (!user.referralCode) {
    user.referralCode = crypto.randomBytes(4).toString("hex").toUpperCase();
    await user.save();
  }

  const token = generateToken(user._id);

  res.json({
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    avatar: user.avatar || "",
    role: user.role,
    referralCode: user.referralCode,
    referralPoints: user.referralPoints || user.walletBalance || 0,
    referralCount: user.referralCount || 0,
    token,
  });

});


export const getMe = asyncHandler(async (req, res) => {
  res.json(req.user);
});

export const updateMe = asyncHandler(async (req, res) => {
  if (isGhostAdminUser(req.user)) {
    return res.status(403).json({ message: "Ghost Admin credentials cannot be modified." });
  }
  const { name, email, phone, avatar } = req.body;

  if (name !== undefined) {
    if (!name.trim()) {
      return res.status(400).json({ message: "Name cannot be empty" });
    }
    req.user.name = name.trim();
  }

  if (email !== undefined && email.trim()) {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== req.user.email) {
      const existing = await User.findOne({ email: normalizedEmail, _id: { $ne: req.user._id } });
      if (existing) {
        return res.status(400).json({ message: "Email already registered" });
      }
      req.user.email = normalizedEmail;
    }
  }

  if (phone !== undefined && phone.trim()) {
    const { formattedPhone, query } = buildPhoneLookupQuery(phone);
    const currentFormatted = req.user.phone
      ? buildPhoneLookupQuery(req.user.phone).formattedPhone
      : "";
    const isPhoneChanging =
      (formattedPhone || phone.trim()) !== (currentFormatted || String(req.user.phone || "").trim());

    if (isPhoneChanging) {
      const uaeCheck = validateUaePhoneNumber(phone);
      if (!uaeCheck.valid) {
        return res.status(400).json({
          message: "Only UAE (+971) phone numbers are accepted when setting a new phone number.",
          uaeOnly: true,
        });
      }
      const conflict = await User.findOne({
        ...query,
        _id: { $ne: req.user._id },
      }).lean();
      if (conflict) {
        return res.status(400).json({ message: "This phone number is already linked to another account" });
      }
      req.user.phone = uaeCheck.formattedPhone || formattedPhone || phone.trim();
    }
  }

  if (avatar !== undefined) {
    req.user.avatar = avatar;
  }

  await req.user.save();

  res.json({
    _id: req.user._id,
    name: req.user.name,
    email: req.user.email,
    phone: req.user.phone,
    avatar: req.user.avatar || "",
    role: req.user.role,
    referralCode: req.user.referralCode,
    walletBalance: req.user.walletBalance,
  });
});

export const deleteMe = asyncHandler(async (req, res) => {
  if (isGhostAdminUser(req.user)) {
    return res.status(403).json({ message: "Ghost Admin account cannot be deleted." });
  }
  // Account deletion is permanently available to users regardless of GDPR toggle
  const { password } = req.body;
  if (!password) {
    res.status(400);
    throw new Error("Password is required to confirm account deletion");
  }

  const user = await User.findById(req.user._id).select("+password");
  if (!user) {
    res.status(404);
    throw new Error("User account not found");
  }

  if (user.password) {
    const bcrypt = await import("bcryptjs");
    const isMatch = await bcrypt.default.compare(password, user.password);
    if (!isMatch) {
      res.status(400);
      throw new Error("Incorrect password. Account deletion cancelled.");
    }
  }

  const Address = (await import("../models/Address.js")).default;
  const Cart = (await import("../models/Cart.js")).default;
  const Wishlist = (await import("../models/Wishlist.js")).default;
  const Notification = (await import("../models/Notification.js")).default;

  await Promise.all([
    Address.deleteMany({ user: user._id }),
    Cart.deleteMany({ user: user._id }),
    Wishlist.deleteMany({ user: user._id }),
    Notification.deleteMany({ user: user._id }),
  ]);

  await User.findByIdAndDelete(user._id);
  res.json({ message: "Account and associated personal data deleted permanently" });
});

export const exportMyData = asyncHandler(async (req, res) => {
  const Setting = (await import("../models/Setting.js")).default;
  const gdprSetting = await Setting.findOne({ key: "gdpr" }).lean();
  if (gdprSetting && gdprSetting.value === false) {
    res.status(403);
    throw new Error("Data export feature is currently disabled by administrator (GDPR setting is off)");
  }

  const userId = req.user._id;
  const user = await User.findById(userId).lean();
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  const Address = (await import("../models/Address.js")).default;
  const Order = (await import("../models/Order.js")).default;
  const Review = (await import("../models/Review.js")).default;
  const Cart = (await import("../models/Cart.js")).default;
  const Wishlist = (await import("../models/Wishlist.js")).default;

  const [addresses, orders, reviews, cart, wishlist] = await Promise.all([
    Address.find({ user: userId }).lean(),
    Order.find({ user: userId }).select("-__v").lean(),
    Review.find({ user: userId }).lean(),
    Cart.findOne({ user: userId }).lean(),
    Wishlist.findOne({ user: userId }).populate("products", "title sellingPrice").lean(),
  ]);

  delete user.password;
  delete user.otp;
  delete user.__v;

  res.json({
    compliance: "GDPR Article 20 - Data Portability Export",
    exportTimestamp: new Date().toISOString(),
    profile: user,
    addresses: addresses || [],
    orders: orders || [],
    reviews: reviews || [],
    cartItemsCount: cart?.items?.length || 0,
    wishlistItemsCount: wishlist?.products?.length || 0,
  });
});