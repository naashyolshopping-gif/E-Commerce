import mongoose from "mongoose";
import crypto from "crypto";

const movementSchema = new mongoose.Schema({
  movementId: {
    type: String,
    default: () => `MOV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
  },
  type: {
    type: String,
    enum: ["in", "out"],
    required: true,
  },
  movementCategory: {
    type: String,
    default: "manual_adjustment",
    trim: true,
  },
  units: {
    type: Number,
    required: true,
  },
  previousQuantity: {
    type: Number,
    default: null,
  },
  newQuantity: {
    type: Number,
    default: null,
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
  warehouse: {
    type: String,
    default: "",
    trim: true,
  },
  referenceId: {
    type: String,
    default: "",
    trim: true,
  },
  reason: {
    type: String,
    default: "Manual adjustment",
  },
  notes: {
    type: String,
    default: "",
  },
  paymentAmount: {
    type: Number,
    default: 0,
  },
  paymentMethod: {
    type: String,
    default: "",
  },
  adminUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  idempotencyKey: {
    type: String,
    default: "",
  },
  by: {
    type: String,
    default: "Admin User",
  },
  date: {
    type: Date,
    default: Date.now,
  },
});

const inventorySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    brand: {
      type: String,
      default: "Generic",
      trim: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
    },
    categoryName: {
      type: String,
      default: "General",
      trim: true,
    },
    categoryCode: {
      type: String,
      default: "",
      trim: true,
    },
    subCategory: {
      type: String,
      default: "",
      trim: true,
    },
    subCategoryCode: {
      type: String,
      default: "",
      trim: true,
    },
    warehouse: {
      type: String,
      default: "Central Hub - Mumbai",
      trim: true,
    },
    currentStock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    reorderPoint: {
      type: Number,
      default: 10,
    },
    maxCapacity: {
      type: Number,
      default: 100,
    },
    purchasedStock: {
      type: Number,
      default: 0,
    },
    receivedStock: {
      type: Number,
      default: 0,
    },
    reservedStock: {
      type: Number,
      default: 0,
      min: 0,
    },
    soldStock: {
      type: Number,
      default: 0,
      min: 0,
    },
    returnedStock: {
      type: Number,
      default: 0,
      min: 0,
    },
    damagedStock: {
      type: Number,
      default: 0,
      min: 0,
    },
    adjustedStock: {
      type: Number,
      default: 0,
    },
    price: {
      type: Number,
      default: 0,
    },
    purchaseCost: {
      type: Number,
      default: null,
    },
    paidAmount: {
      type: Number,
      default: 0,
    },
    deliveryCharge: {
      type: Number,
      default: 0,
    },
    description: {
      type: String,
      default: "",
    },
    specifications: [
      {
        key: String,
        value: String,
      },
    ],
    faqs: [
      {
        question: String,
        answer: String,
      },
    ],
    images: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["in_stock", "low_stock", "out_of_stock"],
      default: "in_stock",
      index: true,
    },
    isAddedToProducts: {
      type: Boolean,
      default: false,
      index: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
      index: true,
    },
    movements: [movementSchema],
  },
  { timestamps: true }
);

inventorySchema.index({ vendor: 1, createdAt: -1 });
inventorySchema.index({ warehouse: 1, status: 1 });

export default mongoose.model("Inventory", inventorySchema);
