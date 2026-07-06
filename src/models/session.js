import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    topic: { type: String, required: true },
    lecturer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    bleUuid: { type: String, required: true },

    // --- NEW GEOLOCATION FIELDS ---
    venue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Venue",
      default: null,
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
    geofenceRadius: {
      type: Number,
      default: 50,
    }, // Radius in meters (e.g., 50m around the lecturer)
    // ------------------------------

    status: {
      type: String,
      enum: ["waiting", "ongoing", "closed"],
      default: "waiting",
    },
    isActive: { type: Boolean, default: true },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    rssiThreshold: { type: Number, default: -70 },
    startTime: { type: String }, // e.g., "7:00 am"
    endTime: { type: String }, // e.g., "9:30 am"
    repAccessCodes: [
      {
        codeHash: { type: String, default: null },
        expiresAt: { type: Date, default: null },
        failedAttempts: { type: Number, default: 0 },
        boundToMatric: { type: String, default: null },
        redeemedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          default: null,
        },
        redeemedAt: { type: Date, default: null },
        isInvalidated: { type: Boolean, default: false }, // burned by brute force
      },
    ],
    authorizedReps: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true },
);

export default mongoose.model("Session", sessionSchema);
