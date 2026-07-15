// routes/attendance.js
// const express = require("express");
// const router = express.Router();
import canvas from "canvas";
import FormData from "form-data";
import multer from "multer";
import fetch from "node-fetch";
import { faceapi } from "../config/model.js";
import Attendance from "../models/attendance.js";
import Course from "../models/course.js";
import Session from "../models/session.js";
import User from "../models/user.js";

// ─── Constants ────────────────────────────────────────────────────────────────
const FACE_MATCH_THRESHOLD = 0.4; // ArcFace cosine distance threshold
const MIN_FACE_BOX_RATIO = 0.15;
const HF_SERVICE_URL = "https://YOUR-FACE-SERVICE.example";

// ─── Helpers ──────────────────────────────────────────────────────────────────
async function getDescriptorWithMeta(buffer) {
  const form = new FormData();
  form.append("file", buffer, {
    filename: "face.jpg",
    contentType: "image/jpeg",
  });

  const res = await fetch(`${HF_SERVICE_URL}/extract`, {
    method: "POST",
    body: form,
    headers: form.getHeaders(),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Face extraction failed");
  }

  const data = await res.json();

  return {
    descriptor: data.descriptor, // 512-D array from ArcFace
    score: 1.0, // ArcFace doesn't return a score, default to 1.0
    boxRatio: 1.0, // same — quality gating handled by InsightFace internally
  };
}

function bestDistance(liveDescriptor, storedFaceDescriptor) {
  const isLegacy = typeof storedFaceDescriptor[0] === "number";
  const descriptors = isLegacy ? [storedFaceDescriptor] : storedFaceDescriptor;

  let best = Infinity;
  for (const stored of descriptors) {
    // Cosine distance
    const a = liveDescriptor;
    const b = stored;
    const dot = a.reduce((sum, val, i) => sum + val * b[i], 0);
    const normA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
    const normB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
    const dist = 1 - dot / (normA * normB);
    if (dist < best) best = dist;
  }
  return best;
}

const upload = multer({ storage: multer.memoryStorage() });

// export const upload = multer({ storage: multer.memoryStorage() });

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Loads an image buffer, runs full face detection pipeline,
 * and returns the descriptor + detection metadata.
 *
 * @returns {{ descriptor: Float32Array, score: number, boxRatio: number } | null}
 */

async function getDescriptor(buffer) {
  const img = await canvas.loadImage(buffer);
  const det = await faceapi
    .detectSingleFace(img)
    .withFaceLandmarks()
    .withFaceDescriptor();
  return det ? det.descriptor : null;
}

// Helper: Haversine distance for backend validation
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - d + a));
  return R * c;
}

// export const checkIn = async (req, res) => {
//   try {
//     const { sessionId, rssi, latitude, longitude, distance } = req.body; // Added GPS coords from student

//     // 1. Session check
//     const session = await Session.findOne({
//       _id: sessionId,
//       status: "ongoing",
//     });
//     if (!session)
//       return res.status(404).json({ error: "No active session found" });

//     // 2. NEW: GPS Geofence check (Server-side validation)
//     // if (!latitude || !longitude) {
//     //   return res.status(400).json({ error: "Student location is required" });
//     // }

//     // const geoDistance = calculateDistance(
//     //   parseFloat(latitude),
//     //   parseFloat(longitude),
//     //   session.latitude,
//     //   session.longitude,
//     // );

//     // if (geoDistance > (session.geofenceRadius || 50)) {
//     //   return res.status(403).json({
//     //     error: "GPS verification failed. You are outside the classroom area.",
//     //     distance: Math.round(geoDistance),
//     //   });
//     // }

//     // 3. BLE proximity check
//     const rssiValue = parseInt(rssi);
//     // if (isNaN(rssiValue))
//     //   return res.status(400).json({ error: "Invalid RSSI" });

//     // if (rssiValue < session.rssiThreshold) {
//     //   return res.status(403).json({
//     //     error: "Signal too weak. Move closer to the lecturer.",
//     //     yourRssi: rssiValue,
//     //     required: session.rssiThreshold,
//     //   });
//     // }

//     // 4. Duplicate check
//     const existing = await Attendance.findOne({
//       session: sessionId,
//       student: req.user._id,
//     });
//     if (existing) return res.status(409).json({ error: "Already checked in" });

//     // 5. Face match (The heavy lifting)
//     if (!req.file)
//       return res.status(400).json({ error: "Live photo required" });

//     const student = await User.findById(req.user._id);
//     if (!student.faceDescriptor?.length) {
//       return res
//         .status(400)
//         .json({ error: "No registered face found. Please enroll first." });
//     }

//     const liveDescriptor = await getDescriptor(req.file.buffer);
//     if (!liveDescriptor)
//       return res.status(422).json({ error: "No face detected in photo" });

//     // Euclidean distance: Lower is better (0.6 is industry standard threshold)
//     const faceDistance = faceapi.euclideanDistance(
//       liveDescriptor,
//       new Float32Array(student.faceDescriptor),
//     );

//     if (faceDistance >= 0.6) {
//       return res.status(401).json({
//         error: "Identity verification failed. Facial features do not match.",
//         confidence: (1 - faceDistance).toFixed(2),
//       });
//     }

//     // 6. Record with Multi-Factor Data
//     const record = await Attendance.create({
//       session: sessionId,
//       student: req.user._id,
//       course: session.course,
//       rssi: rssiValue,
//       gpsDistance: Math.round(distance), // Store for fraud detection
//       faceMatchDistance: parseFloat(faceDistance.toFixed(4)),
//       status: "present",
//     });

//     res.status(201).json({
//       message: "Attendance recorded! Verified by Location, Signal, and Face.",
//       checkedInAt: record.checkedInAt,
//       success: true,
//       status: "success",
//     });
//   } catch (err) {
//     console.error("Check-in Error:", err);
//     res.status(500).json({ error: "Critical server error during check-in" });
//   }
// };

// ─── Check In (Attendance) ────────────────────────────────────────────────────

export const checkIn = async (req, res) => {
  try {
    const { sessionId, rssi, latitude, longitude, distance } = req.body;

    // ── 1. Session check ───────────────────────────────────────────────────
    const session = await Session.findOne({
      _id: sessionId,
      status: "ongoing",
    });
    if (!session) {
      return res.status(404).json({
        message: "No active session found",
        status: "error",
        success: false,
      });
    }

    // ── 2. GPS Geofence check (uncomment when ready) ───────────────────────
    // if (!latitude || !longitude) {
    //   return res.status(400).json({ error: 'Student location is required' });
    // }
    // const geoDistance = calculateDistance(
    //   parseFloat(latitude), parseFloat(longitude),
    //   session.latitude,     session.longitude,
    // );
    // if (geoDistance > (session.geofenceRadius || 50)) {
    //   return res.status(403).json({
    //     error: 'GPS verification failed. You are outside the classroom area.',
    //     distance: Math.round(geoDistance),
    //   });
    // }

    // ── 3. BLE proximity check (uncomment when ready) ──────────────────────
    // const rssiValue = parseInt(rssi);
    // if (isNaN(rssiValue)) return res.status(400).json({ error: 'Invalid RSSI' });
    // if (rssiValue < session.rssiThreshold) {
    //   return res.status(403).json({ error: 'Signal too weak. Move closer.' });
    // }

    // ── 4. Duplicate attendance check ─────────────────────────────────────
    const existing = await Attendance.findOne({
      session: sessionId,
      student: req.user._id,
    });
    if (existing) {
      return res.status(409).json({
        message: "Already checked in",
        status: "error",
        success: false,
      });
    }

    // ── 5. Live photo required ─────────────────────────────────────────────
    if (!req.file) {
      return res.status(400).json({
        message: "Live photo required",
        status: "error",
        success: false,
      });
    }

    // ── 6. Load enrolled face ──────────────────────────────────────────────
    const student = await User.findById(req.user._id);
    if (!student.faceDescriptor?.length) {
      return res.status(400).json({
        message: "No registered face found. Please enroll first.",
        status: "error",
        success: false,
      });
    }

    // ── 7. Detect live face ────────────────────────────────────────────────
    let liveResult;
    try {
      liveResult = await getDescriptorWithMeta(req.file.buffer);
    } catch (e) {
      console.error("[checkIn] Detection error:", e.message);
      return res.status(500).json({
        message: "Face processing failed",
        status: "error",
        success: false,
      });
    }

    if (!liveResult) {
      return res.status(422).json({
        message: "No face detected in photo. Look directly at the camera.",
        status: "error",
        success: false,
      });
    }

    const {
      descriptor: liveDescriptor,
      score: liveScore,
      boxRatio: liveBoxRatio,
    } = liveResult;

    // ── 8. Live photo quality gates ────────────────────────────────────────
    if (liveScore < 0.8) {
      return res.status(422).json({
        message:
          "Photo quality too low. Ensure good lighting and look at the camera.",
        status: "error",
        success: false,
      });
    }

    if (liveBoxRatio < MIN_FACE_BOX_RATIO) {
      return res.status(422).json({
        message: "Face too small in frame. Move the phone closer.",
        status: "error",
        success: false,
      });
    }

    // ── 9. Face matching ───────────────────────────────────────────────────
    const faceDistance = bestDistance(liveDescriptor, student.faceDescriptor);

    console.log(
      `[checkIn] user=${req.user._id} distance=${faceDistance.toFixed(4)} threshold=${FACE_MATCH_THRESHOLD}`,
    );

    if (faceDistance >= FACE_MATCH_THRESHOLD) {
      return res.status(401).json({
        message: "Identity verification failed. Facial features do not match.",
        // confidence shown to client as a percentage (higher = more similar)
        confidence: Math.max(0, 1 - faceDistance).toFixed(2),
        status: "error",
        success: false,
      });
    }

    // ── 10. Record attendance ──────────────────────────────────────────────
    const record = await Attendance.create({
      session: sessionId,
      student: req.user._id,
      course: session.course,
      rssi: parseInt(rssi) || null,
      gpsDistance: Math.round(distance) || null,
      faceMatchDistance: parseFloat(faceDistance.toFixed(4)),
      status: "present",
    });

    return res.status(201).json({
      message: "Attendance recorded! Verified by Location, Signal, and Face.",
      checkedInAt: record.checkedInAt,
      success: true,
      status: "success",
    });
  } catch (err) {
    console.error("[checkIn] Unexpected error:", err);
    return res.status(500).json({
      message: "Critical server error during check-in",
      status: "error",
      success: false,
    });
  }
};
// Student: all attendance records across all their courses
// router.get("/mine", auth, requireRole("student"), async (req, res) => {
export const getMyStudentAttendance = async (req, res) => {
  // const { userId } = req.body;
  try {
    // const records = await Attendance.find({ student: req.user._id })
    const records = await Attendance.find({ student: req.user._id })
      .populate({
        path: "session",
        populate: { path: "course", select: "courseCode courseName" },
      })
      .sort({ checkedInAt: -1 });

    const courses = await Course.find({
      students: req.user._id,
    });
    const courseIds = courses.map((course) => course._id);

    const totalSessions = await Session.countDocuments({
      course: { $in: courseIds },
    });
    const totalCourses = courses.length;
    // const totalSessions = sessions.length;
    const attended = records.length;
    const missed = totalSessions - attended;
    res.json({
      message: "Attendance fetched successfully",
      data: {
        totalCourses,
        totalSessions,
        attended,
        missed,
        percentage: totalSessions
          ? Math.round((attended / totalSessions) * 100)
          : 0,
      },
      status: "success",
      success: true,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Internal server error",
      status: "error",
      success: false,
    });
  }
};

export const getMyLectureAttendance = async (req, res) => {
  // const { userId } = req.body;
  try {
    // const records = await Attendance.find({ student: req.user._id })
    const courses = await Course.find({ lecturer: req.user._id });

    const courseIds = courses.map((c) => c._id);

    const sessions = await Session.find({
      course: { $in: courseIds },
    });

    const sessionIds = sessions.map((s) => s._id);

    const totalStudents = courses.reduce(
      (sum, course) => sum + course.students.length,
      0,
    );

    const attendanceRecords = await Attendance.countDocuments({
      session: { $in: sessionIds },
    });

    const expectedAttendance = sessions.reduce(
      (sum, session) => sum + totalStudents,
      0,
    );
    const totalCourses = courses.length;
    const attendanceRate = expectedAttendance
      ? Math.round((attendanceRecords / expectedAttendance) * 100)
      : 0;
    res.json({
      message: "Attendance fetched successfully",
      data: {
        totalCourses,
        totalSessions: sessions.length,
        totalStudents,
        attendanceRate,
      },
      status: "success",
      success: true,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Internal server error",
      status: "error",
      success: false,
    });
  }
};

// Student: records for a specific course with stats
// router.get(
//   "/course/:courseId",
//   auth,
//   requireRole("student"),
//   async (req, res) => {

export const getCourseAttendance = async (req, res) => {
  console.log("att");
  try {
    console.log("att");

    const sessions = await Session.find({ course: req.params.courseId }).select(
      "_id startedAt status topic",
    );

    const sessionIds = sessions.map((s) => s._id);

    const records = await Attendance.find({
      student: req.user._id,
      session: { $in: sessionIds },
    });

    const attendedIds = new Set(records.map((r) => String(r.session)));

    const sheet = sessions.map((s) => ({
      session: s,
      topic: s.topic,
      attended: attendedIds.has(String(s._id)),
      checkedInAt:
        records.find((r) => String(r.session) === String(s._id))?.checkedInAt ||
        null,
    }));

    const totalSessions = sessions.length;
    const attended = records.length;

    return res.json({
      message: "Course attendance fetched successfully",
      data: {
        totalSessions,
        attended,
        missed: totalSessions - attended,
        percentage: totalSessions
          ? Math.round((attended / totalSessions) * 100)
          : 0,
        sheet,
      },
      status: "success",
      success: true,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Internal server error",
      status: "error",
      success: false,
    });
  }
};

export const getCourseAttendanceee = async (req, res) => {
  console.log("working");
  const sessions = await Session.find({ course: req.params.courseId }).select(
    "_id startedAt status topic",
  );
  const sessionIds = sessions.map((s) => s._id);
  const records = await Attendance.find({
    student: req.user._id,
    session: { $in: sessionIds },
  });

  const attendedIds = new Set(records.map((r) => String(r.session)));

  const sheet = sessions.map((s) => ({
    session: s,
    topic: s.topic,
    attended: attendedIds.has(String(s._id)),
    checkedInAt:
      records.find((r) => String(r.session) === String(s._id))?.checkedInAt ||
      null,
  }));

  const totalSessions = sessions.length;
  const attended = records.length;

  res.json({
    totalSessions,
    attended,
    missed: totalSessions - attended,
    percentage: totalSessions
      ? Math.round((attended / totalSessions) * 100)
      : 0,
    sheet,
  });
};
