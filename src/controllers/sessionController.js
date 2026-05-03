import { v4 as uuidv4 } from "uuid";
import Session from "../models/session.js";
import Course from "../models/course.js";
import Attendance from "../models/attendance.js";
import User from "../models/user.js";

// ── LECTURER ROUTES ────────────────────────────────────────────────

export const createSession = async (req, res) => {
  console.log("session body", req.body);
  const { courseId, rssiThreshold, topic, startTime, endTime } = req.body;

  const course = await Course.findById(courseId);
  if (!course) return res.status(404).json({ error: "Course not found" });

  if (!course.lecturers.map(String).includes(String(req.user._id))) {
    return res
      .status(403)
      .json({ error: "You are not a lecturer for this course" });
  }

  const session = await Session.create({
    course: courseId,
    topic,
    lecturer: req.user._id,
    bleUuid: uuidv4(),
    status: "waiting",
    rssiThreshold: rssiThreshold || -70,
    startTime,
    endTime,
  });

  await session.populate("course", "courseCode courseName level");
  res.status(201).json(session);
};

// Start broadcasting: Now requires GPS coordinates from Lecturer's device
export const startSession = async (req, res) => {
  const { latitude, longitude } = req.body;

  if (!latitude || !longitude) {
    return res
      .status(400)
      .json({ error: "Location coordinates are required to start a session." });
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
    return res
      .status(404)
      .json({ error: "Session not found or already started" });

  res.json(session);
};

export const endSession = async (req, res) => {
  const session = await Session.findOneAndUpdate(
    { _id: req.params.id, lecturer: req.user._id, status: "ongoing" },
    { status: "closed", endedAt: new Date() },
    { new: true },
  );
  if (!session)
    return res
      .status(404)
      .json({ error: "Session not found or already closed" });
  res.json({ message: "Session closed", session });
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

  res.json(sessions);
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

  res.json(sessions);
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
    return res.status(404).json({ error: "No active session for this course" });

  res.json(session);
};

// ── RECORDS (Lecturer) ────────────────────────────────────────────

// Attendance sheet for a session — full student list with present/absent
export const getAttendanceSheet = async (req, res) => {
  const session = await Session.findById(req.params.sessionId).populate(
    "course",
  );
  if (!session) return res.status(404).json({ error: "Session not found" });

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
      .populate("lecturer", "fullName email");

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
    if (String(course.lecturer) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Not authorized to delete this session",
      });
    }

    // 🔥 Delete attendance records first
    await Attendance.deleteMany({ session: sessionId });

    // 🔥 Delete session
    await Session.findByIdAndDelete(sessionId);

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
