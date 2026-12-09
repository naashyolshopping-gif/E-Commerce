import mongoose from "mongoose";
import crypto from "crypto";

const paymentAllocationSchema = new mongoose.Schema(
  {
    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorPurchaseHistory",
      default: null,
    },
    inventoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Inventory",
      default: null,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },
    productName: {
      type: String,
      default: "",
      trim: true,
    },
    sku: {
      type: String,
      default: "",
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const vendorPaymentSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      unique: true,
      sparse: true,
      default: () => `VTX-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      index: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Inventory",
      default: null,
    },
    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorPurchaseHistory",
      default: null,
    },
    productName: {
      type: String,
      default: "",
    },
    sku: {
      type: String,
      default: "",
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "AED",
      trim: true,
    },
    paymentDate: {
      type: Date,
      default: Date.now,
    },
    paymentMethod: {
      type: String,
      enum: ["Bank Transfer", "In Hand", "Cash & Cheques", "Credit", "Card", "Cheque", "Other"],
      default: "Bank Transfer",
    },
    referenceNumber: {
      type: String,
      default: "",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["Paid", "Pending", "Partially Paid", "Cancelled", "Reversed", "Failed"],
      default: "Paid",
      index: true,
    },
    allocations: {
      type: [paymentAllocationSchema],
      default: [],
    },
    unallocatedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    adminUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    recordedBy: {
      type: String,
      default: "Admin User",
      trim: true,
    },
    // Non-destructive reversal audit fields
    isReversal: {
      type: Boolean,
      default: false,
    },
    reversedPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorPayment",
      default: null,
    },
    reversedAt: {
      type: Date,
      default: null,
    },
    reversalReason: {
      type: String,
      default: "",
      trim: true,
    },
    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
    },
  },
  { timestamps: true }
);

vendorPaymentSchema.index({ vendor: 1, paymentDate: -1, createdAt: -1 });

export default mongoose.model("VendorPayment", vendorPaymentSchema);
