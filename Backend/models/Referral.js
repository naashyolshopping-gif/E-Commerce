import mongoose from "mongoose";

const referralSchema = new mongoose.Schema(
  {
    referrer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    referredUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    type: {
      type: String,
      enum: ["general", "product"],
      default: "general",
      index: true,
    },

    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },

    productTitle: {
      type: String,
      default: "",
    },

    sku: {
      type: String,
      default: "",
    },

    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },

    rewardGranted: {
      type: Boolean,
      default: false,
    },

    orderRewardGranted: {
      type: Boolean,
      default: false,
    },

    rewardAmount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

referralSchema.index({ referrer: 1, type: 1 });
referralSchema.index({ orderId: 1, productId: 1, referrer: 1 });

const Referral = mongoose.model("Referral", referralSchema);

/**
 * Drops any legacy unique index on `referredUser` so a buyer can be
 * linked via a general/website referral AND generate unlimited product
 * referrals (including referring the same product multiple times).
 */
export const ensureReferralIndexes = async () => {
  try {
    const indexes = await Referral.collection.indexes();
    for (const idx of indexes) {
      if (
        idx.unique &&
        idx.key &&
        Object.keys(idx.key).length === 1 &&
        idx.key.referredUser === 1
      ) {
        await Referral.collection.dropIndex(idx.name);
        console.log(`✅ Dropped legacy unique index '${idx.name}' on referrals collection`);
      }
    }
    await Referral.collection.createIndex({ referredUser: 1 }, { background: true });
    await Referral.collection.createIndex({ referrer: 1, type: 1 }, { background: true });
    await Referral.collection.createIndex({ orderId: 1, productId: 1, referrer: 1 }, { background: true });
  } catch (err) {
    if (err?.codeName !== "NamespaceNotFound") {
      console.warn("Referral index sync notice:", err.message);
    }
  }
};

export default Referral;
