// middleware/authMiddleware.js
import jwt from "jsonwebtoken";
import User from "../models/user.js";
import Admin from "../models/admin.js";
export const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization?.startsWith("Bearer")) {
      token = req.headers.authorization.split(" ")[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // 1. Try to find the user in the Admin collection first
      let user = await Admin.findById(decoded.id).select("-password");

      // 2. If not found in Admin, check the Student/User collection
      if (!user) {
        user = await User.findById(decoded.id).select("-password");
      }

      if (!user) {
        return res
          .status(401)
          .json({ message: "User not found", status: "error", success: false });
      }

      if (user.isBlocked) {
        return res
          .status(403)
          .json({
            message: "User is blocked",
            status: "error",
            success: false,
          });
      }

      // Attach the found user (Admin or Student) to the request
      req.user = user;
      next();
    } else {
      return res
        .status(401)
        .json({
          message: "No token provided",
          status: "error",
          success: false,
        });
    }
  } catch (error) {
    console.error("Auth middleware error:", error);

    return res
      .status(401)
      .json({ message: "Invalid token", status: "error", success: false });
  }
};
