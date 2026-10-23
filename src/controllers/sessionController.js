import bcrypt from "bcryptjs";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { io } from "../../server.js"; // ← add this
import Attendance from "../models/attendance.js";
import Course from "../models/course.js";
import Session from "../models/session.js";
import User from "../models/user.js";
import Venue from "../models/venue.js";
import { routes } from "../utils/notificationRoutes.js";
import { notifyUsers } from "../utils/notifyUsers.js";

// ── LECTURER ROUTES ────────────────────────────────────────────────

export const createSession = async (req, res) => {
  console.log("session body", req.body);
  const { courseId, rssiThreshold, topic, startTime, endTime, venueId } =
    req.body;

  const course = await Course.findById(courseId);
  const venue = await Venue.findById(venueId);

  if (!course)
    return res
      .status(404)
      .json({ message: "Course not found", success: false, status: "error" });

  if (!course.lecturers.map(String).includes(String(req.user._id))) {
    return res.status(403).json({
      message: "You are not a lecturer for this course",
      success: false,
      status: "error",
    });
  }

  const session = await Session.create({
    course: courseId,
    venue: venueId || null,
    topic,
    lecturer: req.user._id,
    bleUuid: uuidv4(),
    status: "waiting",
    rssiThreshold: rssiThreshold || -70,
    startTime,
    endTime,
  });

  await session.populate("course", "courseCode courseName level");

  // 🔴 notify all connected clients
  io.emit("new_session", session);
  const sessionLabel = `${session.topic} - ${course.courseCode}`;
  const studentIds = [...course.students];
  const lecturerIds = [...course.lecturers];

  notifyUsers(
    studentIds,
    "New session created",
    `${sessionLabel} has been created. Check your course sessions.`,
    routes.student.session(session._id),
  );

  res.status(201).json({
    message: "Session created",
    success: true,
    status: "success",
    data: session,
  });
};

// Start broadcasting: Now requires GPS coordinates from Lecturer's device
export const startSession = async (req, res) => {
  const { latitude, longitude } = req.body;

  if (!latitude || !longitude) {
    return res.status(400).json({
      message: "Location coordinates are required to start a session.",
      success: false,
      status: "error",
    });
  }

  const session = await Session.findOneAndUpdate(
    { _id: req.params.id, lecturer: req.user._id, status: "waiting" },
    {
      status: "ongoing",
      startedAt: new Date(),
      latitude, // Save the "pinned" location
      longitude,
    },
    { new: true },
  ).populate("course", "courseCode courseName");

  if (!session)
    return res.status(404).json({
      message: "Session not found or already started",
      success: false,
      status: "error",
    });

  // 🔴 notify all connected clients
  io.emit("session_started", session);

  res.json({
    message: "Session started",
    success: true,
    status: "success",
    data: session,
  });
};

export const endSession = async (req, res) => {
  const session = await Session.findOneAndUpdate(
    { _id: req.params.id, lecturer: req.user._id, status: "ongoing" },
    { status: "closed", endedAt: new Date() },
    { new: true },
  );
  if (!session)
    return res.status(404).json({
      message: "Session not found or already closed",
      success: false,
      status: "error",
    });

  // 🔴 notify all connected clients
  io.emit("session_ended", session);

  res.json({
    message: "Session closed",
    success: true,
    status: "success",
    data: session,
  });
};

// ... (getLecturerSessions and getStudentSessions remain the same) ...

// ── STUDENT ROUTES ─────────────────────────────────────────────────

// ... (getAttendanceSheet remains the same) ...

// Lecturer home — all sessions across all their courses
// router.get('/lecturer/home', auth, requireRole('lecturer'), async (req, res) => {
export const getLecturerSessions = async (req, res) => {
  const courses = await Course.find({ lecturers: req.user._id }).select("_id");
  const courseIds = courses.map((c) => c._id);

  const sessions = await Session.find({ course: { $in: courseIds } })
    .populate("course", "courseCode courseName level")
    .populate("lecturer", "fullName")
    .sort({ createdAt: -1 })
    .limit(30);

  res.json({
    message: "Sessions retrieved",
    success: true,
    status: "success",
    data: sessions,
  });
};

// ── STUDENT ROUTES ─────────────────────────────────────────────────

// Student home — sessions for courses at their level
export const getStudentSessions = async (req, res) => {
  const courses = await Course.find({ students: req.user._id }).select("_id");
  const courseIds = courses.map((c) => c._id);

  const sessions = await Session.find({ course: { $in: courseIds } })
    .populate("course", "courseCode courseName level")
    .populate("lecturer", "fullName")
    .sort({ createdAt: -1 })
    .limit(30);

  res.status(200).json({
    data: sessions,
    meassage: "sessions fetched",
    status: "success",
    success: true,
  });
};

// Get single active session (student scans BLE → fetches this)
export const getActiveSession = async (req, res) => {
  // Added latitude, longitude, and geofenceRadius to the selection
  const session = await Session.findOne({
    course: req.params.courseId,
    status: "ongoing",
  }).select(
    "bleUuid rssiThreshold startedAt course latitude longitude geofenceRadius",
  );

  if (!session)
    return res.status(404).json({
      message: "No active session for this course",
      success: false,
      status: "error",
    });

  res.json(session);
};

// ── RECORDS (Lecturer) ────────────────────────────────────────────

// Attendance sheet for a session — full student list with present/absent
export const getAttendanceSheet = async (req, res) => {
  const session = await Session.findById(req.params.sessionId).populate(
    "course",
  );
  if (!session)
    return res
      .status(404)
      .json({ message: "Session not found", success: false, status: "error" });

  // All students enrolled in this course
  const course = await Course.findById(session.course._id).populate(
    "students",
    "fullName matricNumber level",
  );

  // Who actually checked in
  const records = await Attendance.find({ session: session._id }).select(
    "student status checkedInAt",
  );
  const checkedInIds = new Set(records.map((r) => String(r.student)));

  const sheet = course.students.map((student) => ({
    student: {
      _id: student._id,
      fullName: student.fullName,
      matricNumber: student.matricNumber,
    },
    attended: checkedInIds.has(String(student._id)),
    checkedInAt:
      records.find((r) => String(r.student) === String(student._id))
        ?.checkedInAt || null,
  }));

  res.json({
    session,
    course: {
      courseCode: session.course.courseCode,
      courseName: session.course.courseName,
    },
    sheet,
  });
};

export const updateSession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const updates = {};
    const {
      topic,
      startTime,
      endTime,
      latitude,
      longitude,
      geofenceRadius,
      rssiThreshold,
      status,
    } = req.body;

    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        message: "Session not found",
      });
    }

    // 🔒 Only session lecturer OR course owner can edit
    const course = await Course.findById(session.course);

    const isOwner = String(course.lecturer) === String(req.user._id);
    const isSessionLecturer = String(session.lecturer) === String(req.user._id);

    if (!isOwner && !isSessionLecturer) {
      return res.status(403).json({
        message: "Not authorized to update this session",
      });
    }

    // ✅ Apply updates safely
    if (topic) updates.topic = topic;
    if (startTime) updates.startTime = startTime;
    if (endTime) updates.endTime = endTime;
    if (latitude !== undefined) updates.latitude = latitude;
    if (longitude !== undefined) updates.longitude = longitude;
    if (geofenceRadius) updates.geofenceRadius = geofenceRadius;
    if (rssiThreshold) updates.rssiThreshold = rssiThreshold;

    // 🔥 Controlled status transitions
    if (status) {
      if (["waiting", "ongoing", "closed"].includes(status)) {
        updates.status = status;

        if (status === "ongoing") {
          updates.startedAt = new Date();
        }

        if (status === "closed") {
          updates.endedAt = new Date();
          updates.isActive = false;
        }
      }
    }

    const updatedSession = await Session.findByIdAndUpdate(sessionId, updates, {
      new: true,
    });

    return res.json({
      message: "Session updated successfully",
      data: updatedSession,
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
      status: "error",
    });
  }
};

export const getSessionById = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await Session.findById(sessionId)
      .populate("course", "courseCode courseName")
      .populate("lecturer", "fullName email")
      .populate("venue", "name latitude longitude");

    if (!session) {
      return res.status(404).json({
        message: "Session not found",
        status: "error",
        success: false,
      });
    }

    return res.json({
      message: "Session fetched successfully",
      data: session,
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
      status: "error",
      success: false,
    });
  }
};

export const deleteSession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        message: "Session not found",
      });
    }

    const course = await Course.findById(session.course);

    // 🔒 Only course owner can delete
    // if (String(course.lecturer) !== String(req.user._id)) {
    //   return res.status(403).json({
    //     message: "Not authorized to delete this session",
    //   });
    // }

    // 🔥 Delete attendance records first
    await Attendance.deleteMany({ session: sessionId });

    // 🔥 Delete session
    await Session.findByIdAndDelete(sessionId);
    // 🔴 notify all connected clients
    io.emit("session_deleted", sessionId);

    return res.json({
      message: "Session and related attendance deleted successfully",
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
      status: "error",
    });
  }
};

const MAX_ATTEMPTS = 3;
const MAX_REPS = 5;

// ── GENERATE a code slot for one student ──────────────────────────
export const generateRepCode = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { boundToMatric } = req.body; // optional

    const session = await Session.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        message: "Session not found",
        success: false,
        status: "error",
      });
    }

    if (String(session.lecturer) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Only the session lecturer can generate rep codes",
        success: false,
        status: "error",
      });
    }

    // Hard cap: max 5 authorized reps
    if (session.authorizedReps.length >= MAX_REPS) {
      return res.status(400).json({
        message: `Maximum of ${MAX_REPS} authorized students reached for this session.`,
        success: false,
        status: "error",
      });
    }

    // Count active (not yet redeemed, not invalidated) pending codes
    // Prevents lecturer from flooding unused codes
    const activePendingCodes = session.repAccessCodes.filter(
      (c) =>
        !c.redeemedBy && !c.isInvalidated && new Date() < new Date(c.expiresAt),
    );

    // Can't have more pending codes than remaining rep slots
    const remainingSlots = MAX_REPS - session.authorizedReps.length;
    if (activePendingCodes.length >= remainingSlots) {
      return res.status(400).json({
        message: `You already have ${activePendingCodes.length} unused code(s) pending. Wait for them to be redeemed or expire before generating more.`,
        success: false,
        status: "error",
      });
    }

    // If boundToMatric provided, make sure it's not already authorized
    if (boundToMatric) {
      const student = await User.findOne({
        matricNumber: boundToMatric.trim().toUpperCase(),
      });

      if (!student) {
        return res.status(404).json({
          message: "No student found with that matric number",
          success: false,
          status: "error",
        });
      }

      const alreadyAuthorized = session.authorizedReps
        .map(String)
        .includes(String(student._id));

      if (alreadyAuthorized) {
        return res.status(400).json({
          message: "This student is already authorized for this session",
          success: false,
          status: "error",
        });
      }
    }

    // Generate cryptographically secure 6-char code
    const rawCode = crypto
      .randomBytes(4)
      .toString("hex")
      .toUpperCase()
      .slice(0, 6);

    const salt = await bcrypt.genSalt(10);
    const codeHash = await bcrypt.hash(rawCode, salt);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min

    session.repAccessCodes.push({
      codeHash,
      expiresAt,
      failedAttempts: 0,
      boundToMatric: boundToMatric?.trim().toUpperCase() || null,
      redeemedBy: null,
      redeemedAt: null,
      isInvalidated: false,
    });

    await session.save();

    return res.json({
      message: "Access code generated. Share this with the student.",
      success: true,
      status: "success",
      data: {
        code: rawCode, // shown to lecturer once, never stored in plain text
        expiresAt,
        boundToMatric: boundToMatric?.toUpperCase() || null,
        slotsRemaining: remainingSlots - 1,
      },
    });
  } catch (err) {
    return res.status(500).json({ message: err.message, status: "error" });
  }
};

// ── REDEEM a code (student side) ──────────────────────────────────
export const redeemRepCode = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({
        message: "Access code is required",
        success: false,
        status: "error",
      });
    }

    const session = await Session.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        message: "Session not found",
        success: false,
        status: "error",
      });
    }

    // Check student isn't already authorized
    if (session.authorizedReps.map(String).includes(String(req.user._id))) {
      return res.status(400).json({
        message: "You are already authorized to broadcast for this session",
        success: false,
        status: "error",
      });
    }

    // Get only candidate codes (not redeemed, not invalidated, not expired)
    const candidateCodes = session.repAccessCodes.filter(
      (c) =>
        !c.redeemedBy && !c.isInvalidated && new Date() < new Date(c.expiresAt),
    );

    if (candidateCodes.length === 0) {
      return res.status(400).json({
        message:
          "No valid access code found. Ask the lecturer to generate one.",
        success: false,
        status: "error",
      });
    }

    // Try to find the matching code among candidates
    let matchedCode = null;

    for (const candidate of candidateCodes) {
      const isMatch = await bcrypt.compare(
        code.toUpperCase(),
        candidate.codeHash,
      );
      if (isMatch) {
        matchedCode = candidate;
        break;
      }
    }

    if (!matchedCode) {
      // Increment failed attempts on ALL active candidate codes
      // (we don't know which one they were trying, so penalise all
      // — this prevents fishing across slots)
      for (const candidate of candidateCodes) {
        const slot = session.repAccessCodes.id(candidate._id);
        slot.failedAttempts += 1;

        if (slot.failedAttempts >= MAX_ATTEMPTS) {
          slot.isInvalidated = true;
          slot.codeHash = null;
        }
      }

      await session.save();

      // Work out how many slots are still alive after penalising
      const stillAlive = session.repAccessCodes.filter(
        (c) =>
          !c.isInvalidated &&
          !c.redeemedBy &&
          new Date() < new Date(c.expiresAt),
      ).length;

      if (stillAlive === 0) {
        return res.status(400).json({
          message:
            "All access codes have been invalidated due to too many failed attempts. Ask the lecturer to generate new ones.",
          success: false,
          status: "error",
        });
      }

      return res.status(400).json({
        message: "Invalid code. Please check and try again.",
        success: false,
        status: "error",
      });
    }

    // If code is bound to a specific matric, enforce it
    if (matchedCode.boundToMatric) {
      const student = await User.findById(req.user._id).select("matricNumber");
      if (
        !student?.matricNumber ||
        student.matricNumber.toUpperCase() !== matchedCode.boundToMatric
      ) {
        // Penalise this slot
        const slot = session.repAccessCodes.id(matchedCode._id);
        slot.failedAttempts += 1;
        if (slot.failedAttempts >= MAX_ATTEMPTS) {
          slot.isInvalidated = true;
          slot.codeHash = null;
        }
        await session.save();

        return res.status(403).json({
          message: "This code was not issued for your account",
          success: false,
          status: "error",
        });
      }
    }

    // ✅ Valid — burn this code slot and authorize the student
    const slot = session.repAccessCodes.id(matchedCode._id);
    slot.redeemedBy = req.user._id;
    slot.redeemedAt = new Date();
    slot.codeHash = null; // burn
    slot.expiresAt = null; // clean up

    session.authorizedReps.push(req.user._id);

    await session.save();

    const populated = await Session.findById(sessionId)
      .populate("course", "courseCode courseName")
      .populate("lecturer", "fullName");

    return res.json({
      message: "Access granted. You can now broadcast for this session.",
      success: true,
      status: "success",
      data: populated,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message, status: "error" });
  }
};

// ── REVOKE one or all authorized students (lecturer) ──────────────
export const revokeRep = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { studentId } = req.body; // optional — if omitted, revokes ALL

    const session = await Session.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        message: "Session not found",
        success: false,
        status: "error",
      });
    }

    if (String(session.lecturer) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Only the session lecturer can revoke access",
        success: false,
        status: "error",
      });
    }

    if (studentId) {
      // Revoke a specific student
      session.authorizedReps = session.authorizedReps.filter(
        (id) => String(id) !== String(studentId),
      );

      // Also clear any code slot that was redeemed by this student
      // so the slot doesn't count toward the cap
      for (const slot of session.repAccessCodes) {
        if (String(slot.redeemedBy) === String(studentId)) {
          slot.redeemedBy = null;
          slot.redeemedAt = null;
        }
      }

      await session.save();

      return res.json({
        message: "Student's broadcast access revoked.",
        success: true,
        status: "success",
        data: { slotsRemaining: MAX_REPS - session.authorizedReps.length },
      });
    }

    // Revoke ALL — full reset
    session.authorizedReps = [];
    session.repAccessCodes = [];

    await session.save();

    return res.json({
      message: "All broadcast access revoked.",
      success: true,
      status: "success",
      data: { slotsRemaining: MAX_REPS },
    });
  } catch (err) {
    return res.status(500).json({ message: err.message, status: "error" });
  }
};

// ── CHECK broadcast permission (frontend calls on mount) ──────────
export const checkRepAccess = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await Session.findById(sessionId).populate(
      "authorizedReps",
      "fullName matricNumber",
    );

    if (!session) {
      return res.status(404).json({
        message: "Session not found",
        success: false,
        status: "error",
      });
    }

    const isLecturer = String(session.lecturer) === String(req.user._id);
    const isRep = session.authorizedReps
      .map((r) => String(r._id))
      .includes(String(req.user._id));

    return res.json({
      success: true,
      status: "success",
      data: {
        canBroadcast: isLecturer || isRep,
        role: isLecturer ? "lecturer" : isRep ? "rep" : "student",
        // Lecturer-only: see who is currently authorized
        ...(isLecturer && {
          authorizedReps: session.authorizedReps,
          slotsRemaining: MAX_REPS - session.authorizedReps.length,
        }),
      },
    });
  } catch (err) {
    return res.status(500).json({ message: err.message, status: "error" });
  }
};
