// middleware/requireRole.js

// middleware/roleMiddleware.js

export const isAdmin = (req, res, next) => {
  // console.log("req.user in isAdmin middleware:", req.user);

  if (!req.user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  if (req.user.role !== "admin" && req.user.role !== "course_rep") {
    return res.status(403).json({
      message: "Access denied. Admins only",
    });
  }

  next();
};

export const isStudent = (req, res, next) => {
  // console.log("req.user in isStudent middleware:", req.user);

  if (!req.user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  if (req.user.role !== "student") {
    return res.status(403).json({
      message: "Access denied. students only",
    });
  }

  next();
};

export const isLecturer = (req, res, next) => {
  // console.log("req.user in isLecturer middleware:", req.user);

  if (!req.user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  if (req.user.role !== "lecturer") {
    return res.status(403).json({
      message: "Access denied. lecturers only",
    });
  }

  next();
};
