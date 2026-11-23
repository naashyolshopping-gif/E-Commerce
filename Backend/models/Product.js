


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

    attributes: [
      {
        name: { type: String, required: true, trim: true },
        slug: { type: String, trim: true },
        values: [{ type: String, trim: true }],
        isVariant: { type: Boolean, default: true },
      },
    ],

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

    offerPrice: {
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
      min: 0,
    },

    warehouse: {
      type: String,
      default: "",
    },

    purchasedStock: {
      type: Number,
      default: 0,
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
    },

    referralCoupons: [referralCouponSchema],

    reviews: [reviewSchema],
  },
  { timestamps: true }
);

// ── Search Index ──
productSchema.index({ title: "text", description: "text" });

export default mongoose.model("Product", productSchema);