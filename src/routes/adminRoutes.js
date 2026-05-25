// routes/adminRoutes.js
import express from "express";
import {
  preRegisterStudent,
  bulkPreRegisterStudents,
  preRegisterLecturer,
  loginAdmin,
  registerAdmin,
  deleteUser,
  getStudents,
  getLeturers,
  getUser,
  assignClassRep,
  blockUser,
  getClassReps,
  removeClassRep,
  unBlockUser,
  updateUser,
  loginClassRep,
} from "../controllers/adminController.js";

import { protect } from "../middlewares/authMiddleware.js";
import { isAdmin } from "../middlewares/roleMiddleware.js";
import multer from "multer";

const router = express.Router();
const upload = multer();

router.post("/pre-register-student", protect, isAdmin, preRegisterStudent);
router.post("/bulk-pre-register", protect, isAdmin, bulkPreRegisterStudents);
router.post("/pre-register-lecturer", protect, isAdmin, preRegisterLecturer);

router.post("/register-admin", upload.none(), registerAdmin);
router.post("/login-admin", upload.none(), loginAdmin);
router.post("/login-class-rep", upload.none(), loginClassRep);

router.get("/students", protect, isAdmin, getStudents);
router.get("/lecturers", protect, isAdmin, getLeturers);

router.get("/user/:id", protect, isAdmin, getUser);

router.delete("/delete-user/:id", protect, isAdmin, deleteUser);
router.get("/assign-rep/:studentId", protect, isAdmin, assignClassRep);
router.get("/remove-rep/:studentId", protect, isAdmin, removeClassRep);
router.get("/block-user/:id", protect, isAdmin, blockUser);
router.get("/unblock-user/:id", protect, isAdmin, unBlockUser);
router.get("/get-reps", protect, isAdmin, getClassReps);
router.patch("/update-user/:id", protect, isAdmin, updateUser);

export default router;
