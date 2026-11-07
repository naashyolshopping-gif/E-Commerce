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
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },

    totalRevenue: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Vendor", vendorSchema);