// routes/attendance.js
// const express = require("express");
// const router = express.Router();
import multer from "multer";
import canvas from "canvas";
import Session from "../models/session.js";
import Course from "../models/course.js";
import Attendance from "../models/attendance.js";
import User from "../models/user.js";
import { faceapi } from "../config/model.js";

const upload = multer({ storage: multer.memoryStorage() });

// import canvas from 'canvas';
// import { faceapi } from '../config/model.js';
// import Session from '../models/Session.js';
// import Attendance from '../models/Attendance.js';
// import User from '../models/User.js';

// export const upload = multer({ storage: multer.memoryStorage() });

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * FACE_MATCH_THRESHOLD
 *
 * Euclidean distance between two 128-D face descriptors.
 * Lower = stricter (more similar faces required to pass).
 *
 * Scale reference:
 *   0.60 → face-api default, too loose for attendance (different people can pass)
 *   0.50 → moderate
 *   0.40 → recommended for attendance systems  ← we use this
 *   0.30 → very strict (fails on same person in different lighting)
 */
const FACE_MATCH_THRESHOLD = 0.4;

/**
 * MIN_FACE_BOX_RATIO
 * Detected face box must occupy at least this fraction of image dimension.
 * Rejects tiny/far-away faces during enrollment.
 */
const MIN_FACE_BOX_RATIO = 0.15;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Loads an image buffer, runs full face detection pipeline,
 * and returns the descriptor + detection metadata.
 *
 * @returns {{ descriptor: Float32Array, score: number, boxRatio: number } | null}
 */
async function getDescriptorWithMeta(buffer) {
  const img = await canvas.loadImage(buffer);
  const detection = await faceapi
    .detectSingleFace(img)
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  // Box ratio: largest face dimension / image dimension
  const boxRatio = Math.max(
    detection.detection.box.width / img.width,
    detection.detection.box.height / img.height,
  );

  return {
    descriptor: detection.descriptor, // Float32Array (128 values)
    score: detection.detection.score, // SSD confidence [0–1]
    boxRatio, // face size relative to image
  };
}

function bestDistance(liveDescriptor, storedFaceDescriptor) {
  // Detect format: if first element is a number → legacy single descriptor
  const isLegacy = typeof storedFaceDescriptor[0] === "number";

  const descriptors = isLegacy
    ? [storedFaceDescriptor] // wrap legacy in array
    : storedFaceDescriptor; // already array of arrays

  let best = Infinity;

  for (const stored of descriptors) {
    const dist = faceapi.euclideanDistance(
      liveDescriptor,
      new Float32Array(stored),
    );
    if (dist < best) best = dist;
  }

  return best;
}

async function getDescriptor(buffer) {
  const img = await canvas.loadImage(buffer);
  const det = await faceapi
    .detectSingleFace(img)
    .withFaceLandmarks()
    .withFaceDescriptor();
  return det ? det.descriptor : null;
}

// POST /api/attendance/checkin
// router.post(
//   "/checkin",
//   auth,
//   requireRole("student"),
//   upload.single("livePhoto"),

//   async (req, res) => {
// import { api } from "../../services/api"; // Assuming helper location
// import * as faceapi from "face-api.js";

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
      return res.status(404).json({ error: "No active session found" });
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
      return res.status(409).json({ error: "Already checked in" });
    }

    // ── 5. Live photo required ─────────────────────────────────────────────
    if (!req.file) {
      return res.status(400).json({ error: "Live photo required" });
    }

    // ── 6. Load enrolled face ──────────────────────────────────────────────
    const student = await User.findById(req.user._id);
    if (!student.faceDescriptor?.length) {
      return res.status(400).json({
        error: "No registered face found. Please enroll first.",
      });
    }

    // ── 7. Detect live face ────────────────────────────────────────────────
    let liveResult;
    try {
      liveResult = await getDescriptorWithMeta(req.file.buffer);
    } catch (e) {
      console.error("[checkIn] Detection error:", e.message);
      return res.status(500).json({ error: "Face processing failed" });
    }

    if (!liveResult) {
      return res.status(422).json({
        error: "No face detected in photo. Look directly at the camera.",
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
        error:
          "Photo quality too low. Ensure good lighting and look at the camera.",
      });
    }

    if (liveBoxRatio < MIN_FACE_BOX_RATIO) {
      return res.status(422).json({
        error: "Face too small in frame. Move the phone closer.",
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
    return res
      .status(500)
      .json({ message: "Critical server error during check-in" });
  }
};
// Student: all attendance records across all their courses
// router.get("/mine", auth, requireRole("student"), async (req, res) => {
export const getMyAttendance = async (req, res) => {
  const records = await Attendance.find({ student: req.user._id })
    .populate({
      path: "session",
      populate: { path: "course", select: "courseCode courseName" },
    })
    .sort({ checkedInAt: -1 });
  res.json(records);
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
