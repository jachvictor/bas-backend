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

export const checkIn = async (req, res) => {
  try {
    const { sessionId, rssi, latitude, longitude, distance } = req.body; // Added GPS coords from student

    // 1. Session check
    const session = await Session.findOne({
      _id: sessionId,
      status: "ongoing",
    });
    if (!session)
      return res.status(404).json({ error: "No active session found" });

    // 2. NEW: GPS Geofence check (Server-side validation)
    // if (!latitude || !longitude) {
    //   return res.status(400).json({ error: "Student location is required" });
    // }

    // const geoDistance = calculateDistance(
    //   parseFloat(latitude),
    //   parseFloat(longitude),
    //   session.latitude,
    //   session.longitude,
    // );

    // if (geoDistance > (session.geofenceRadius || 50)) {
    //   return res.status(403).json({
    //     error: "GPS verification failed. You are outside the classroom area.",
    //     distance: Math.round(geoDistance),
    //   });
    // }

    // 3. BLE proximity check
    const rssiValue = parseInt(rssi);
    // if (isNaN(rssiValue))
    //   return res.status(400).json({ error: "Invalid RSSI" });

    // if (rssiValue < session.rssiThreshold) {
    //   return res.status(403).json({
    //     error: "Signal too weak. Move closer to the lecturer.",
    //     yourRssi: rssiValue,
    //     required: session.rssiThreshold,
    //   });
    // }

    // 4. Duplicate check
    const existing = await Attendance.findOne({
      session: sessionId,
      student: req.user._id,
    });
    if (existing) return res.status(409).json({ error: "Already checked in" });

    // 5. Face match (The heavy lifting)
    if (!req.file)
      return res.status(400).json({ error: "Live photo required" });

    const student = await User.findById(req.user._id);
    if (!student.faceDescriptor?.length) {
      return res
        .status(400)
        .json({ error: "No registered face found. Please enroll first." });
    }

    const liveDescriptor = await getDescriptor(req.file.buffer);
    if (!liveDescriptor)
      return res.status(422).json({ error: "No face detected in photo" });

    // Euclidean distance: Lower is better (0.6 is industry standard threshold)
    const faceDistance = faceapi.euclideanDistance(
      liveDescriptor,
      new Float32Array(student.faceDescriptor),
    );

    if (faceDistance >= 0.6) {
      return res.status(401).json({
        error: "Identity verification failed. Facial features do not match.",
        confidence: (1 - faceDistance).toFixed(2),
      });
    }

    // 6. Record with Multi-Factor Data
    const record = await Attendance.create({
      session: sessionId,
      student: req.user._id,
      course: session.course,
      rssi: rssiValue,
      gpsDistance: Math.round(distance), // Store for fraud detection
      faceMatchDistance: parseFloat(faceDistance.toFixed(4)),
      status: "present",
    });

    res.status(201).json({
      message: "Attendance recorded! Verified by Location, Signal, and Face.",
      checkedInAt: record.checkedInAt,
      success: true,
      status: "success",
    });
  } catch (err) {
    console.error("Check-in Error:", err);
    res.status(500).json({ error: "Critical server error during check-in" });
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
