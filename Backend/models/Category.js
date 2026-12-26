import mongoose from "mongoose";

const subCategorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  slug: {
    type: String,
    required: true,
    trim: true,
  },
  code: {
    type: String,
    trim: true,
    default: "",
  },
  description: {
    type: String,
    default: "",
  },
  image: String,
  posterImage: {
    type: String,
    default: "",
  },
  posterTitle: {
    type: String,
    trim: true,
    default: "",
  },
  posterTitlePosition: {
    type: String,
    enum: [
      "top-left",
      "top-center",
      "top-right",
      "middle-left",
      "center",
      "middle-right",
      "bottom-left",
      "bottom-center",
      "bottom-right",
    ],
    default: "bottom-left",
  },
  icon: {
    type: String,
    default: "📁",
  },
  isActive: {
    type: Boolean,
    default: true,
  },
});

const attributeDefinitionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  slug: {
    type: String,
    required: true,
    trim: true,
  },
  inputType: {
    type: String,
    enum: ["select", "text", "number", "boolean"],
    default: "select",
  },
  values: [
    {
      type: String,
      trim: true,
    },
  ],
  required: {
    type: Boolean,
    default: false,
  },
  isVariant: {
    type: Boolean,
    default: true,
  },
  order: {
    type: Number,
    default: 0,
  },
});

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    code: {
      type: String,
      trim: true,
      default: "",
    },

    description: {
      type: String,
      default: "",
    },

    icon: {
      type: String,
      default: "📦",
    },

    image: String,

    posterImage: {
      type: String,
      default: "",
    },

    posterTitle: {
      type: String,
      trim: true,
      default: "",
    },

    posterTitlePosition: {
      type: String,
      enum: [
        "top-left",
        "top-center",
        "top-right",
        "middle-left",
        "center",
        "middle-right",
        "bottom-left",
        "bottom-center",
        "bottom-right",
      ],
      default: "bottom-left",
    },

    subCategories: [subCategorySchema],

    attributes: [attributeDefinitionSchema],

    parentCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    order: {
      type: Number,
      default: 0,
      index: true,
    },
  },
  { timestamps: true }
);

categorySchema.index({ isActive: 1, order: 1 });
categorySchema.index({ parentCategory: 1, isActive: 1 });

export default mongoose.model("Category", categorySchema);