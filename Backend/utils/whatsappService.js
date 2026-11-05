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

/**
 * Core Chatico WhatsApp Campaign API caller
 */
export const sendChaticoCampaign = async ({
  phone,
  campaignName,
  templateName,
  variables = [],
  buttons = null,
}) => {
  const apiUrl =
    process.env.CHATICO_API_URL ||
    "https://chatico.in/api/whatsapp/4012597358/v1.0/send-campaign";
  const accessToken = process.env.CHATICO_ACCESS_TOKEN || "V2LQZI6CVPD32T5";
  const expire = Number(process.env.CHATICO_EXPIRE) || 2109223553;
  const authSignature =
    process.env.CHATICO_AUTH_SIGNATURE || "5bf0552243517dadc37eb9d87dbe1f7a";

  const { countryCode, recipient } = parsePhoneForChatico(phone);

  if (!recipient) {
    throw new Error("Invalid recipient phone number for Chatico WhatsApp");
  }

  const payload = {
    accessToken,
    expire,
    authSignature,
    campaignName: campaignName || process.env.CHATICO_CAMPAIGN_NAME || "otp",
    templateName: templateName || process.env.CHATICO_TEMPLATE_NAME || "otp",
    recipient,
    scheduleTime: "0",
    webHookId: "null",
    countryCode: countryCode || "971",
    components: {
      body: {
        variables: variables.map((v) => sanitizeTemplateValue(v)),
      },
      ...(buttons ? { buttons } : {}),
    },
  };

  console.log(`📤 [Chatico] Sending WhatsApp campaign "${payload.campaignName}" to +${payload.countryCode} ${payload.recipient}...`);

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
 */
export const sendOrderConfirmation = async (order) => {
  try {
    if (!order || !order._id) {
      console.error("[Chatico] Order confirmation failed: missing order object");
      return false;
    }

    const user = order.user || {};
    const shippingAddress = order.shippingAddress || order.address || {};
    const customerName = user.name || shippingAddress.fullName || shippingAddress.name || "Customer";
    const phone = normalizePhoneNumber(
      user.phone || shippingAddress.phone || order.phone
    );

    if (!phone) {
      console.warn(`[Chatico] Missing phone number for order #${order.orderNumber || order._id}, skipping WhatsApp notification`);
      return false;
    }

    const orderNum = order.orderNumber || String(order._id).slice(-8).toUpperCase();
    const orderTotal = formatCurrency(order.totalAmount || 0);

    const orderCampaign = process.env.CHATICO_ORDER_CAMPAIGN_NAME;
    const orderTemplate = process.env.CHATICO_ORDER_TEMPLATE_NAME;

    if (!orderCampaign || !orderTemplate) {
      console.log(`ℹ️ [Chatico] Order #${orderNum} confirmed for ${customerName} (${phone}) - Total: ${orderTotal}. (Configure CHATICO_ORDER_CAMPAIGN_NAME in .env to dispatch live template)`);
      return true;
    }

    const response = await sendChaticoCampaign({
      phone,
      campaignName: orderCampaign,
      templateName: orderTemplate,
      variables: [customerName, orderNum, orderTotal],
    });

    return response;
  } catch (error) {
    console.error("❌ [Chatico] Order Confirmation WhatsApp Error:", error?.response?.data || error.message);
    return false;
  }
};
