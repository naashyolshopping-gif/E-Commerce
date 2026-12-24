import mongoose from "mongoose";
import crypto from "crypto";

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    items: [
      {
        productId: mongoose.Schema.Types.ObjectId,
        variantId: mongoose.Schema.Types.ObjectId,
        sku: String,
        title: String,
        image: String,
        price: Number,
        quantity: Number,
        deliveryCharge: { type: Number, default: 0 },
        vendorId: mongoose.Schema.Types.ObjectId,
        productReferrer: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          default: null,
        },
        productReferralCode: {
          type: String,
          default: null,
        },
        attributes: [
          {
            name: String,
            value: String,
          }
        ],
        deliveryMeta: {
          weight: { type: Number, default: null },
          weightUnit: { type: String, default: "kg" },
          dimensions: {
            length: { type: Number, default: null },
            width: { type: Number, default: null },
            height: { type: Number, default: null },
            unit: { type: String, default: "cm" },
          },
          fragile: { type: Boolean, default: false },
          packageSize: { type: String, default: "" },
          hsCode: { type: String, default: "" },
          countryOfOrigin: { type: String, default: "" },
        },
      },
    ],

    deliveryDetails: {
      totalWeightKg: { type: Number, default: 0 },
      hasFragileItems: { type: Boolean, default: false },
      packageSizes: { type: [String], default: [] },
    },

    totalAmount: {
      type: Number,
      required: true,
    },

    taxRate: {
      type: Number,
      default: 0,
    },

    taxAmount: {
      type: Number,
      default: 0,
    },

    deliveryCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    shippingCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    actualShippingCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    shippingCustomerPercentage: {
      type: Number,
      default: 100,
      min: 0,
      max: 100,
    },

    shippingSubsidyAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    codFee: {
      type: Number,
      default: 0,
      min: 0,
    },

    paymentMethod: String,

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      index: true,
    },

    orderStatus: {
      type: String,
      enum: [
        "pending",
        "processing",
        "confirmed",
        "picked_up",
        "in_transit",
        "shipped",
        "out_for_delivery",
        "out for delivery",
        "delivered",
        "failed",
        "cancelled",
        "return_requested",
        "returned",
        "refunded",
        "replaced",
        "exchange",
      ],
      default: "pending",
      index: true,
    },

    returnStatus: {
      type: String,
      default: "none",
      index: true,
    },

    isForceReturn: {
      type: Boolean,
      default: false,
      index: true,
    },

    forceReturnType: {
      type: String,
      default: "",
    },

    forceReturnReason: {
      type: String,
      default: "",
    },

    forceReturnAdminNotes: {
      type: String,
      default: "",
    },

    forceReturnDate: {
      type: Date,
    },

    forceReturnInitiatedBy: {
      type: String,
      default: "Administrator",
    },

    returnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Return",
      default: null,
    },

    cancellationReason: {
      type: String,
      default: "",
    },

    cancelledAt: Date,

    cancelledBy: {
      type: String,
      default: "",
    },

    address: {
      fullName: String,
      phone: String,
      street: String,
      city: String,
      state: String,
      pincode: String,
      country: { type: String, default: "" },
      countryCode: { type: String, default: "" },
    },

    orderNumber: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },

    invoiceNumber: {
      type: String,
      index: true,
    },

    carrier: { type: String, default: "" },
    trackingNumber: { type: String, default: "" },
    estimatedDelivery: { type: Date },
    shipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shipment",
      default: null,
      index: true,
    },
    shipmentStatus: { type: String, default: "" },

    paymentId: String,

    couponCode: String,
    couponDiscount: { type: Number, default: 0 },
    productReferralDiscount: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    referralDiscount: { type: Number, default: 0 },
    pointsUsed: { type: Number, default: 0 },
    pointsRefunded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

orderSchema.pre("save", function (next) {
  if (!this.orderNumber) {
    const hex = crypto.randomBytes(3).toString("hex").toUpperCase();
    this.orderNumber = `ORD-${hex}`;
  }
  if (!this.invoiceNumber) {
    const hex = this.orderNumber ? this.orderNumber.replace("ORD-", "") : crypto.randomBytes(3).toString("hex").toUpperCase();
    this.invoiceNumber = `INV-${hex}`;
  }
  next();
});

orderSchema.index({ createdAt: -1 });
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ "items.productId": 1 });

export default mongoose.model("Order", orderSchema);