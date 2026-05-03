// routes/authRoutes.js
import express from "express";
import {
  requestActivationOTP,
  activateAccount,
  loginUser,
  getMe,
  registerFace,
} from "../controllers/authController.js";
import { protect } from "../middlewares/authMiddleware.js";
import multer from "multer";

const router = express.Router();
const upload = multer();

router.post("/request-otp", upload.none(), requestActivationOTP);
router.post("/activate", upload.none(), activateAccount);
router.post("/login", loginUser);
router.get("/me", protect, getMe);
router.post("/register-face", upload.single("facePhoto"), registerFace);

export default router;
