import mongoose from "mongoose";

const pageSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    content: { type: String, default: "" },
    status: { type: String, enum: ["Published", "Draft"], default: "Published" },
    metaTitle: { type: String, default: "" },
    metaDescription: { type: String, default: "" },
    // Editable highlight banner (e.g. Shipping Info top orange banner)
    showBanner: { type: Boolean, default: true },
    bannerTitle: { type: String, default: "" },
    bannerSubtitle: { type: String, default: "" },
    // Editable notice callout box (e.g. Terms & Conditions Important Notice)
    showNotice: { type: Boolean, default: true },
    noticeTitle: { type: String, default: "" },
    noticeContent: { type: String, default: "" },
    // Editable page-specific FAQs (e.g. Returns & Refunds FAQ section)
    showFaqs: { type: Boolean, default: true },
    faqs: [
      {
        question: { type: String, default: "" },
        answer: { type: String, default: "" },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model("Page", pageSchema);
