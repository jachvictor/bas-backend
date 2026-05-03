import mongoose from "mongoose";

const adminSchema = new mongoose.Schema(
  {
    username: { type: String, required: true },

    email: {
      type: String,
      required: true,
      unique: true,
    },

    password: { type: String, required: true },

    role: {
      type: String,
      enum: ["course_rep", "admin"],
      required: true,
    },

    // 🎓 STUDENT-SPECIFIC FIELDS

    // ✅ SYSTEM CONTROL FLAGS
    isRegistered: {
      type: Boolean,
      default: false, // becomes true after verification
    },

    isLoggedIn: {
      type: Boolean,
      default: false,
    },

    isAdmin: {
      type: Boolean,
      default: false, // for admin/academic validation
    },

    isBlocked: {
      type: Boolean,
      default: false,
    },

    // 🔐 SESSION CONTROL (IMPORTANT)
    lastLogin: {
      type: Date,
    },

    // 📱 OPTIONAL (anti-cheat / tracking)
    deviceId: String,

    // 🖼️ PROFILE
    avatar: String,
    otp: String,
    otpExpires: Date,
  },
  { timestamps: true },
);

export default mongoose.model("Admin", adminSchema);
