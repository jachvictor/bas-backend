// routes/authRoutes.js
import express from "express";
import multer from "multer";
import {
  activateAccount,
  getMe,
  loginUser,
  registerFace,
  requestActivationOTP,
  requestPasswordResetOTP,
  resetPassword,
} from "../controllers/authController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
const upload = multer();

router.post("/request-otp", upload.none(), requestActivationOTP);
router.post("/activate", upload.none(), activateAccount);
router.post("/login", loginUser);
router.get("/me", protect, getMe);
// router.post("/register-face", upload.single("facePhoto"), registerFace);
router.post(
  "/register-face",
  protect,
  upload.array("facePhoto", 5),
  registerFace,
);

// 📩 Request OTP for password reset
router.post(
  "/request-password-reset-otp",
  upload.none(),
  requestPasswordResetOTP,
);

// 🔐 Reset password using OTP
router.post("/reset-password", upload.none(), resetPassword);

export default router;
