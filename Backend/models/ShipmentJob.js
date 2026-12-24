import mongoose from "mongoose";

const shipmentJobSchema = new mongoose.Schema(
  {
    jobType: {
      type: String,
      enum: ["book_shipment", "sync_tracking", "reconcile_booking", "book_collection"],
      required: true,
      index: true,
    },
    shipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shipment",
      required: true,
      index: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "processing", "completed", "failed", "dead_letter", "halted_unknown", "cancelled"],
      default: "pending",
      index: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxAttempts: {
      type: Number,
      default: 3,
      min: 1,
    },
    nextRunAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    lockExpiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    workerId: {
      type: String,
      trim: true,
      default: "",
    },
    correlationId: {
      type: String,
      trim: true,
      default: "",
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    lastError: {
      code: { type: String, default: "" },
      message: { type: String, default: "" },
      timestamp: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

shipmentJobSchema.index({ status: 1, nextRunAt: 1 });
shipmentJobSchema.index({ status: 1, lockExpiresAt: 1 });

export default mongoose.model("ShipmentJob", shipmentJobSchema);

