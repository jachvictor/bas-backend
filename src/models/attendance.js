import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    course: {
      // Good for quick querying without deep populating
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    rssi: { type: Number, required: true },

    // --- NEW AUDIT FIELDS ---
    gpsDistance: { type: Number }, // Distance in meters from lecturer
    deviceLocation: {
      latitude: { type: Number },
      longitude: { type: Number },
    },
    // ------------------------

    faceMatchDistance: { type: Number, required: true },
    status: {
      type: String,
      enum: ["present", "flagged", "absent"],
      default: "present",
    },
    checkedInAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

// Prevent duplicate check-ins
attendanceSchema.index({ session: 1, student: 1 }, { unique: true });

export default mongoose.model("Attendance", attendanceSchema);
