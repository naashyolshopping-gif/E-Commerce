import asyncHandler from "express-async-handler";
import SupportTicket from "../models/SupportTickets.js";
import {
  notifySupportTicketCreated,
  notifySupportMessage,
  notifySupportTicketUpdated,
} from "../services/realtimeService.js";

// Helper to ensure backward-compatibility for legacy tickets missing messages array
const normalizeTicketMessages = (ticket) => {
  const doc = ticket.toObject ? ticket.toObject() : ticket;
  if (!doc.messages || doc.messages.length === 0) {
    const syntheticMessages = [];
    if (doc.message) {
      syntheticMessages.push({
        _id: doc._id + "_msg_0",
        senderRole: "user",
        senderId: doc.userId?._id || doc.userId,
        senderName: doc.userId?.name || "Customer",
        message: doc.message,
        readByUser: true,
        readByAdmin: true,
        createdAt: doc.createdAt,
      });
    }
    if (Array.isArray(doc.adminReply)) {
      doc.adminReply.forEach((r, idx) => {
        syntheticMessages.push({
          _id: (r._id || doc._id) + `_admin_${idx}`,
          senderRole: "admin",
          senderId: r.adminId,
          senderName: "Support Agent",
          message: r.message,
          readByUser: true,
          readByAdmin: true,
          createdAt: r.createdAt,
        });
      });
    }
    doc.messages = syntheticMessages;
  }
  return doc;
};

// @desc    Create a new support ticket
// @route   POST /api/support-tickets
// @access  Private
export const createSupportTicket = asyncHandler(async (req, res) => {
  const { subject, message, priority, image, attachments } = req.body;

  if (!subject || (!message && !image)) {
    res.status(400);
    throw new Error("Subject and message or image are required");
  }

  const cleanPriority = priority ? String(priority).toLowerCase() : "medium";
  const validPriority = ["low", "medium", "high"].includes(cleanPriority) ? cleanPriority : "medium";
  const img = image || (attachments && attachments[0]) || "";
  const atts = attachments || (img ? [img] : []);

  const initialMessage = {
    senderRole: "user",
    senderId: req.user._id,
    senderName: req.user.name || "Customer",
    message: (message || "").trim(),
    image: img,
    attachments: atts,
    readByUser: true,
    readByAdmin: false,
    createdAt: new Date(),
  };

  const ticket = await SupportTicket.create({
    userId: req.user._id,
    subject: subject.trim(),
    message: (message || "").trim(),
    priority: validPriority,
    status: "open",
    messages: [initialMessage],
    unreadCountAdmin: 1,
    unreadCountUser: 0,
    lastMessageAt: new Date(),
  });

  await ticket.populate("userId", "name email phone avatar");
  const normalized = normalizeTicketMessages(ticket);
  notifySupportTicketCreated(normalized);

  res.status(201).json(normalized);
});

// @desc    Get user's support tickets (with chat history)
// @route   GET /api/support-tickets/my-tickets
// @access  Private
export const getMySupportTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ userId: req.user._id })
    .populate("userId", "name email phone avatar")
    .sort({ lastMessageAt: -1, createdAt: -1 });

  const normalized = tickets.map(normalizeTicketMessages);
  res.json(normalized);
});

// @desc    Add customer message to an existing ticket (chat reply)
// @route   POST /api/support-tickets/:id/messages
// @access  Private
export const addCustomerMessage = asyncHandler(async (req, res) => {
  const { message, image, attachments } = req.body;
  const img = image || (attachments && attachments[0]) || "";
  const atts = attachments || (img ? [img] : []);

  if ((!message || !message.trim()) && !img && atts.length === 0) {
    res.status(400);
    throw new Error("Message text or image is required");
  }

  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    res.status(404);
    throw new Error("Ticket not found");
  }

  // Ensure only the ticket owner can post as customer
  if (ticket.userId.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized to message on this ticket");
  }

  // If messages array was uninitialized on legacy ticket, populate initial message first
  if (!ticket.messages || ticket.messages.length === 0) {
    ticket.messages = [
      {
        senderRole: "user",
        senderId: ticket.userId,
        senderName: req.user.name || "Customer",
        message: ticket.message,
        readByUser: true,
        readByAdmin: true,
        createdAt: ticket.createdAt,
      },
    ];
    if (Array.isArray(ticket.adminReply)) {
      ticket.adminReply.forEach((r) => {
        ticket.messages.push({
          senderRole: "admin",
          senderId: r.adminId,
          senderName: "Support Agent",
          message: r.message,
          image: r.image || "",
          readByUser: true,
          readByAdmin: true,
          createdAt: r.createdAt,
        });
      });
    }
  }

  const newMessage = {
    senderRole: "user",
    senderId: req.user._id,
    senderName: req.user.name || "Customer",
    message: (message || "").trim(),
    image: img,
    attachments: atts,
    readByUser: true,
    readByAdmin: false,
    createdAt: new Date(),
  };

  ticket.messages.push(newMessage);
  ticket.unreadCountAdmin = (ticket.unreadCountAdmin || 0) + 1;
  ticket.lastMessageAt = new Date();

  // If ticket was closed or resolved, reopen it upon new customer inquiry
  if (ticket.status === "closed" || ticket.status === "resolved") {
    ticket.status = "open";
  }

  await ticket.save();
  await ticket.populate("userId", "name email phone avatar");
  const normalized = normalizeTicketMessages(ticket);
  const latestMsg = normalized.messages?.[normalized.messages.length - 1] || newMessage;
  notifySupportMessage(normalized, latestMsg, "user");

  res.status(201).json(normalized);
});

// @desc    Mark user ticket messages as read
// @route   PUT /api/support-tickets/:id/read
// @access  Private
export const markTicketReadByUser = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    res.status(404);
    throw new Error("Ticket not found");
  }

  if (ticket.userId.toString() !== req.user._id.toString()) {
    res.status(403);
    throw new Error("Not authorized");
  }

  ticket.unreadCountUser = 0;
  if (Array.isArray(ticket.messages)) {
    ticket.messages.forEach((m) => {
      m.readByUser = true;
    });
  }

  await ticket.save();
  res.json({ success: true, unreadCount: 0 });
});

// @desc    Mark admin ticket messages as read
// @route   PUT /api/support-tickets/:id/read-admin
// @access  Private/Admin
export const markTicketReadByAdmin = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id).populate("userId", "name email phone avatar");
  if (!ticket) {
    res.status(404);
    throw new Error("Ticket not found");
  }

  ticket.unreadCountAdmin = 0;
  if (Array.isArray(ticket.messages)) {
    ticket.messages.forEach((m) => {
      m.readByAdmin = true;
    });
  }

  await ticket.save();
  const normalized = normalizeTicketMessages(ticket);
  notifySupportTicketUpdated(normalized);
  res.json({ success: true, unreadCountAdmin: 0, ticket: normalized });
});

// @desc    Get total unread support notifications for current user
// @route   GET /api/support-tickets/unread-count
// @access  Private
export const getUserUnreadSupportCount = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ userId: req.user._id });
  let totalUnread = 0;
  let unreadTickets = 0;

  tickets.forEach((t) => {
    const unread = t.unreadCountUser || 0;
    if (unread > 0) {
      totalUnread += unread;
      unreadTickets += 1;
    }
  });

  res.json({ unreadCount: totalUnread, unreadTickets });
});

// @desc    Get all support tickets (Admin only)
// @route   GET /api/support-tickets
// @access  Private/Admin
export const getAllSupportTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({})
    .populate("userId", "name email phone avatar")
    .sort({ lastMessageAt: -1, createdAt: -1 });

  const normalized = tickets.map(normalizeTicketMessages);
  res.json(normalized);
});

// @desc    Reply to a support ticket (Admin only)
// @route   PUT /api/support-tickets/:id/reply
// @access  Private/Admin
export const replySupportTicket = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id).populate("userId", "name email");

  if (!ticket) {
    res.status(404);
    throw new Error("Ticket not found");
  }

  const replyText = req.body.message || "";
  const img = req.body.image || (req.body.attachments && req.body.attachments[0]) || "";
  const atts = req.body.attachments || (img ? [img] : []);

  if (!replyText.trim() && !img && atts.length === 0) {
    res.status(400);
    throw new Error("Reply message or image cannot be empty");
  }

  // If messages array was uninitialized on legacy ticket, populate initial message first
  if (!ticket.messages || ticket.messages.length === 0) {
    ticket.messages = [
      {
        senderRole: "user",
        senderId: ticket.userId?._id || ticket.userId,
        senderName: ticket.userId?.name || "Customer",
        message: ticket.message,
        readByUser: true,
        readByAdmin: true,
        createdAt: ticket.createdAt,
      },
    ];
    if (Array.isArray(ticket.adminReply)) {
      ticket.adminReply.forEach((r) => {
        ticket.messages.push({
          senderRole: "admin",
          senderId: r.adminId,
          senderName: "Support Agent",
          message: r.message,
          image: r.image || "",
          readByUser: true,
          readByAdmin: true,
          createdAt: r.createdAt,
        });
      });
    }
  }

  // Push to legacy adminReply
  ticket.adminReply.push({
    message: replyText.trim(),
    image: img,
    adminId: req.user._id,
    createdAt: new Date(),
  });

  // Push to unified messages
  ticket.messages.push({
    senderRole: "admin",
    senderId: req.user._id,
    senderName: req.user.name || "Support Agent",
    message: replyText.trim(),
    image: img,
    attachments: atts,
    readByUser: false,
    readByAdmin: true,
    createdAt: new Date(),
  });

  ticket.unreadCountUser = (ticket.unreadCountUser || 0) + 1;
  ticket.unreadCountAdmin = 0;
  ticket.lastMessageAt = new Date();

  if (req.body.status) {
    ticket.status = req.body.status;
  } else if (ticket.status === "open") {
    ticket.status = "in-progress";
  }

  await ticket.save();
  await ticket.populate("userId", "name email phone avatar");
  const normalized = normalizeTicketMessages(ticket);
  const latestMsg = normalized.messages?.[normalized.messages.length - 1];
  notifySupportMessage(normalized, latestMsg, "admin");

  res.json(normalized);
});

// @desc    Update support ticket status
// @route   PUT /api/support-tickets/:id/status
// @access  Private/Admin
export const updateTicketStatus = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id).populate("userId", "name email phone avatar");

  if (ticket) {
    const rawStatus = (req.body.status || "").toLowerCase();
    const statusMap = {
      open: "open",
      pending: "pending",
      "in-progress": "in-progress",
      "in progress": "in-progress",
      resolved: "resolved",
      closed: "closed",
    };
    ticket.status = statusMap[rawStatus] || "pending";
    await ticket.save();
    const normalized = normalizeTicketMessages(ticket);
    notifySupportTicketUpdated(normalized);
    res.json(normalized);
  } else {
    res.status(404);
    throw new Error("Ticket not found");
  }
});
