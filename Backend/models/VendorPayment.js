import mongoose from "mongoose";

const vendorPaymentSchema = new mongoose.Schema(
  {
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
    },
    notes: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["Paid", "Pending", "Partially Paid", "Cancelled"],
      default: "Paid",
    },
  },
  { timestamps: true }
);

export default mongoose.model("VendorPayment", vendorPaymentSchema);
