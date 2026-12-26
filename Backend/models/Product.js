


import mongoose from "mongoose";

// ── Review Schema ──
const reviewSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: true,
  },
  comment: String,
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// ── Variant Schema ──
const variantSchema = new mongoose.Schema({
  sku: {
    type: String,
    required: true,
    trim: true,
  },
  attributes: [
    {
      name: { type: String, required: true, trim: true },
      value: { type: String, required: true, trim: true },
    },
  ],
  combinationKey: {
    type: String,
    trim: true,
  },
  sellingPrice: {
    type: Number,
    required: true,
  },
  compareAtPrice: {
    type: Number,
    default: null,
  },
  currentVendor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Vendor",
  },
  currentStock: {
    type: Number,
    default: 0,
    min: 0,
  },
  currentVendorPrice: Number,
  weight: Number,
  image: String,
  images: {
    type: [String],
    default: [],
  },
  warehouse: {
    type: String,
    default: "",
  },
  barcode: String,
  isActive: {
    type: Boolean,
    default: true,
  },
}, { timestamps: true });

// ── Referral Coupon Schema ──
const referralCouponSchema = new mongoose.Schema({
  code: String,
  referrer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  referrerCode: String,
  email: String,
  discountType: {
    type: String,
    enum: ["flat", "percentage"],
    default: "flat",
  },
  discountPrefix: String,
  discountValue: Number,
  rewardType: String,
  rewardValue: Number,
  used: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 1,
  },
  usageLimit: Number,
  perCustomerLimit: {
    type: Number,
    default: 1,
  },
  usedBy: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      count: {
        type: Number,
        default: 0,
      },
    },
  ],
  expiry: Date,
  status: {
    type: String,
    enum: ["Active", "Expired", "Used"],
    default: "Active",
  },
});

// ── Attribute Value Schema (Supports Swatch, Image, Color Code, Display Order) ──
const attributeValueSchema = new mongoose.Schema(
  {
    id: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
    value: { type: String, required: true, trim: true },
    label: { type: String, trim: true },
    image: { type: String, default: "" },
    colorCode: { type: String, default: "" },
    secondaryColorCode: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
    displayOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

// ── Attribute Configuration Schema (Supports Flipkart-style Display Types) ──
const attributeConfigSchema = new mongoose.Schema(
  {
    id: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
    name: { type: String, required: true, trim: true },
    label: { type: String, trim: true },
    slug: { type: String, trim: true },
    displayType: {
      type: String,
      enum: [
        "image-swatch",
        "color-swatch",
        "button",
        "price-card",
        "dropdown",
        "thumbnail",
        "text-label",
        "image-text-card",
      ],
      default: "button",
    },
    displayOrder: { type: Number, default: 0 },
    required: { type: Boolean, default: true },
    controlsGallery: { type: Boolean, default: false },
    isFilterable: { type: Boolean, default: true },
    isVariant: { type: Boolean, default: true },
    values: { type: mongoose.Schema.Types.Mixed, default: [] },
    rawValues: [{ type: String, trim: true }],
  },
  { _id: false }
);

// ── Product Schema ──
const productSchema = new mongoose.Schema(
  {
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      index: true,
    },

    brand: {
      type: String,
      required: true,
      index: true,
    },

    description: String,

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

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },

    subCategory: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },

    images: [String],

    hasVariants: {
      type: Boolean,
      default: false,
      index: true,
    },

    attributes: [attributeConfigSchema],

    variants: [variantSchema],

    seo: {
      title: String,
      description: String,
      slug: {
        type: String,
        unique: true,
        sparse: true,
      },
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    featured: {
      type: Boolean,
      default: false,
      index: true,
    },

    originalPrice: {
      type: Number,
      default: null,
      min: 0,
    },

    offerPrice: {
      type: Number,
      default: null,
    },

    // Separate vendor purchase price (never tied to customer selling price)
    purchasePrice: {
      type: Number,
      default: null,
      min: 0,
    },

    paidAmount: {
      type: Number,
      default: 0,
    },

    deliveryCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Shipping & Delivery Logistics Metadata
    weight: {
      type: Number,
      default: null,
      min: 0,
    },

    weightUnit: {
      type: String,
      enum: ["kg", "g", "lb", "oz"],
      default: "kg",
    },

    dimensions: {
      length: { type: Number, default: null, min: 0 },
      width: { type: Number, default: null, min: 0 },
      height: { type: Number, default: null, min: 0 },
      unit: { type: String, enum: ["cm", "in", "mm", "m"], default: "cm" },
    },

    fragile: {
      type: Boolean,
      default: false,
    },

    packageSize: {
      type: String,
      trim: true,
      default: "",
    },

    // International Customs Metadata (never fabricated; set explicitly per product)
    hsCode: {
      type: String,
      trim: true,
      default: "",
    },

    countryOfOrigin: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    warehouse: {
      type: String,
      default: "",
    },

    purchasedStock: {
      type: Number,
      default: 0,
    },

    // Persisted aggregate stock across active variants (always synchronized with variants[].currentStock & Inventory.currentStock)
    stock: {
      type: Number,
      default: 0,
      min: 0,
    },

    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
      index: true,
    },

    paymentMethod: {
      type: String,
      default: "Bank Transfer",
    },

    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Inventory",
      default: null,
      index: true,
    },

    referralCoupons: [referralCouponSchema],

    productReferral: {
      enabled: {
        type: Boolean,
        default: false,
      },
      customerDiscountType: {
        type: String,
        default: "Percentage (%)",
      },
      customerDiscountValue: {
        type: Number,
        default: 0,
      },
      referrerRewardType: {
        type: String,
        default: "Percentage (%)",
      },
      referrerRewardValue: {
        type: Number,
        default: 5,
      },
    },

    reviews: [reviewSchema],
  },
  { timestamps: true }
);

// ── Search & Query Performance Indexes ──
productSchema.index({ title: "text", description: "text", brand: "text" });
productSchema.index({ slug: 1 }, { sparse: true });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ category: 1, isActive: 1, createdAt: -1 });
productSchema.index({ brand: 1, isActive: 1, createdAt: -1 });
productSchema.index({ featured: 1, isActive: 1, createdAt: -1 });
productSchema.index({ isActive: 1, offerPrice: 1 });
productSchema.index({ "variants.sku": 1 });

export default mongoose.model("Product", productSchema);