import express from "express";
import {
  createCourse,
  getCoursesForLecturer,
  getCoursesForStudent,
  assignLecturer,
  deleteCourse,
  getCourseStudents,
  unassignLecturer,
  updateCourse,
  getSessionsByCourse,
} from "../controllers/courseController.js";

import { protect } from "../middlewares/authMiddleware.js";
import {
  isAdmin,
  isLecturer,
  isStudent,
} from "../middlewares/roleMiddleware.js";
import multer from "multer";

const router = express.Router();
const upload = multer();

router.post("/", protect, isLecturer, createCourse);
router.get("/mine-lecturer", protect, isLecturer, getCoursesForLecturer);
router.get("/mine-student", protect, isStudent, getCoursesForStudent);
router.delete("/:courseId", protect, isLecturer, deleteCourse);
router.get("/:courseId/assign", protect, isLecturer, assignLecturer);
router.get("/:courseId/unassign", protect, isLecturer, unassignLecturer);
router.get("/:courseId/students", protect, isLecturer, getCourseStudents);
router.put("/:courseId", protect, isLecturer, updateCourse);
router.get("/:courseId/sessions", protect, isLecturer, getSessionsByCourse);

// getStudents: (courseId: string) =>
//     request(`/courses/${courseId}/students`, { method: 'GET' }),

export default router;
