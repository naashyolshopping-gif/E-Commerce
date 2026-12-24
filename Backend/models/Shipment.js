import mongoose from "mongoose";

export const SHIPMENT_STATUSES = [
  "Pending",
  "Booking Processing",
  "Booked",
  "Booking Failed",
  "Booking Unknown",
  "Collection Scheduled",
  "Picked Up",
  "In Transit",
  "Customs Clearance",
  "Out for Delivery",
  "Delivered",
  "Delivery Exception",
  "Cancelled",
  "Returned",
];

export const TERMINAL_SHIPMENT_STATUSES = new Set([
  "Delivered",
  "Cancelled",
  "Returned",
]);

const partyAddressSchema = new mongoose.Schema(
  {
    companyName: { type: String, trim: true, default: "" },
    contactName: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, default: "" },
    addressLine1: { type: String, trim: true, default: "" },
    addressLine2: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    postalCode: { type: String, trim: true, default: "" },
    country: { type: String, trim: true, default: "" },
    countryCode: { type: String, trim: true, uppercase: true, default: "" },
  },
  { _id: false }
);

const packageSchema = new mongoose.Schema(
  {
    weightKg: { type: Number, min: 0, default: 0 },
    lengthCm: { type: Number, min: 0, default: null },
    widthCm: { type: Number, min: 0, default: null },
    heightCm: { type: Number, min: 0, default: null },
    description: { type: String, trim: true, default: "" },
    fragile: { type: Boolean, default: false },
    packageSize: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const customsItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    sku: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    quantity: { type: Number, min: 1, default: 1 },
    unitValue: { type: Number, min: 0, default: 0 },
    totalValue: { type: Number, min: 0, default: 0 },
    hsCode: { type: String, trim: true, default: "" },
    countryOfOrigin: { type: String, trim: true, uppercase: true, default: "" },
    weightKg: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const trackingEventSchema = new mongoose.Schema(
  {
    eventKey: { type: String, required: true, trim: true },
    providerCode: { type: String, trim: true, default: "" },
    providerDescription: { type: String, trim: true, default: "" },
    normalizedStatus: { type: String, enum: SHIPMENT_STATUSES, default: "In Transit" },
    location: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    country: { type: String, trim: true, default: "" },
    eventAt: { type: Date, required: true },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bookingAttemptSchema = new mongoose.Schema(
  {
    attemptNumber: { type: Number, required: true },
    operation: { type: String, trim: true, default: "" },
    correlationId: { type: String, trim: true, default: "" },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    outcome: {
      type: String,
      enum: ["started", "succeeded", "failed", "unknown", "reconciled", "blocked_config", "blocked_validation"],
      default: "started",
    },
    errorCode: { type: String, trim: true, default: "" },
    errorMessage: { type: String, trim: true, default: "" },
    providerReference: { type: String, trim: true, default: "" },
    awbNumber: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const auditEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorName: { type: String, trim: true, default: "System" },
    actorRole: { type: String, trim: true, default: "system" },
    reason: { type: String, trim: true, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: null },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const shipmentSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    shipmentType: {
      type: String,
      enum: ["outbound", "return"],
      default: "outbound",
      index: true,
    },
    returnOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Return",
      default: null,
      index: true,
    },
    orderNumber: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    provider: {
      type: String,
      enum: ["skynet"],
      default: "skynet",
      index: true,
    },
    environment: {
      type: String,
      enum: ["sandbox", "production"],
      default: "sandbox",
    },
    internalReference: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    skynetReference: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },
    awbNumber: {
      type: String,
      trim: true,
      default: "",
    },
    serviceCode: {
      type: String,
      trim: true,
      default: "",
    },
    serviceName: {
      type: String,
      trim: true,
      default: "",
    },
    bookingStatus: {
      type: String,
      enum: ["pending", "processing", "booked", "failed", "unknown", "cancelled"],
      default: "pending",
      index: true,
    },
    shipmentStatus: {
      type: String,
      enum: SHIPMENT_STATUSES,
      default: "Pending",
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isCod: {
      type: Boolean,
      default: false,
    },
    codAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    sender: {
      type: partyAddressSchema,
      default: () => ({}),
    },
    receiver: {
      type: partyAddressSchema,
      default: () => ({}),
    },
    packages: {
      type: [packageSchema],
      default: [],
    },
    packageCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    totalWeightKg: {
      type: Number,
      default: 0,
      min: 0,
    },
    customs: {
      incoterms: { type: String, trim: true, uppercase: true, default: "DAP" },
      currency: { type: String, trim: true, uppercase: true, default: "AED" },
      declaredValue: { type: Number, default: 0, min: 0 },
      declarationStatement: { type: String, trim: true, default: "" },
      commercialInvoiceNumber: { type: String, trim: true, default: "" },
      isValid: { type: Boolean, default: false },
      missingFields: { type: [String], default: [] },
      items: { type: [customsItemSchema], default: [] },
    },
    charges: {
      baseAmount: { type: Number, default: null },
      surcharges: {
        type: [
          {
            code: { type: String, trim: true, default: "" },
            name: { type: String, trim: true, default: "" },
            amount: { type: Number, default: 0 },
          },
        ],
        default: [],
      },
      totalAmount: { type: Number, default: null },
      currency: { type: String, trim: true, uppercase: true, default: "AED" },
    },
    label: {
      storageProvider: { type: String, enum: ["", "r2", "local"], default: "" },
      storageKey: { type: String, trim: true, default: "" },
      url: { type: String, trim: true, default: "" },
      format: { type: String, trim: true, default: "" },
      mimeType: { type: String, trim: true, default: "" },
      generatedAt: { type: Date, default: null },
    },
    collection: {
      status: {
        type: String,
        enum: ["not_requested", "requested", "confirmed", "failed", "cancelled"],
        default: "not_requested",
      },
      referenceNumber: { type: String, trim: true, default: "" },
      address: { type: partyAddressSchema, default: null },
      scheduledDate: { type: String, trim: true, default: "" },
      timeWindow: { type: String, trim: true, default: "" },
      packageCount: { type: Number, default: 1, min: 1 },
      bookedAt: { type: Date, default: null },
      lastError: { type: String, trim: true, default: "" },
    },
    trackingHistory: {
      type: [trackingEventSchema],
      default: [],
    },
    estimatedDeliveryAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    lastTrackedAt: {
      type: Date,
      default: null,
    },
    nextTrackPollAt: {
      type: Date,
      default: null,
      index: true,
    },
    bookingAttempts: {
      type: [bookingAttemptSchema],
      default: [],
    },
    auditLog: {
      type: [auditEntrySchema],
      default: [],
    },
    lastError: {
      code: { type: String, trim: true, default: "" },
      message: { type: String, trim: true, default: "" },
      correlationId: { type: String, trim: true, default: "" },
      soapFault: { type: Boolean, default: false },
      timestamp: { type: Date, default: null },
    },
    cancellation: {
      cancelledAt: { type: Date, default: null },
      cancelledBy: { type: String, trim: true, default: "" },
      reason: { type: String, trim: true, default: "" },
      carrierCancellationStatus: {
        type: String,
        enum: [
          "not_applicable",
          "cancelled_before_booking",
          "cancelled_at_carrier",
          "carrier_notified_email",
          "manual_void_required",
        ],
        default: "not_applicable",
      },
      carrierCancellationResponse: { type: String, trim: true, default: "" },
    },
  },
  { timestamps: true, suppressReservedKeysWarning: true }
);

// Prevent duplicate active outbound shipments for the same order + provider
shipmentSchema.index(
  { order: 1, provider: 1, shipmentType: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true, shipmentType: "outbound" },
    name: "unique_active_outbound_shipment_per_order_provider",
  }
);
// Prevent duplicate active return shipments for the same returnOrder + provider
shipmentSchema.index(
  { returnOrder: 1, provider: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true, shipmentType: "return" },
    name: "unique_active_return_shipment_per_return_provider",
  }
);
shipmentSchema.index({ shipmentStatus: 1, createdAt: -1 });
shipmentSchema.index({ shipmentType: 1, createdAt: -1 });
shipmentSchema.index({ "receiver.countryCode": 1, createdAt: -1 });
shipmentSchema.index({ awbNumber: 1 }, { sparse: true });
shipmentSchema.index({ createdAt: -1 });

export default mongoose.model("Shipment", shipmentSchema);
