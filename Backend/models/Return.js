import mongoose from "mongoose";

const returnSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    items: [
      {
        productId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },
        variantId: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
        sku: {
          type: String,
          default: "",
        },
        quantity: { type: Number, required: true, min: 1 },
        reason: { type: String, default: "" },
        condition: {
          type: String,
          enum: ["new", "used", "damaged"],
          default: "used",
        },
      },
    ],
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "refunded"],
      default: "pending",
    },
    refundAmount: {
      type: Number,
      default: 0,
    },
    refundMethod: {
      type: String,
      default: "Original Payment Method",
    },
    deliveryStatus: {
      type: String,
      enum: ["Pickup Pending", "In Transit", "Delivered to Warehouse", "Delivered", "N/A"],
      default: "Pickup Pending",
    },
    tracking: {
      type: String,
      default: "",
    },
    carrier: {
      type: String,
      default: "",
    },
    shipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shipment",
      default: null,
      index: true,
    },
    shipmentStatus: {
      type: String,
      default: "",
    },
    type: {
      type: String,
      default: "Return",
    },
    isForce: {
      type: Boolean,
      default: false,
    },
    tag: {
      type: String,
      default: "",
    },
    requestDate: {
      type: Date,
      default: Date.now,
    },
    productName: {
      type: String,
      default: "",
    },
    productImage: {
      type: String,
      default: "",
    },
    images: {
      type: [String],
      default: [],
    },
    dispute: {
      isDisputed: { type: Boolean, default: false },
      reason: { type: String, default: "" },
      details: { type: String, default: "" },
      images: { type: [String], default: [] },
      status: {
        type: String,
        enum: ["none", "pending", "approved", "resolved", "rejected"],
        default: "none",
      },
      createdAt: { type: Date },
    },
    adminNotes: {
      type: String,
      default: "",
    },
    reason: {
      type: String,
      default: "",
    },
    isStockRestored: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

returnSchema.index({ status: 1, createdAt: -1 });
returnSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("Return", returnSchema);