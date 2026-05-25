import express from "express";
import {
  createSession,
  startSession,
  endSession,
  getActiveSession,
  getAttendanceSheet,
  getLecturerSessions,
  getStudentSessions,
  deleteSession,
  getSessionById,
  updateSession,
  checkRepAccess,
  generateRepCode,
  redeemRepCode,
  revokeRep,
} from "../controllers/sessionController.js";

import { protect } from "../middlewares/authMiddleware.js";
import {
  isAdmin,
  isLecturer,
  isStudent,
} from "../middlewares/roleMiddleware.js";
import multer from "multer";

const router = express.Router();
const upload = multer();

router.post("/create", protect, isLecturer, createSession);
router.patch("/:id/start", protect, isLecturer, startSession);
router.patch("/:id/end", protect, isLecturer, endSession);
router.get("/lecturer/home", protect, isLecturer, getLecturerSessions);
router.get("/student/home", protect, isStudent, getStudentSessions);
router.get("/:sessionId/sheet", protect, isLecturer, getAttendanceSheet);
router.get("/:sessionId", protect, getSessionById);

router.get("/active/:courseId", protect, getActiveSession);
router.put("/update/:sessionId", protect, isLecturer, updateSession);
router.delete("/:sessionId", protect, isLecturer, deleteSession);
router.post("/:sessionId/rep-code", protect, isLecturer, generateRepCode);
router.post("/:sessionId/redeem-rep-code", protect, isStudent, redeemRepCode);
router.delete("/:sessionId/rep-access", protect, isLecturer, revokeRep);
router.get("/:sessionId/rep-access", protect, checkRepAccess);

export default router;
