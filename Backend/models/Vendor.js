import mongoose from "mongoose";

const vendorSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      unique: true,
      sparse: true,
    },

    storeName: {
      type: String,
      required: true,
      index: true,
    },

    description: {
      type: String,
      default: "",
    },

    // ✅ NEW FIELDS ADDED
    phone: {
      type: String,
      default: "",
    },

    email: {
      type: String,
      default: "",
    },

    address: {
      type: String,
      default: "",
    },

    ownerName: {
      type: String,
      default: "",
    },

    license: {
      type: String,
      default: "",
    },

    taxId: {
      type: String,
      default: "",
    },

    paymentMethod: {
      type: String,
      default: "Bank Transfer",
    },

    bankAccount: {
      type: String,
      default: "",
    },

    approvalStatus: {
      type: String,
      enum: ["pending", "approved", "rejected", "suspended"],
      default: "pending",
      index: true,
    },

    documents: [
      {
        name: { type: String, required: true },
        category: { type: String, default: "Other" },
        type: { type: String, default: "FILE" },
        size: { type: String, default: "" },
        url: { type: String, required: true },
        date: { type: String, default: "" },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],

    totalRevenue: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Vendor", vendorSchema);