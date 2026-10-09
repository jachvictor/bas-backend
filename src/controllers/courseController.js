// routes/courses.js
import Attendance from "../models/attendance.js";
import Course from "../models/course.js";
import Session from "../models/session.js";
import User from "../models/user.js";
// Create course (lecturer)
import { getPushTokensForUsers } from "../utils/getPushTokensForUsers.js";
import { sendPushNotification } from "../utils/sendPushNotification.js";

export const createCourse = async (req, res) => {
  const currentYear = new Date().getFullYear();

  try {
    const { courseCode, courseName, level, semester, department } = req.body;

    const dept = department || req.user.department;

    let course = await Course.findOne({ courseCode });

    // 🔥 EXISTING COURSE
    if (course) {
      // ✅ Add lecturer safely (avoid ObjectId issues)
      await Course.updateOne(
        { _id: course._id },
        {
          $addToSet: { lecturers: req.user._id },
        },
      );

      // ✅ Sync missing students
      const students = await User.find({
        role: "student",
        level: course.level,
        department: course.department,
      }).select("_id");

      await Course.updateOne(
        { _id: course._id },
        {
          $addToSet: {
            students: { $each: students.map((s) => s._id) },
          },
        },
      );

      const updatedCourse = await Course.findById(course._id);

      return res.json({
        message: "Course updated successfully",
        data: updatedCourse,
        status: "success",
        success: true,
      });
    }

    // 🔥 NEW COURSE CREATION

    const students = await User.find({
      role: "student",
      level,
    }).select("_id");

    course = await Course.create({
      courseCode,
      courseName,

      // ✅ REQUIRED OWNER
      lecturer: req.user._id,

      // ✅ TEACHING LECTURERS (include owner)
      lecturers: [req.user._id],

      students: students.map((s) => s._id),

      department: dept,
      level,
      semester,
      year: currentYear,
    });

    return res.status(201).json({
      message: "Course created successfully",
      data: course,
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
      status: "error",
      success: false,
    });
  }
};

// Get courses for lecturer — all courses they teach
export const getCoursesForLecturer = async (req, res) => {
  const courses = await Course.find({ lecturers: req.user._id });

  // Attach session count + ongoing flag to each course
  const enriched = await Promise.all(
    courses.map(async (c) => {
      const sessionCount = await Session.countDocuments({ course: c._id });
      const ongoing = await Session.findOne({
        course: c._id,
        status: "ongoing",
      });
      return {
        ...c.toObject(),
        sessionCount,
        hasOngoing: !!ongoing,
        ongoingSessionId: ongoing?._id || null,
      };
    }),
  );

  res
    .status(201)
    .json({ message: "", data: enriched, status: "success", success: true });
};

// Get courses for student — based on their level
// export const getCoursesForStudent = async (req, res) => {
//   const courses = await Course.find({ students: req.user._id });

//   const enriched = await Promise.all(
//     courses.map(async (c) => {
//       const sessionCount = await Session.countDocuments({ course: c._id });
//       const ongoing = await Session.findOne({
//         course: c._id,
//         status: "ongoing",
//       });
//       return {
//         ...c.toObject(),
//         sessionCount,
//         hasOngoing: !!ongoing,
//         ongoingSessionId: ongoing?._id || null,
//         ongoing: ongoing,
//       };
//     }),
//   );

//   res.json(enriched);
// };

export const getCoursesForStudent = async (req, res) => {
  try {
    const studentId = req.user._id;

    const courses = await Course.find({ students: studentId });

    const enriched = await Promise.all(
      courses.map(async (c) => {
        const [sessionCount, attended, ongoing] = await Promise.all([
          Session.countDocuments({ course: c._id }),
          Attendance.countDocuments({
            course: c._id,
            student: studentId,
            status: "present",
          }),
          Session.findOne({ course: c._id, status: "ongoing" }),
        ]);

        return {
          ...c.toObject(),
          sessionCount,
          attended,
          attendanceSummary: `${attended}/${sessionCount}`,
          hasOngoing: !!ongoing,
          ongoingSessionId: ongoing?._id || null,
          ongoing,
        };
      }),
    );

    return res.json({
      message: "Courses fetched successfully",
      data: enriched,
      status: "success",
      success: true,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Internal server error",
      status: "error",
      success: false,
    });
  }
};

export const deleteCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    if (String(course.lecturer) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Not authorized to delete this course",
      });
    }

    const studentIds = [...course.students];
    const lecturerIds = [...course.lecturers];
    const courseLabel = `${course.courseName} (${course.courseCode})`;

    await Course.findByIdAndDelete(courseId);

    // 🔔 Notify students → student home
    getPushTokensForUsers(studentIds)
      .then((tokens) =>
        sendPushNotification(
          tokens,
          "Course Removed",
          `${courseLabel} has been removed.`,
          { screen: "/(student)/home" },
        ),
      )
      .catch((err) =>
        console.error("Course removal push (students) failed:", err),
      );

    // 🔔 Notify lecturers → lecturer home
    getPushTokensForUsers(lecturerIds)
      .then((tokens) =>
        sendPushNotification(
          tokens,
          "Course Removed",
          `${courseLabel} has been removed.`,
          { screen: "/(lecturer)/home" },
        ),
      )
      .catch((err) =>
        console.error("Course removal push (lecturers) failed:", err),
      );

    return res.json({
      message: "Course deleted successfully",
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
    });
  }
};

export const getCourseStudents = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId).populate({
      path: "students",
      select: "-password -faceDescriptor",
    });

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }
    console.log("c s", course.students);
    return res.json({
      message: "Students fetched successfully",
      data: course.students,
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
    });
  }
};

export const unassignLecturer = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { lecturerId } = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    // ❌ Prevent removing owner
    if (String(course.lecturer) === String(lecturerId)) {
      return res.status(400).json({
        message: "Cannot remove course owner",
      });
    }

    await Course.updateOne(
      { _id: courseId },
      {
        $pull: { lecturers: lecturerId },
      },
    );

    return res.json({
      message: "Lecturer removed successfully",
      status: "success",
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
    });
  }
};

export const assignLecturer = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { lecturerId } = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
        status: "error",
      });
    }

    // 🔒 Only owner can assign
    if (String(course.lecturer) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Not authorized",
        status: "error",
      });
    }

    await Course.updateOne(
      { _id: courseId },
      {
        $addToSet: { lecturers: lecturerId },
      },
    );

    return res.json({
      message: "Lecturer assigned successfully",
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
      status: "error",
    });
  }
};

export const updateCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { courseName, level, semester, department } = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
        status: "error",
        success: false,
      });
    }

    // 🔒 Optional: only owner can edit
    if (String(course.lecturer) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Not authorized to edit this course",
        status: "error",
        success: false,
      });
    }

    // ✅ Update fields
    if (courseName) course.courseName = courseName;
    if (level) course.level = level;
    if (semester) course.semester = semester;
    if (department) course.department = department;

    await course.save();

    return res.json({
      message: "Course updated successfully",
      data: course,
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
      status: "error",
      success: false,
    });
  }
};

export const getSessionsByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    const sessions = await Session.find({ course: courseId })
      .populate("lecturer", "fullName email")
      .sort({ createdAt: -1 });

    return res.json({
      message: "Sessions fetched successfully",
      data: sessions,
      count: sessions.length,
      status: "success",
      success: true,
    });
  } catch (err) {
    return res.status(500).json({
      message: err.message,
      status: "error",
      success: false,
    });
  }
};
