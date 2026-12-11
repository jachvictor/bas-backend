import express from "express";
import {
  checkIn,
  getCourseAttendance,
  getMyLectureAttendance,
  getMyStudentAttendance,
} from "../controllers/attendanceController.js";

import multer from "multer";
import { protect } from "../middlewares/authMiddleware.js";
import { isLecturer, isStudent } from "../middlewares/roleMiddleware.js";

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
router.get("/mine-lecturer", protect, isLecturer, getMyLectureAttendance);
router.get("/course/:courseId", protect, isStudent, getCourseAttendance);

export default router;
