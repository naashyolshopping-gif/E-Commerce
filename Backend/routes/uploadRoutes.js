import express from "express";
import multer from "multer";
import { uploadImage, serveFile, servePrivateFile } from "../controllers/uploadController.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit (5MB enforced for images in controller)
});

const router = express.Router();

router.post("/", upload.single("image"), uploadImage);
// Public CDN-cacheable media route (https://media.naashyol.com/api/upload/file/:filename)
router.get("/file/:filename", serveFile);
// Dedicated private document route (strictly excluded from CDN caching)
router.get("/private/:filename", servePrivateFile);

export default router;
