import express from "express";
import {
  checkIn,
  getCourseAttendance,
  getMyStudentAttendance,
} from "../controllers/attendanceController.js";

import { protect } from "../middlewares/authMiddleware.js";
import { isAdmin, isStudent } from "../middlewares/roleMiddleware.js";
import multer from "multer";

const router = express.Router();
const upload = multer();
router.post(
  "/checkin",
  protect,
  isStudent,
  upload.single("livePhoto"),
  checkIn,
);
router.get("/mine-student", protect, isStudent, getMyStudentAttendance);
// router.get("/mine-student", getMyStudentAttendance);

router.get("/course/:courseId", protect, isStudent, getCourseAttendance);
// router.post("/checkin", protect, isStudent, checkIn);

export default router;
