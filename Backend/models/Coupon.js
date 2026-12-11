import mongoose from "mongoose";

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      uppercase: true,
      index: true,
    },

    discountType: {
      type: String,
      enum: ["percentage", "flat"],
      default: "percentage",
    },

    discountValue: {
      type: Number,
      required: true,
    },

    type: {
      type: String,
      default: "Promotional",
    },

    applicableType: {
      type: String,
      enum: ["all", "products", "category", "subcategory"],
      default: "all",
    },

    applicableProducts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
      },
    ],

    applicableCategory: String,
    applicableSubcategory: String,

    earnedBy: String,
    details: String,

    expiryDate: Date,

    usageLimit: Number,

    maxUsesPerUser: {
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

    usedCount: {
      type: Number,
      default: 0,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

couponSchema.index({ isActive: 1, expiryDate: 1 });

export default mongoose.model("Coupon", couponSchema);