// controllers/authController.js
import User from "../models/user.js";
import Session from "../models/session.js";
import Course from "../models/course.js";
import Attendance from "../models/attendance.js";
import generateToken from "../utils/generateToken.js";
import bcrypt from "bcryptjs";
import sendOTPEmail from "../utils/sendEmail.js";
import canvas from "canvas";
import { faceapi } from "../config/model.js";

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

// import bcrypt from "bcryptjs";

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
        // facualty: user.facaulty
      },
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: error.message, status: "error", success: false });
  }
};

// router.post('/register', upload.single('facePhoto'), async (req, res) => {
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
//     console.log("save face", Array.from(detection.descriptor));
//     // user.faceDescriptor = Array.from(detection.descriptor);
//     // user.isRegistered = true;

//     // await user.save();

//     const updatedUser = await User.findOneAndReplace(
//       { email, faceDescriptor: { $exists: false } },
//       {
//         faceDescriptor: Array.from(detection.descriptor),
//         isRegistered: true,
//       },
//       { new: true },
//     );

//     if (!updatedUser) {
//       return res.status(400).json({
//         message: "Face already registered or user not found",
//         status: "error",
//         success: false,
//       });
//     }

//     const role = user.role;

//     res.status(201).json({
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
//         faceDescriptor: user.faceDescriptor,
//       },
//       status: "success",
//       success: true,
//     });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({
//       message: "Server error",
//       status: "error",
//       success: false,
//     });
//   }
// };

export const registerFace = async (req, res) => {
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

    if (user.faceDescriptor) {
      return res.status(400).json({
        message: "Face already registered",
        status: "error",
        success: false,
      });
    }

    const img = await canvas.loadImage(req.file.buffer);

    let detection;
    try {
      detection = await faceapi
        .detectSingleFace(img)
        .withFaceLandmarks()
        .withFaceDescriptor();
    } catch (e) {
      console.log("error face", e);
      return res.status(500).json({
        message: "Face processing failed",
        status: "error",
        success: false,
      });
    }

    if (!detection) {
      return res.status(422).json({
        message: "No face detected in photo",
        status: "error",
        success: false,
      });
    }

    // ✅ Correct update
    user.faceDescriptor = Array.from(detection.descriptor);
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
        [role === "lecturer" ? "staffId" : "regNo"]:
          role === "lecturer" ? user.staffId : user.regNo,
        isRegistered: user.isRegistered,
        department: user.department,
      },
      status: "success",
      success: true,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Server error",
      status: "error",
      success: false,
    });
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
