import express from "express";
import {
  getTimetableByDay,
  saveTimetable,
  clearDaySchedule,
  removeCourseSlot,
} from "../controllers/timetableController.js";

import { protect } from "../middlewares/authMiddleware.js";
import {
  isAdmin,
  isLecturer,
  isStudent,
} from "../middlewares/roleMiddleware.js";
import multer from "multer";

const router = express.Router();
const upload = multer();

// POST: Add or update timetable
router.post("/add", protect, saveTimetable);

// GET: Fetch timetable based on query parameters
// Example: /api/timetable?level=300 Level&semester=FIRST&dayOfWeek=Tuesday
router.get("/view", protect, getTimetableByDay);

// PATCH: Remove a single item from the schedule array
router.patch("/remove-item", removeCourseSlot);

// PATCH: Wipe out the entire schedule array for a day
router.patch("/clear-day", clearDaySchedule);

export default router;
