import mongoose from "mongoose";
import crypto from "crypto";

const purchaseLineItemSchema = new mongoose.Schema(
  {
    lineItemId: {
      type: String,
      default: () => `PLI-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    sku: {
      type: String,
      default: "",
      trim: true,
    },
    attributes: [
      {
        name: { type: String, trim: true },
        value: { type: String, trim: true },
      },
    ],
    purchasedQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    receivedQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    unitCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    subtotal: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const purchaseReceiptSchema = new mongoose.Schema(
  {
    receiptId: {
      type: String,
      default: () => `RCV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    warehouse: {
      type: String,
      default: "",
      trim: true,
    },
    receivedAt: {
      type: Date,
      default: Date.now,
    },
    receivedBy: {
      type: String,
      default: "Admin User",
      trim: true,
    },
    adminUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { _id: false }
);

/**
 * Immutable audit record of vendor product purchases and supplier shipment stock additions.
 * Created ONLY when:
 *  1. A product is purchased from the Vendor page (`source: "vendor_purchase"`)
 *  2. Stock is added via Inventory Adjust with reason "Supplier shipment" (`source: "inventory_adjust"`)
 *
 * Supports separate tracking of `purchasedQuantity` vs `receivedQuantity` (including partial deliveries)
 * and non-destructive cancellation (`purchaseStatus: "cancelled"`).
 * By design, records cannot be arbitrarily edited or deleted.
 */
const vendorPurchaseHistorySchema = new mongoose.Schema(
  {
    purchaseId: {
      type: String,
      unique: true,
      sparse: true,
      default: () => `PO-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      index: true,
    },
    referenceNumber: {
      type: String,
      unique: true,
      sparse: true,
      default: () => `REF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    vendorName: {
      type: String,
      default: "",
      trim: true,
    },
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Inventory",
      default: null,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      default: "",
      trim: true,
    },
    parentSku: {
      type: String,
      default: "",
      trim: true,
    },
    lineItems: {
      type: [purchaseLineItemSchema],
      default: [],
    },
    warehouse: {
      type: String,
      default: "",
      trim: true,
    },
    // `quantity` mirrors `purchasedQuantity` for backward compatibility
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    purchasedQuantity: {
      type: Number,
      default: function () {
        return this.quantity;
      },
      min: 1,
    },
    receivedQuantity: {
      type: Number,
      default: function () {
        return this.quantity;
      },
      min: 0,
    },
    receipts: {
      type: [purchaseReceiptSchema],
      default: [],
    },
    unitPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    currency: {
      type: String,
      default: "AED",
      trim: true,
    },
    paymentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentMethod: {
      type: String,
      default: "Bank Transfer",
      trim: true,
    },
    purchaseStatus: {
      type: String,
      enum: ["ordered", "partially_received", "received", "cancelled"],
      default: "received",
      index: true,
    },
    source: {
      type: String,
      enum: ["vendor_purchase", "inventory_adjust", "inventory_create"],
      required: true,
    },
    reason: {
      type: String,
      default: "Supplier shipment",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    recordedBy: {
      type: String,
      default: "Admin User",
      trim: true,
    },
    adminUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    purchaseDate: {
      type: Date,
      default: Date.now,
    },
    // Non-destructive cancellation fields
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: "",
      trim: true,
    },
    cancelledBy: {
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

vendorPurchaseHistorySchema.index({ vendor: 1, purchaseDate: -1, createdAt: -1 });

export default mongoose.model("VendorPurchaseHistory", vendorPurchaseHistorySchema);
