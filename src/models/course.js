// models/Course.js
import mongoose from "mongoose";

const courseSchema = new mongoose.Schema(
  {
    courseCode: { type: String, required: true, unique: true },
    courseName: { type: String, required: true },
    lecturer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      // required: true,
    },
    students: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    lecturers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    department: String,
    level: String,
    semester: String,
    year: {
      type: Number,
      default: () => new Date().getFullYear(), // Automatically sets to 2026
    },
  },
  { timestamps: true },
);

// module.exports = mongoose.model("Course", courseSchema);
export default mongoose.model("Course", courseSchema);
