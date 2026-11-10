import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },

    email: {
      type: String,
      required: false,
      unique: true,
    },

    password: { type: String, required: false },

    role: {
      type: String,
      enum: ["lecturer", "student"],
      required: true,
    },

    // 🔐 Face recognition
    // faceDescriptor: {
    //   type: [Number],
    //   default: null,
    // },

    // faceDescriptor: { type: mongoose.Schema.Types.Mixed, default: null },
    faceDescriptor: { type: [[Number]], default: [] }, // up to 5, each exactly 128 numbers

    // 🎓 STUDENT-SPECIFIC FIELDS
    regNo: {
      type: String,
      unique: true,
      sparse: true, // allows lecturers without regNo
      required: false,
    },
    staffId: {
      type: String,
      unique: true,
      sparse: true, // allows lecturers without regNo
      required: false,
    },

    level: {
      type: String, // e.g. "100", "200"
    },

    department: {
      type: String,
      default: "Computer Engineering",
    },
    gender: {
      type: String,
      enum: ["male", "female"],
    },
    // ✅ SYSTEM CONTROL FLAGS

    isRegistered: {
      type: Boolean,
      default: false, // becomes true after verification
    },
    isClassRep: {
      type: Boolean,
      default: false, // for admin/academic validation
    },

    isLoggedIn: {
      type: Boolean,
      default: false,
    },

    isBlocked: {
      type: Boolean,
      default: false,
    },

    // 🔐 SESSION CONTROL (IMPORTANT)
    lastLogin: {
      type: Date,
    },
    // Add this field inside userSchema, alongside your other fields
    pushTokens: {
      type: [String],
      default: [],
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

export default mongoose.model("User", userSchema);
