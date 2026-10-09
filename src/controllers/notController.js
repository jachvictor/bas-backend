// controllers/notification.controller.js
import User from "../models/user.js";

export const registerPushToken = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        message: "Push token is required",
        status: "error",
        success: false,
      });
    }

    await User.findByIdAndUpdate(req.user._id, {
      $addToSet: { pushTokens: token }, // prevents duplicate entries
    });

    return res.status(200).json({
      message: "Push token registered",
      status: "success",
      success: true,
    });
  } catch (error) {
    console.error("Register push token error:", error);
    return res.status(500).json({
      message: "Failed to register push token",
      status: "error",
      success: false,
    });
  }
};
