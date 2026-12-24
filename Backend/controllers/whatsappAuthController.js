import crypto from "crypto";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Referral from "../models/Referral.js";
import { logTransaction } from "./transactionController.js";
import { getStoredReferralSettings } from "./referralController.js";
import { sendNotification } from "./notificationController.js";
import generateToken from "../utils/generateToken.js";
import {
  formatPhoneNumber,
  buildPhoneLookupQuery,
  validateUaePhoneNumber,
} from "../utils/formatPhoneNumber.js";
import { sendWhatsappOTP } from "../utils/whatsappService.js";
import { notifyCustomerRegistered, sendRealtimeNotification } from "../services/realtimeService.js";

// Helper to generate dynamic 6-digit OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const isRegisteredAccount = (user) => {
  if (!user) return false;
  return Boolean(
    user.password ||
      (user.isPhoneVerified && (user.email || (user.name && user.name !== "WhatsApp User"))) ||
      user.isVerified
  );
};

/**
 * 1. ROUTINE LOGIN: Phone Number + Password
 */
export const phonePasswordLogin = async (req, res) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ message: "Phone number and password are required" });
    }

    const { formattedPhone, query } = buildPhoneLookupQuery(phone);
    // Find user by normalized phone, digits only, spaced/legacy formatting, or national number
    const candidates = await User.find(query).select("+password");
    // Prefer a fully registered account (with password/verified) if multiple legacy docs exist
    const user =
      candidates.find((u) => isRegisteredAccount(u)) ||
      candidates[0] ||
      null;

    if (!user) {
      return res.status(404).json({ message: "User does not exist, please create an account", userNotFound: true });
    }

    if (user.isBlocked || user.isBanned) {
      return res.status(403).json({ message: "Your account is suspended or blocked" });
    }

    if (!user.password) {
      return res.status(401).json({
        message: "No password set for this account. Please use Forgot Password to create one.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid phone number or password" });
    }

    let needsSave = false;
    if (!user.referralCode) {
      user.referralCode = crypto.randomBytes(4).toString("hex").toUpperCase();
      needsSave = true;
    }
    // Canonicalize stored phone number to strict E.164 if no conflicting user owns it
    if (formattedPhone && user.phone !== formattedPhone) {
      const conflict = await User.findOne({ phone: formattedPhone, _id: { $ne: user._id } }).lean();
      if (!conflict) {
        user.phone = formattedPhone;
        needsSave = true;
      }
    }
    if (needsSave) {
      await user.save();
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      message: "Login successful",
      token,
      user: {
        _id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        avatar: user.avatar || "",
        role: user.role,
        isPhoneVerified: user.isPhoneVerified,
        referralCode: user.referralCode,
        referredBy: user.referredBy || null,
        referralPoints: user.referralPoints || user.walletBalance || 0,
        referralCount: user.referralCount || 0,
        walletBalance: user.walletBalance,
      },
    });
  } catch (error) {
    console.error("phonePasswordLogin error:", error);
    return res.status(500).json({
      message: error.message || "Login failed",
    });
  }
};

/**
 * 2. SEND REGISTRATION OTP (First-time user WhatsApp verification)
 */
export const sendRegistrationOTP = async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ message: "Phone number is required" });
    }

    const { formattedPhone, query } = buildPhoneLookupQuery(phone);
    // IMPORTANT: select("+password") so we reliably detect already-registered users!
    const existingMatches = await User.find(query).select("+password");

    // Block registration if ANY matching user is already registered
    const registeredUser = existingMatches.find((u) => isRegisteredAccount(u));
    if (registeredUser) {
      return res.status(400).json({
        message: "This phone number is already registered. Please login with your password.",
        alreadyRegistered: true,
      });
    }

    // New accounts must use a valid UAE (+971) phone number only
    const uaeCheck = validateUaePhoneNumber(phone);
    if (!uaeCheck.valid) {
      return res.status(400).json({
        message: uaeCheck.message,
        uaeOnly: true,
      });
    }
    const uaeFormattedPhone = uaeCheck.formattedPhone || formattedPhone;

    let user = existingMatches[0] || null;

    // Cooldown check (prevent spamming resend within cooldown, reduced to 10s for testing)
    if (user?.otpResendAfter && user.otpResendAfter > Date.now()) {
      const waitSeconds = Math.ceil((user.otpResendAfter - Date.now()) / 1000);
      return res.status(429).json({
        message: `Please wait ${waitSeconds}s before requesting another OTP`,
      });
    }

    const rawOtp = generateOTP();
    const hashedOTP = await bcrypt.hash(rawOtp, 10);
    const expiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    const resendAfter = new Date(Date.now() + 10 * 1000); // 10 seconds cooldown

    if (!user) {
      // Create pending unverified user record
      user = await User.create({
        phone: uaeFormattedPhone,
        otp: hashedOTP,
        otpExpiry: expiry,
        otpResendAfter: resendAfter,
        isPhoneVerified: false,
      });
    } else {
      user.phone = uaeFormattedPhone;
      user.otp = hashedOTP;
      user.otpExpiry = expiry;
      user.otpResendAfter = resendAfter;
      await user.save();
    }

    console.log(`\n🔑 [WHATSAPP OTP] Registration OTP for ${uaeFormattedPhone}: ${rawOtp}\n`);

    // Send via Chatico WhatsApp API
    try {
      await sendWhatsappOTP({
        phone: uaeFormattedPhone,
        otp: rawOtp,
      });
    } catch (e) {
      console.error("sendWhatsappOTP failed:", e?.response?.data || e.message);
      return res.status(500).json({
        message: `Failed to send WhatsApp message: ${e?.response?.data?.message || e.message || "WhatsApp service error"}`,
      });
    }

    return res.status(200).json({
      message: "Registration OTP sent to your WhatsApp! Please enter the 6-digit code.",
      phone: uaeFormattedPhone,
    });
  } catch (error) {
    console.error("sendRegistrationOTP error:", error);
    return res.status(500).json({
      message: error.message || "Failed to send registration OTP",
    });
  }
};

/**
 * 3. VERIFY REGISTRATION OTP & COMPLETE SIGNUP
 * Captures name, email, password, and sets isPhoneVerified = true.
 */
export const verifyRegistrationOTP = async (req, res) => {
  try {
    const { phone, otp, name, email, password, referralCode } = req.body;

    if (!phone || !otp || !name || !email || !password) {
      return res.status(400).json({
        message: "Phone, OTP, name, email, and password are all required for registration",
      });
    }

    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!EMAIL_REGEX.test(String(email).trim())) {
      return res.status(400).json({
        message: "Please enter a valid email address (e.g. user@example.com), not a phone number or invalid text",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    // Defense-in-depth: block non-UAE phone numbers from completing account creation
    const uaeCheck = validateUaePhoneNumber(phone);
    if (!uaeCheck.valid) {
      return res.status(400).json({
        message: uaeCheck.message,
        uaeOnly: true,
      });
    }

    const { formattedPhone, query } = buildPhoneLookupQuery(uaeCheck.formattedPhone || phone);
    const matches = await User.find(query).select("+otp +password");

    // Double-check that no already-registered account owns this phone number
    if (matches.some((u) => isRegisteredAccount(u))) {
      return res.status(400).json({
        message: "This phone number is already registered. Please login with your password.",
        alreadyRegistered: true,
      });
    }

    const user = matches[0] || null;

    if (!user) {
      return res.status(404).json({ message: "Registration session not found. Please request OTP first." });
    }

    if (user.isBlocked || user.isBanned) {
      return res.status(403).json({ message: "Your account is suspended" });
    }

    if (!user.otp || !user.otpExpiry || user.otpExpiry < Date.now()) {
      return res.status(400).json({ message: "OTP has expired. Please request a new one." });
    }

    const isMatch = user.otp ? await bcrypt.compare(otp.toString().trim(), user.otp) : false;
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid OTP code" });
    }

    // Check if email is already taken by an existing verified user
    const normalizedEmail = email.trim().toLowerCase();
    const existingEmailUser = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: user._id },
    });
    if (existingEmailUser) {
      return res.status(400).json({ message: "This email is already in use by another account" });
    }

    // Optional referral handling
    let referrer = null;
    if (referralCode?.trim() && !user.referredBy) {
      const cleanCode = referralCode.trim();
      referrer = await User.findOne({
        $or: [
          { referralCode: cleanCode.toUpperCase() },
          { referralCode: cleanCode.toLowerCase() },
          { referralCode: { $regex: new RegExp(`^${cleanCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") } }
        ]
      });
      if (referrer && referrer._id.toString() !== user._id.toString()) {
        user.referredBy = referrer._id;
      }
    }

    if (!user.referralCode) {
      user.referralCode = crypto.randomBytes(4).toString("hex").toUpperCase();
    }

    // Save final details
    user.phone = formattedPhone;
    user.name = name.trim();
    user.email = normalizedEmail;
    user.password = password; // pre-save hook will hash it
    user.isPhoneVerified = true;
    user.isVerified = true;
    user.otp = null;
    user.otpExpiry = null;
    user.otpResendAfter = null;

    await user.save();

    if (referrer && referrer._id.toString() !== user._id.toString()) {
      const settings = await getStoredReferralSettings();
      if (settings.generalEnabled !== false) {
        const rewardPoints = Number(settings.referrerRewardValue) || 100;
        referrer.referralCount = (referrer.referralCount || 0) + 1;
        referrer.referralPoints = (referrer.referralPoints || 0) + rewardPoints;
        referrer.generalReferralPoints = (referrer.generalReferralPoints || 0) + rewardPoints;
        referrer.walletBalance = (referrer.walletBalance || 0) + rewardPoints;
        referrer.totalReferralRewards = (referrer.totalReferralRewards || 0) + rewardPoints;
        await referrer.save();

        try {
          await Referral.findOneAndUpdate(
            { referredUser: user._id, type: "general" },
            {
              referrer: referrer._id,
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
          referrer._id,
          rewardPoints,
          "deposit",
          "wallet",
          "completed",
          `Referral points for inviting ${user.name || "a friend"}`,
          user._id
        );

        await sendNotification(
          referrer._id,
          "Referral Reward!",
          `Congratulations! ${user.name} registered using your referral code. You earned ${rewardPoints} referral points!`,
          "referral"
        );
      }
    }

    notifyCustomerRegistered(user);
    sendRealtimeNotification({
      isAdmin: true,
      title: "New Customer Registered",
      message: `${user.name} (${user.phone || user.email}) just registered an account.`,
      type: "customer",
      link: "/customers",
    }).catch(() => {});

    const token = generateToken(user._id);

    return res.status(201).json({
      message: "Registration completed successfully",
      token,
      user: {
        _id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        avatar: user.avatar || "",
        role: user.role,
        isPhoneVerified: user.isPhoneVerified,
        referralCode: user.referralCode,
        referredBy: user.referredBy || null,
        referralPoints: user.referralPoints || user.walletBalance || 0,
        referralCount: user.referralCount || 0,
        walletBalance: user.walletBalance,
      },
    });
  } catch (error) {
    console.error("verifyRegistrationOTP error:", error);
    return res.status(500).json({
      message: error.message || "Registration failed",
    });
  }
};

/**
 * 4. FORGOT PASSWORD (WHATSAPP OTP)
 */
export const forgotPasswordWhatsapp = async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ message: "Phone number is required" });
    }

    const { formattedPhone, query } = buildPhoneLookupQuery(phone);
    const candidates = await User.find(query).select("+password");
    const user = candidates.find((u) => isRegisteredAccount(u)) || candidates[0] || null;

    if (!user) {
      return res.status(404).json({ message: "User with this WhatsApp number not found" });
    }

    // Cooldown check (prevent spamming resend within 60 seconds)
    if (user.otpResendAfter && user.otpResendAfter > Date.now()) {
      const waitSeconds = Math.ceil((user.otpResendAfter - Date.now()) / 1000);
      return res.status(429).json({
        message: `Please wait ${waitSeconds}s before requesting another OTP`,
      });
    }

    const rawOtp = generateOTP();
    const hashedOTP = await bcrypt.hash(rawOtp, 10);
    user.otp = hashedOTP;
    user.otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
    user.otpResendAfter = new Date(Date.now() + 10 * 1000); // 10s cooldown
    await user.save();

    console.log(`\n🔑 [WHATSAPP OTP] Reset Password OTP for ${formattedPhone}: ${rawOtp}\n`);

    try {
      await sendWhatsappOTP({
        phone: formattedPhone,
        otp: rawOtp,
      });
    } catch (e) {
      console.error("sendWhatsappOTP failed:", e?.response?.data || e.message);
      return res.status(500).json({
        message: `Failed to send WhatsApp message: ${e?.response?.data?.message || e.message || "WhatsApp service error"}`,
      });
    }

    return res.status(200).json({
      message: "Password reset OTP sent to your WhatsApp! Please enter the 6-digit code.",
      phone: formattedPhone,
    });
  } catch (error) {
    console.error("forgotPasswordWhatsapp error:", error);
    return res.status(500).json({
      message: error.message || "Failed to send reset OTP",
    });
  }
};

/**
 * 5. RESET PASSWORD (WHATSAPP OTP)
 */
export const resetPasswordWhatsapp = async (req, res) => {
  try {
    const { phone, otp, newPassword } = req.body;
    if (!phone || !otp || !newPassword) {
      return res.status(400).json({ message: "Phone, OTP, and new password are required" });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: "New password must be at least 6 characters" });
    }

    const { query } = buildPhoneLookupQuery(phone);
    const candidates = await User.find(query).select("+otp +password");
    const user = candidates.find((u) => u.otp) || candidates[0] || null;

    if (!user || !user.otp || user.otpExpiry < Date.now()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    const isMatch = user.otp ? await bcrypt.compare(otp.toString().trim(), user.otp) : false;
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid OTP code" });
    }

    user.password = newPassword; // pre-save hook will hash it
    user.otp = null;
    user.otpExpiry = null;
    user.otpResendAfter = null;
    await user.save();

    return res.status(200).json({
      message: "Password updated successfully. You can now login with your phone and password.",
    });
  } catch (error) {
    console.error("resetPasswordWhatsapp error:", error);
    return res.status(500).json({
      message: error.message || "Failed to reset password",
    });
  }
};
