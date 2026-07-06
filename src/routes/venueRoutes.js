import express from "express";
import Venue from "../models/venue.js"; // adjust path to match your models folder
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Only Admin-collection users (role: "course_rep" or "admin") can manage venues.
// User-collection roles ("lecturer"/"student") never match, so this is a safe gate.
const isAdmin = (req, res, next) => {
  if (!["course_rep", "admin"].includes(req.user.role)) {
    return res.status(403).json({
      message: "Only admins or course reps can manage venues",
      status: "error",
      success: false,
    });
  }
  next();
};

// @route   POST /api/venues
// @desc    Create a new venue (one-time setup per lecture hall)
// @access  Admin only (course_rep or admin)
router.post("/", protect, isAdmin, async (req, res) => {
  try {
    const { name, latitude, longitude } = req.body;

    if (!name || latitude === undefined || longitude === undefined) {
      return res
        .status(400)
        .json({ message: "name, latitude, and longitude are required" });
    }

    const venue = await Venue.create({
      name,
      latitude,
      longitude,
      createdBy: req.user._id,
    });

    res.status(201).json(venue);
  } catch (err) {
    console.error("Create venue error:", err);
    res.status(500).json({ message: "Failed to create venue" });
  }
});

// @route   GET /api/venues
// @desc    Get all venues (for the session-creation dropdown)
// @access  Any authenticated user (student, lecturer, rep)
router.get("/", protect, async (req, res) => {
  try {
    const venues = await Venue.find().sort({ name: 1 });
    res.status(200).json({
      message: "Venues fetched",
      data: venues,
      success: true,
      status: "success",
    });
  } catch (err) {
    console.error("Fetch venues error:", err);
    res.status(500).json({
      message: "Failed to fetch venues",
      success: false,
      status: "error",
    });
  }
});

// @route   GET /api/venues/:id
router.get("/:id", protect, async (req, res) => {
  try {
    const venue = await Venue.findById(req.params.id);
    if (!venue) return res.status(404).json({ message: "Venue not found" });
    res.status(200).json({
      message: "Venue fetched",
      data: venue,
      success: true,
      status: "success",
    });
  } catch (err) {
    console.error("Fetch venue error:", err);
    res.status(500).json({
      message: "Failed to fetch venue",
      success: false,
      status: "error",
    });
  }
});

// @route   PUT /api/venues/:id
// @desc    Correct a slightly-off pin
// @access  Admin only (course_rep or admin)
router.put("/:id", protect, isAdmin, async (req, res) => {
  try {
    const { name, latitude, longitude } = req.body;

    const venue = await Venue.findByIdAndUpdate(
      req.params.id,
      { name, latitude, longitude },
      { new: true, runValidators: true },
    );

    if (!venue)
      return res
        .status(404)
        .json({ message: "Venue not found", success: false, status: "error" });
    res.status(200).json({
      message: "Venue updated",
      data: venue,
      success: true,
      status: "success",
    });
  } catch (err) {
    console.error("Update venue error:", err);
    res.status(500).json({
      message: "Failed to update venue",
      success: false,
      status: "error",
    });
  }
});

// @route   DELETE /api/venues/:id
// @access  Admin only (course_rep or admin)
router.delete("/:id", protect, isAdmin, async (req, res) => {
  try {
    const venue = await Venue.findByIdAndDelete(req.params.id);
    if (!venue) return res.status(404).json({ message: "Venue not found" });
    res.status(200).json({
      message: "Venue deleted",
      success: true,
      status: "success",
    });
  } catch (err) {
    console.error("Delete venue error:", err);
    res.status(500).json({
      message: "Failed to delete venue",
      success: false,
      status: "error",
    });
  }
});

export default router;
