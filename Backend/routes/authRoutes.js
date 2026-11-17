import express from "express";
import { register, login, getMe, updateMe, deleteMe, verify2FA, exportMyData } from "../controllers/authController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.post("/register", register);
router.post("/login", login);
router.post("/verify-2fa", verify2FA);
router.get("/me", protect, getMe);
router.put("/me", protect, updateMe);
router.delete("/me", protect, deleteMe);
router.get("/export-data", protect, exportMyData);

export default router;
