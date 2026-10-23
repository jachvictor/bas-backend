import express from "express";
import {
  assignLecturer,
  createCourse,
  deleteCourse,
  enrollStudent,
  getCourseById,
  getCourses,
  getCoursesForLecturer,
  getCoursesForStudent,
  getCourseStudents,
  getSessionsByCourse,
  unassignLecturer,
  unenrollStudent,
  updateCourse,
} from "../controllers/courseController.js";

import multer from "multer";
import { protect } from "../middlewares/authMiddleware.js";
import { isStudent } from "../middlewares/roleMiddleware.js";

const router = express.Router();
const upload = multer();

router.post("/", protect, createCourse);

router.get("/mine-lecturer", protect, getCoursesForLecturer);
router.get("/mine-student", protect, isStudent, getCoursesForStudent);

router.delete("/:courseId", protect, deleteCourse);

router.post("/:courseId/assign", protect, assignLecturer);
router.delete("/:courseId/unassign", protect, unassignLecturer);

router.post("/:courseId/enroll", protect, enrollStudent);
router.delete("/:courseId/unenroll", protect, unenrollStudent);

router.get("/:courseId/students", protect, getCourseStudents);

router.put("/:courseId", protect, updateCourse);

router.get("/:courseId/sessions", protect, getSessionsByCourse);
router.get("/", protect, getCourses);
router.get("/:courseId", protect, getCourseById);

export default router;
