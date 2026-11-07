import mongoose from "mongoose";

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      unique: true,
      required: true,
    },

    items: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
        },
        variantId: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
        sku: {
          type: String,
          required: true,
        },
        quantity: {
          type: Number,
          default: 1,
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
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model("Cart", cartSchema);
