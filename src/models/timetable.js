import mongoose from "mongoose";

const ScheduleItemSchema = new mongoose.Schema({
  startTime: { type: String, required: true }, // e.g., "07:00 AM"
  endTime: { type: String, required: true }, // e.g., "09:00 AM"
  courseCode: { type: String, required: true }, // e.g., "CSC 109"
  courseName: { type: String, required: true }, // e.g., "INTRO. TO COMP. LANG."
  venue: { type: String }, // e.g., "INTRO. TO COMP. LANG."
});

const TimetableSchema = new mongoose.Schema(
  {
    level: { type: String, required: true }, // e.g., "300 Level"
    semester: { type: String, required: true }, // e.g., "FIRST"
    dayOfWeek: {
      type: String,
      required: true,
      enum: [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ],
    },
    schedule: [ScheduleItemSchema], // Array of courses for that day
  },
  { timestamps: true },
);

// Prevent duplicate entries for the same level, semester, and day
TimetableSchema.index(
  { level: 1, semester: 1, dayOfWeek: 1 },
  { unique: true },
);

// module.exports = mongoose.model("Timetable", TimetableSchema);
export default mongoose.model("Timetable", TimetableSchema);
