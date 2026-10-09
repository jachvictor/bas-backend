// routes/notification.routes.js
import express from "express";
import { registerPushToken } from "../controllers/notController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/push-token", protect, registerPushToken);

export default router;
