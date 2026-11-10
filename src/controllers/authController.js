// controllers/authController.js
import bcrypt from "bcryptjs";
import canvas from "canvas";
import { faceapi } from "../config/model.js";
import Course from "../models/course.js";
import User from "../models/user.js";
import generateToken from "../utils/generateToken.js";
import sendOTPEmail from "../utils/sendEmail.js";

// import canvas from 'canvas';
import FormData from "form-data";
import multer from "multer";
import fetch from "node-fetch";
import {
  bestDistance,
  getFaceDescriptor,
  MATCH_THRESHOLD,
  validDescriptors,
} from "../services/faceService.js";
import { sendPushNotification } from "../utils/sendPushNotification.js";

const HF_SERVICE_URL = "https://YOUR-FACE-SERVICE.example";

async function getDescriptorWithMeta(buffer) {
  const form = new FormData();
  form.append("file", buffer, {
    filename: "face.jpg",
    contentType: "image/jpeg",
  });

  const res = await fetch(`${HF_SERVICE_URL}/extract`, {
    method: "POST",
    body: form,
    headers: form.getHeaders(),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Face extraction failed");
  }

  const data = await res.json();
  return {
    descriptor: data.descriptor,
    score: 1.0,
    boxRatio: 1.0,
  };
}
export const upload = multer({ storage: multer.memoryStorage() });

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
const FACE_MATCH_THRESHOLD = MATCH_THRESHOLD || 0.55;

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
async function getDescriptorWithMeta2(buffer) {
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

/**
 * Computes the best (lowest) euclidean distance between a live descriptor
 * and an array of stored descriptors.
 *
 * Stored descriptors can be:
 *   - Legacy: a flat number[]           → treated as single descriptor
 *   - New:    an array of number[][]    → multiple descriptors, pick best match
 */
function bestDistance2(liveDescriptor, storedFaceDescriptor) {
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

const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

export const requestActivationOTP = async (req, res) => {
  try {
    console.log("Request body:", req.body);
    const { id, fullName, email, gender } = req.body;
    let user;
    user = await User.findOne({ regNo: id });
    const emailUser = await User.findOne({ email });

    if (!user) {
      user = await User.findOne({ staffId: id });
      if (!user) {
        return res
          .status(404)
          .json({ message: "User not found", status: "error", success: false });
      }
    }
    if (emailUser) {
      return res.status(400).json({
        message: "Email already exists",
        status: "error",
        success: false,
      });
    }
    console.log("User found:", user);
    if (user.isRegistered) {
      return res.status(400).json({
        message: "Account already activated",
        status: "error",
        success: false,
      });
    }
    console.log("User name:", user.fullName);
    // 🔐 Extra validation
    if (user.fullName.toLowerCase() !== fullName.toLowerCase()) {
      return res.status(400).json({
        message:
          "Details do not match. Full name might be incorrect, make sure to arrange in order",
        status: "error",
        success: false,
      });
    }

    const otp = generateOTP();

    user.otp = otp;
    user.otpExpires = Date.now() + 10 * 60 * 1000; // 10 mins
    // user.email = email;

    await user.save();

    // TODO: Send OTP via email (we'll integrate later)
    console.log("OTP:", otp);
    // ✅ Replaced TODO with actual email integration
    try {
      await sendOTPEmail(email, fullName, otp);
    } catch (mailError) {
      console.error("Mail error:", mailError);
      return res.status(500).json({
        message: "Failed to send OTP email",
        status: "error",
        success: false,
      });
    }
    // user.email = email;

    // await user.save();
    res.json({
      message: "OTP sent to email",
      status: "success",
      success: true,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: error.message, status: "error", success: false });
  }
};

export const activateAccount = async (req, res) => {
  try {
    console.log("Activation request body:", req.body);
    const { otp, password, email, fullName, gender, id } = req.body;
    let user;
    user = await User.findOne({ regNo: id });

    if (!user) {
      user = await User.findOne({ staffId: id });
      if (!user) {
        return res.status(404).json({
          message:
            "User not found, make sure to enter the correct registration number or staff ID",
          status: "error",
          success: false,
        });
      }
    }

    if (user.isRegistered) {
      return res.status(400).json({
        message: "Already activated",
        status: "error",
        success: false,
      });
    }

    // 🔐 Check OTP
    if (user.otp !== otp) {
      return res
        .status(400)
        .json({ message: "Invalid OTP", status: "error", success: false });
    }

    if (user.otpExpires < Date.now()) {
      return res
        .status(400)
        .json({ message: "OTP expired", status: "error", success: false });
    }

    // 🔐 Hash password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);

    // 🎭 Save face data
    // user.faceDescriptor = faceDescriptor;
    user.email = email;
    user.fullName = fullName;
    user.gender = gender;

    // ✅ Activate account
    user.isRegistered = true;

    // 🧹 Clean up
    user.otp = undefined;
    user.otpExpires = undefined;

    await user.save();

    // 🔔 Fire-and-forget welcome push (won't actually deliver until a token exists, per earlier note)
    sendPushNotification(
      user.pushTokens || [],
      "Welcome to BAS!",
      `Hi ${user.fullName}, your account is now active.`,
      { screen: "/(auth)/login" },
    ).catch((err) => console.error("Welcome push failed:", err));

    res.json({
      message: "Account activated successfully",
      status: "success",
      success: true,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: error.message, status: "error", success: false });
  }
};
// controllers/authController.js

export const loginUser = async (req, res) => {
  try {
    const { emailOrId, password, isLecturer } = req.body;
    console.log("login called");
    // 🔍 Allow login with either email OR regNo
    let user;

    if (emailOrId) {
      user = await User.findOne({ email: emailOrId });
      if (!user) {
        isLecturer
          ? (user = await User.findOne({ staffId: emailOrId }))
          : (user = await User.findOne({ regNo: emailOrId }));
      }
    } else {
      return res.status(400).json({
        message: "Provide email, regNo or staffId",
        status: "error",
        success: false,
      });
    }

    if (!user) {
      return res.status(404).json({
        message: "User not found",
        status: "error",
        success: false,
      });
    }

    // ❌ Not activated
    if (!user.isRegistered) {
      return res.status(403).json({
        message: "Account not activated",
        status: "error",
        success: false,
      });
    }

    // ❌ Blocked user
    if (user.isBlocked) {
      return res.status(403).json({
        message: "Account is blocked",
        status: "error",
        success: false,
      });
    }

    // 🔐 Check password
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid credentials",
        status: "error",
        success: false,
      });
    }

    // ✅ Update login state
    user.isLoggedIn = true;
    user.lastLogin = new Date();

    await user.save();

    // 🎟️ Generate token
    const token = generateToken(user._id);
    const id = isLecturer ? user.staffId : user.regNo;
    res.json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        role: user.role,
        email: user.email,
        [isLecturer ? "staffId" : "regNo"]: id,
        isRegistered: user.isRegistered,
        faceDescriptor: user.faceDescriptor,
        department: user.department,
        gender: user.gender,
      },
      status: "success",
      success: true,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: error.message, status: "error", success: false });
  }
};

// controllers/authController.js

export const getMe = async (req, res) => {
  try {
    // req.user comes from protect middleware
    const user = req.user;

    res.status(200).json({
      message: "User fetched succeessfully",
      status: "success",
      success: true,
      data: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        regNo: user.regNo,
        staffId: user.staffId,
        faceDescriptor: user.faceDescriptor,
        role: user.role,
        department: user.department,
        isRegistered: user.isRegistered,
        gender: user.gender,
        // facualty: user.facaulty
      },
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: error.message, status: "error", success: false });
  }
};

// export const registerFace = async (req, res) => {
//   try {
//     const { email } = req.body;

//     const user = await User.findOne({ email });

//     if (!user) {
//       return res.status(404).json({
//         message: "User not found",
//         status: "error",
//         success: false,
//       });
//     }

//     if (!req.file) {
//       return res.status(400).json({
//         message: "Face photo is required",
//         status: "error",
//         success: false,
//       });
//     }

//     if (user.faceDescriptor) {
//       return res.status(400).json({
//         message: "Face already registered",
//         status: "error",
//         success: false,
//       });
//     }

//     const img = await canvas.loadImage(req.file.buffer);

//     let detection;
//     try {
//       detection = await faceapi
//         .detectSingleFace(img)
//         .withFaceLandmarks()
//         .withFaceDescriptor();
//     } catch (e) {
//       console.log("error face", e);
//       return res.status(500).json({
//         message: "Face processing failed",
//         status: "error",
//         success: false,
//       });
//     }

//     if (!detection) {
//       return res.status(422).json({
//         message: "No face detected in photo",
//         status: "error",
//         success: false,
//       });
//     }

//     // ✅ Correct update
//     user.faceDescriptor = Array.from(detection.descriptor);
//     user.isRegistered = true;

//     await user.save();

//     const role = user.role;

//     return res.status(201).json({
//       message: "Face registered successfully",
//       user: {
//         id: user._id,
//         fullName: user.fullName,
//         role,
//         email: user.email,
//         [role === "lecturer" ? "staffId" : "regNo"]:
//           role === "lecturer" ? user.staffId : user.regNo,
//         isRegistered: user.isRegistered,
//         department: user.department,
//       },
//       status: "success",
//       success: true,
//     });
//   } catch (err) {
//     console.error(err);
//     return res.status(500).json({
//       message: "Server error",
//       status: "error",
//       success: false,
//     });
//   }
// };

// ─── faceController.js ────────────────────────────────────────────────────────
// Fixed version — key changes:
//   1. registerFace: stores 1 descriptor now but structured for multi-descriptor upgrade
//   2. checkIn: threshold tightened from 0.6 → 0.40
//   3. checkIn: matches against best descriptor if multiple are stored
//   4. registerFace: rejects low-confidence / small face detections
//   5. Both: proper error logging without leaking internals to client

// ─── Register Face (Enrollment) ───────────────────────────────────────────────

export const registerFace2 = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        message: "User not found",
        status: "error",
        success: false,
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "Face photo is required",
        status: "error",
        success: false,
      });
    }

    // Allow re-enrollment (remove this block if you want to prevent overwriting)
    // if (user.faceDescriptor) {
    //   return res.status(400).json({ message: 'Face already registered' });
    // }

    // ── Run detection ──────────────────────────────────────────────────────
    let result;
    try {
      result = await getDescriptorWithMeta(req.file.buffer);
    } catch (e) {
      console.error("[registerFace] Detection error:", e.message);
      return res.status(500).json({
        message: "Face processing failed",
        status: "error",
        success: false,
      });
    }

    if (!result) {
      return res.status(422).json({
        message:
          "No face detected in photo. Ensure your face is clearly visible.",
        status: "error",
        success: false,
      });
    }

    const { descriptor, score, boxRatio } = result;

    // ── Quality gate 1: detection confidence ──────────────────────────────
    // SSD score < 0.85 means the model is not confident it found a face.
    if (score < 0.85) {
      return res.status(422).json({
        message:
          "Face quality too low. Ensure good lighting and look directly at the camera.",
        status: "error",
        success: false,
      });
    }

    // ── Quality gate 2: face must be large enough in frame ────────────────
    if (boxRatio < MIN_FACE_BOX_RATIO) {
      return res.status(422).json({
        message: "Face too small in frame. Move closer to the camera.",
        status: "error",
        success: false,
      });
    }

    // ── Store descriptor ───────────────────────────────────────────────────
    // We store as array-of-arrays to support future multi-descriptor enrollment.
    // Schema note: change faceDescriptor type in your Mongoose model to Mixed or [[Number]].
    //
    // For now we store one descriptor. To upgrade to multi-descriptor enrollment,
    // call this endpoint multiple times and push to the array instead of replacing:
    //
    //   user.faceDescriptor = [...(user.faceDescriptor || []), Array.from(descriptor)];
    //
    user.faceDescriptor = [Array.from(descriptor)]; // array of arrays
    user.isRegistered = true;
    await user.save();

    const role = user.role;

    return res.status(201).json({
      message: "Face registered successfully",
      user: {
        id: user._id,
        fullName: user.fullName,
        role,
        email: user.email,
        isRegistered: user.isRegistered,
        department: user.department,
        [role === "lecturer" ? "staffId" : "regNo"]:
          role === "lecturer" ? user.staffId : user.regNo,
      },
      status: "success",
      success: true,
    });
  } catch (err) {
    console.error("[registerFace] Unexpected error:", err);
    return res.status(500).json({
      message: "Server error",
      status: "error",
      success: false,
    });
  }
};

export const registerFace = async (req, res) => {
  const fail = (status, message) =>
    res.status(status).json({ message, status: "error", success: false });

  try {
    const user = await User.findById(req.user._id); // identity from the token, never the body
    if (!user) return fail(404, "User not found");

    const files = req.files || [];
    if (files.length === 0) return fail(400, "Face photos are required");

    // Already fully enrolled: no overwriting. A reset has to come from an admin.
    if (validDescriptors(user.faceDescriptor).length >= 2) {
      return fail(
        409,
        "Face already enrolled. Ask your lecturer or admin to reset it.",
      );
    }

    // Process frames one at a time (CPU heavy); keep only the good ones
    const good = [];
    let lastReason = "No usable face found.";
    for (const file of files) {
      const result = await getFaceDescriptor(file.buffer);
      if (result.ok) good.push(result.descriptor);
      else lastReason = result.message;
    }

    if (good.length < 2) return fail(422, lastReason);

    // All frames must be the same person
    const sameFace = good.every((d) => bestDistance(d, [good[0]]) < 0.5);
    if (!sameFace)
      return fail(422, "Photos did not match each other. Try again.");

    user.faceDescriptor = good.slice(0, 5);
    user.isRegistered = true;
    user.faceEnrolled = true;
    await user.save();

    const role = user.role;
    return res.status(201).json({
      message: "Face registered successfully",
      user: {
        id: user._id,
        fullName: user.fullName,
        role,
        email: user.email,
        isRegistered: user.isRegistered,
        department: user.department,
        [role === "lecturer" ? "staffId" : "regNo"]:
          role === "lecturer" ? user.staffId : user.regNo,
      },
      status: "success",
      success: true,
    });
  } catch (err) {
    console.error("[registerFace] Unexpected error:", err);
    return fail(500, "Server error");
  }
};
// router.patch('/me', auth, upload.single('profilePhoto'), async (req, res) => {
export const updateProfile = async (req, res) => {
  try {
    const updates = {};
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
        status: "error",
        success: false,
      });
    }

    // ✅ Track level change
    const oldLevel = user.level;
    const newLevel = req.body.level;

    if (req.body.fullName) updates.fullName = req.body.fullName;
    if (req.body.gender) updates.gender = req.body.gender;

    if (newLevel) {
      updates.level = newLevel;
    }

    // ✅ Hash password properly
    if (req.body.password) {
      const bcrypt = require("bcrypt");
      updates.password = await bcrypt.hash(req.body.password, 10);
    }

    // ✅ Face re-registration
    if (req.file) {
      try {
        const img = await canvas.loadImage(req.file.buffer);
        const detection = await faceapi
          .detectSingleFace(img)
          .withFaceLandmarks()
          .withFaceDescriptor();

        if (!detection) {
          return res.status(422).json({
            message: "No face detected",
            status: "error",
            success: false,
          });
        }

        updates.faceDescriptor = Array.from(detection.descriptor);
      } catch (err) {
        return res.status(500).json({
          message: "Face processing failed",
          status: "error",
          success: false,
        });
      }
    }

    // ✅ Update user first
    const updatedUser = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
    });

    // 🔥 LEVEL UPGRADE LOGIC (CORE FEATURE)
    if (
      newLevel &&
      user.role === "student" &&
      String(newLevel) !== String(oldLevel)
    ) {
      const dept = updatedUser.department;

      // ❌ Remove from old level courses
      await Course.updateMany(
        {
          level: oldLevel,
          department: dept,
        },
        {
          $pull: { students: updatedUser._id },
        },
      );

      // ✅ Add to new level courses
      await Course.updateMany(
        {
          level: newLevel,
          department: dept,
        },
        {
          $addToSet: { students: updatedUser._id },
        },
      );
    }

    if (newLevel && String(newLevel) !== String(oldLevel)) {
      updates.isClassRep = false;
    }

    const safeUser = await User.findById(updatedUser._id).select(
      "-password -faceDescriptor",
    );

    return res.json({
      message: "Profile updated successfully",
      data: safeUser,
      status: "success",
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
      status: "error",
      success: false,
    });
  }
};

export const requestPasswordResetOTP = async (req, res) => {
  console.log("Request body:", req.body);
  try {
    const { emailOrId } = req.body;

    if (!emailOrId) {
      return res.status(400).json({
        message: "Provide email or ID",
        status: "error",
        success: false,
      });
    }

    // Find user (same pattern as login)
    let user = await User.findOne({ email: emailOrId });

    if (!user) {
      user =
        (await User.findOne({ regNo: emailOrId })) ||
        (await User.findOne({ staffId: emailOrId }));
    }

    if (!user) {
      return res.status(404).json({
        message: "User not found",
        status: "error",
        success: false,
      });
    }

    if (!user.isRegistered) {
      return res.status(403).json({
        message: "Account not activated",
        status: "error",
        success: false,
      });
    }

    // Generate OTP (reuse your function)
    const otp = generateOTP();

    user.otp = otp;
    user.otpExpires = Date.now() + 10 * 60 * 1000; // 10 mins

    await user.save();

    try {
      await sendOTPEmail(user.email, user.fullName, otp);
    } catch (mailError) {
      console.log("mail error", mailError);
      return res.status(500).json({
        message: mailError.message || "Failed to send OTP email",
        status: "error",
        success: false,
      });
    }

    return res.json({
      message: "Password reset OTP sent to email",
      status: "success",
      success: true,
    });
  } catch (error) {
    console.log("Error in requestPasswordResetOTP:", error);
    return res.status(500).json({
      message: error.message,
      status: "error",
      success: false,
    });
  }
};

// import bcrypt from "bcryptjs";

export const resetPassword = async (req, res) => {
  try {
    const { emailOrId, otp, newPassword } = req.body;

    if (!emailOrId || !otp || !newPassword) {
      return res.status(400).json({
        message: "All fields are required",
        status: "error",
        success: false,
      });
    }

    let user = await User.findOne({ email: emailOrId });

    if (!user) {
      user =
        (await User.findOne({ regNo: emailOrId })) ||
        (await User.findOne({ staffId: emailOrId }));
    }

    if (!user) {
      return res.status(404).json({
        message: "User not found",
        status: "error",
        success: false,
      });
    }

    // OTP checks (same as activation logic)
    if (user.otp !== otp) {
      return res.status(400).json({
        message: "Invalid OTP",
        status: "error",
        success: false,
      });
    }

    if (user.otpExpires < Date.now()) {
      return res.status(400).json({
        message: "OTP expired",
        status: "error",
        success: false,
      });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);

    // cleanup OTP
    user.otp = undefined;
    user.otpExpires = undefined;

    await user.save();

    return res.json({
      message: "Password reset successful",
      status: "success",
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
      status: "error",
      success: false,
    });
  }
};
