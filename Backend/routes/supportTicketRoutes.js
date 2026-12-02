import express from "express";
import {
  createSupportTicket,
  getMySupportTickets,
  addCustomerMessage,
  markTicketReadByUser,
  markTicketReadByAdmin,
  getUserUnreadSupportCount,
  getAllSupportTickets,
  replySupportTicket,
  updateTicketStatus,
} from "../controllers/supportTicketController.js";
import { protect, authorize } from "../middlewares/authMiddleware.js";

const router = express.Router();

// User / Customer protected routes
router.post("/", protect, createSupportTicket);
router.get("/my-tickets", protect, getMySupportTickets);
router.get("/unread-count", protect, getUserUnreadSupportCount);
router.post("/:id/messages", protect, addCustomerMessage);
router.put("/:id/read", protect, markTicketReadByUser);

// Admin routes
router.get("/", protect, authorize("admin"), getAllSupportTickets);
router.put("/:id/reply", protect, authorize("admin"), replySupportTicket);
router.put("/:id/status", protect, authorize("admin"), updateTicketStatus);
router.put("/:id/read-admin", protect, authorize("admin"), markTicketReadByAdmin);

export default router;
