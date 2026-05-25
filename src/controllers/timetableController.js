// const Timetable = require('./models/Timetable');
import Timetable from "../models/timetable.js"; // Adjust path as needed

// 1. ADD OR UPDATE A DAY'S TIMETABLE
export const saveTimetable = async (req, res) => {
  try {
    const { level, semester, dayOfWeek, schedule } = req.body;

    if (!level || !semester || !dayOfWeek || !schedule) {
      return res.status(400).json({ message: "All fields are required." });
    }

    // findOneAndUpdate updates the day if it exists, or creates a new one if it doesn't
    const updatedTimetable = await Timetable.findOneAndUpdate(
      { level, semester, dayOfWeek },
      { schedule },
      { new: true, upsert: true, runValidators: true },
    );

    res.status(200).json({
      success: true,
      message: `Timetable for ${dayOfWeek} saved successfully.`,
      data: updatedTimetable,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// 2. GET TIMETABLE FOR A SPECIFIC DAY
export const getTimetableByDay = async (req, res) => {
  console.log("time");
  try {
    const { level, semester, dayOfWeek } = req.query;
    console.log(level, semester, dayOfWeek);

    if (!level || !semester || !dayOfWeek) {
      return res
        .status(400)
        .json({ message: "Missing required query parameters." });
    }

    const timetable = await Timetable.findOne({ level, semester, dayOfWeek });

    if (!timetable) {
      return res.status(404).json({
        message: "No schedule found for this day.",
        schedule: [],
      });
    }

    res.status(200).json({
      success: true,
      data: timetable,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// 3. REMOVE A SPECIFIC COURSE FROM A DAY'S SCHEDULE
export const removeCourseSlot = async (req, res) => {
  try {
    const { level, semester, dayOfWeek, courseSlotId } = req.body;

    if (!level || !semester || !dayOfWeek || !courseSlotId) {
      return res
        .status(400)
        .json({ message: "All fields including courseSlotId are required." });
    }

    // $pull removes the subdocument from the array matching the specific _id
    const updatedTimetable = await Timetable.findOneAndUpdate(
      { level, semester, dayOfWeek },
      { $pull: { schedule: { _id: courseSlotId } } },
      { new: true },
    );

    if (!updatedTimetable) {
      return res.status(404).json({ message: "Timetable not found." });
    }

    res.status(200).json({
      success: true,
      message: "Course slot removed successfully.",
      data: updatedTimetable,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// 4. CLEAR THE ENTIRE SCHEDULE FOR A DAY
export const clearDaySchedule = async (req, res) => {
  try {
    const { level, semester, dayOfWeek } = req.body;

    if (!level || !semester || !dayOfWeek) {
      return res.status(400).json({ message: "All fields are required." });
    }

    // $set resets the schedule array back to empty
    const updatedTimetable = await Timetable.findOneAndUpdate(
      { level, semester, dayOfWeek },
      { $set: { schedule: [] } },
      { new: true },
    );

    if (!updatedTimetable) {
      return res.status(404).json({ message: "Timetable not found." });
    }

    res.status(200).json({
      success: true,
      message: `Cleared all schedule items for ${dayOfWeek}.`,
      data: updatedTimetable,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};
