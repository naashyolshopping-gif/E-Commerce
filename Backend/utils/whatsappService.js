import axios from "axios";
import dotenv from "dotenv";
import { parsePhoneNumber } from "libphonenumber-js";
dotenv.config();

/**
 * Sanitizes template param values: removes newlines, tabs, and double spaces.
 */
export const sanitizeTemplateValue = (value) => {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/\r/g, "")
    .replace(/\n/g, "")
    .replace(/\t/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
};

export const normalizePhoneNumber = (phone) => {
  if (!phone) return "";
  return String(phone).replace(/[^\d+]/g, "").trim();
};

export const formatCurrency = (value) => {
  const amount = Number(value || 0);
  return `AED ${amount.toFixed(2)}`;
};

export const formatDisplayDate = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

/**
 * Splits phone into countryCode and recipient number for Chatico WhatsApp API.
 * Supports UAE (+971), India (+91), and all international formats.
 */
export const parsePhoneForChatico = (phone, defaultCountryCode = "971") => {
  if (!phone) return { countryCode: defaultCountryCode, recipient: "" };

  const raw = String(phone).trim();
  const withPlus = raw.startsWith("+") ? raw : `+${raw}`;

  try {
    const parsed = parsePhoneNumber(withPlus);
    if (parsed) {
      return {
        countryCode: String(parsed.countryCallingCode),
        recipient: String(parsed.nationalNumber),
      };
    }
  } catch (err) {}

  let cleaned = raw.replace(/\D/g, "");

  // If starts with 0 and length is 10 or 11, strip leading 0
  if (cleaned.startsWith("0")) {
    cleaned = cleaned.substring(1);
  }

  // 12-digit Indian phone with 91 prefix
  if (cleaned.length === 12 && cleaned.startsWith("91")) {
    return { countryCode: "91", recipient: cleaned.substring(2) };
  }

  // 12-digit UAE phone with 971 prefix
  if (cleaned.length >= 11 && cleaned.startsWith("971")) {
    return { countryCode: "971", recipient: cleaned.substring(3) };
  }

  // 9-digit UAE mobile (e.g. 501234567)
  if (cleaned.length === 9 && cleaned.startsWith("5")) {
    return { countryCode: "971", recipient: cleaned };
  }

  // 10-digit Indian mobile
  if (cleaned.length === 10 && /^[6-9]/.test(cleaned)) {
    return { countryCode: "91", recipient: cleaned };
  }

  // Generic international fallback
  if (cleaned.length > 9) {
    return {
      countryCode: cleaned.slice(0, cleaned.length - 9),
      recipient: cleaned.slice(-9),
    };
  }

  return { countryCode: defaultCountryCode, recipient: cleaned };
};

export const formatPaymentStatus = (order) => {
  const rawStatus = String(order?.paymentStatus || "pending").trim().toLowerCase();
  const method = String(order?.paymentMethod || "").trim().toLowerCase();
  if (rawStatus === "paid") return "Paid";
  if (rawStatus === "pending" && method === "cod") return "Pending (Cash on Delivery)";
  if (rawStatus === "pending") return "Pending";
  if (rawStatus === "failed") return "Failed";
  if (rawStatus === "refunded") return "Refunded";
  return rawStatus ? rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1) : "Pending";
};

/**
 * Core Chatico WhatsApp Campaign API caller
 */
export const sendChaticoCampaign = async ({
  phone,
  campaignName,
  templateName,
  variables = [],
  header = null,
  buttons = null,
  accessToken: customAccessToken,
  expire: customExpire,
  authSignature: customAuthSignature,
}) => {
  const apiUrl =
    process.env.CHATICO_API_URL ||
    "https://chatico.in/api/whatsapp/4012597358/v1.0/send-campaign";
  const accessToken =
    customAccessToken || process.env.CHATICO_ACCESS_TOKEN || "V2LQZI6CVPD32T5";
  const expire = Number(customExpire || process.env.CHATICO_EXPIRE) || 2109223553;
  const authSignature =
    customAuthSignature ||
    process.env.CHATICO_AUTH_SIGNATURE ||
    "5bf0552243517dadc37eb9d87dbe1f7a";

  const { countryCode, recipient } = parsePhoneForChatico(phone);

  if (!recipient) {
    throw new Error("Invalid recipient phone number for Chatico WhatsApp");
  }

  const resolvedCampaignName =
    campaignName !== undefined
      ? campaignName
      : process.env.CHATICO_CAMPAIGN_NAME || "otp";
  const resolvedTemplateName =
    templateName !== undefined
      ? templateName
      : process.env.CHATICO_TEMPLATE_NAME || "otp";

  const payload = {
    accessToken,
    expire,
    authSignature,
    campaignName: resolvedCampaignName,
    templateName: resolvedTemplateName,
    recipient,
    scheduleTime: "0",
    webHookId: "null",
    countryCode: countryCode || "971",
    components: {
      ...(header ? { header } : {}),
      body: {
        variables: variables.map((v) => sanitizeTemplateValue(v)),
      },
      ...(buttons ? { buttons } : {}),
    },
  };

  console.log(`📤 [Chatico] Sending WhatsApp template "${payload.templateName}" to +${payload.countryCode} ${payload.recipient}...`);

  try {
    const response = await axios.post(apiUrl, payload, {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      timeout: 15000,
    });

    console.log("✅ [Chatico] WhatsApp response:", response.data);
    return response.data;
  } catch (error) {
    console.error("❌ [Chatico] WhatsApp API Error:", {
      message: error?.message,
      status: error?.response?.status,
      data: error?.response?.data,
    });
    throw error;
  }
};

/**
 * Send WhatsApp OTP via Chatico API
 */
export const sendChaticoOTP = async ({ phone, otp }) => {
  const campaignName = process.env.CHATICO_CAMPAIGN_NAME || "otp";
  const templateName = process.env.CHATICO_TEMPLATE_NAME || "otp";

  return await sendChaticoCampaign({
    phone,
    campaignName,
    templateName,
    variables: [String(otp)],
    buttons: {
      "0": {
        type: "otp",
        value: String(otp),
      },
    },
  });
};

/**
 * Send WhatsApp OTP (Using Chatico API exclusively)
 */
export const sendWhatsappOTP = async ({ phone, otp }) => {
  return await sendChaticoOTP({ phone, otp });
};

/**
 * Generic Template sender (routed entirely through Chatico)
 */
export const sendWhatsAppTemplate = async ({ phone, templateId, templateParams = [] }) => {
  const variables = templateParams.map((p) => p.value || p.name || p);
  return await sendChaticoCampaign({
    phone,
    campaignName: templateId || process.env.CHATICO_CAMPAIGN_NAME || "otp",
    templateName: templateId || process.env.CHATICO_TEMPLATE_NAME || "otp",
    variables,
  });
};

/**
 * Send WhatsApp Order Confirmation via Chatico API
 * Template: orderconfirmationmessage
 * Body variables:
 *   {{1}} Order ID
 *   {{2}} Order Date
 *   {{3}} Total Amount
 *   {{4}} Payment Status
 */
export const sendOrderConfirmation = async (order) => {
  try {
    if (!order || !order._id) {
      console.error("[Chatico] Order confirmation failed: missing order object");
      return false;
    }

    const user = order.user || {};
    const shippingAddress = order.shippingAddress || order.address || {};
    const phone = normalizePhoneNumber(
      user.phone || shippingAddress.phone || order.phone
    );

    if (!phone) {
      console.warn(`[Chatico] Missing phone number for order #${order.orderNumber || order._id}, skipping WhatsApp notification`);
      return false;
    }

    const orderId = order.orderNumber || String(order._id).slice(-8).toUpperCase();
    const orderDate = formatDisplayDate(order.createdAt || new Date());
    const totalAmount = formatCurrency(order.totalAmount || 0);
    const paymentStatus = formatPaymentStatus(order);

    const orderAccessToken =
      process.env.CHATICO_ORDER_ACCESS_TOKEN ||
      process.env.CHATICO_ACCESS_TOKEN ||
      "V2LQZI6CVPD32T5";
    const orderExpire = Number(process.env.CHATICO_ORDER_EXPIRE) || 2111896839;
    const orderAuthSignature =
      process.env.CHATICO_ORDER_AUTH_SIGNATURE ||
      "073bbcfb2e3e9a5a41b71bb1ea32858a";
    const orderCampaign =
      process.env.CHATICO_ORDER_CAMPAIGN_NAME !== undefined
        ? process.env.CHATICO_ORDER_CAMPAIGN_NAME
        : "orderconfirmationmessage";
    const orderTemplate =
      process.env.CHATICO_ORDER_TEMPLATE_NAME || "orderconfirmationmessage";

    const response = await sendChaticoCampaign({
      phone,
      campaignName: orderCampaign,
      templateName: orderTemplate,
      accessToken: orderAccessToken,
      expire: orderExpire,
      authSignature: orderAuthSignature,
      header: {
        format: "TEXT",
      },
      variables: [orderId, orderDate, totalAmount, paymentStatus],
    });

    return response;
  } catch (error) {
    console.error("❌ [Chatico] Order Confirmation WhatsApp Error:", error?.response?.data || error.message);
    return false;
  }
};
