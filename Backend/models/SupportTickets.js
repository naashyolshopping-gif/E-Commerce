import mongoose from "mongoose";

const messageItemSchema = new mongoose.Schema(
  {
    senderRole: {
      type: String,
      enum: ["user", "admin", "Customer", "Admin"],
      default: "user",
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
    },
    senderName: {
      type: String,
      default: "User",
    },
    message: {
      type: String,
      default: "",
    },
    image: {
      type: String,
      default: "",
    },
    attachments: {
      type: [String],
      default: [],
    },
    readByUser: {
      type: Boolean,
      default: false,
    },
    readByAdmin: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subject: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "Low", "Medium", "High"],
      default: "medium",
      set: (v) => (v ? String(v).toLowerCase() : "medium"),
    },
    status: {
      type: String,
      enum: ["open", "in-progress", "closed", "pending", "resolved", "Open", "Pending", "Resolved", "Closed"],
      default: "open",
      set: (v) => (v ? String(v).toLowerCase() : "open"),
    },
    adminReply: [
      {
        message: String,
        image: String,
        adminId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Admin",
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    messages: [messageItemSchema],
    unreadCountUser: {
      type: Number,
      default: 0,
    },
    unreadCountAdmin: {
      type: Number,
      default: 0,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model("SupportTicket", supportTicketSchema);
