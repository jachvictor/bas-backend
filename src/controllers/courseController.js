// routes/courses.js
import Attendance from "../models/attendance.js";
import Course from "../models/course.js";
import Session from "../models/session.js";
import User from "../models/user.js";
// Create course (lecturer)
import { routes } from "../utils/notificationRoutes.js";
import { notifyUsers } from "../utils/notifyUsers.js";

export const createCourse = async (req, res) => {
  const currentYear = new Date().getFullYear();

  try {
    const { courseCode, courseName, level, semester, department } = req.body;

    const dept = department || req.user.department;

    let course = await Course.findOne({ courseCode });

    // 🔥 EXISTING COURSE
    if (course && course.level === level) {
      return res.status(400).json({
        message: "Course already exists with the same level",
        status: "error",
        success: false,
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
      // lecturer: req.user._id,

      // ✅ TEACHING LECTURERS (include owner)
      // lecturers: [req.user._id],

      students: students.map((s) => s._id),
      department: dept,
      level,
      semester,
      year: currentYear,
    });

    // 🔔 Notify students → student home
    notifyUsers(
      students.map((s) => s._id),
      "New Course",
      `${courseName} (${courseCode}) has been added to your courses.`,
      routes.student.course(course._id),
    );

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

// 📚 Get all courses (with optional filters)
export const getCourses = async (req, res) => {
  try {
    const { department, level, semester, year } = req.query;

    const filters = {};

    if (department) filters.department = department;
    if (level) filters.level = level;
    if (semester) filters.semester = semester;
    if (year) filters.year = year;

    const courses = await Course.find(filters).sort({ createdAt: -1 });

    return res.json({
      message: "Courses fetched successfully",
      data: courses,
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

// 📚 Get a single course by ID
export const getCourseById = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId)
      .populate("students", "-password -faceDescriptor")
      .populate("lecturers", "-password -faceDescriptor");

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
        success: false,
      });
    }

    return res.json({
      message: "Course fetched successfully",
      data: course,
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
    // console.log("c s", course.students);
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

export const deleteCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    // if (String(course.lecturer) !== String(req.user._id)) {
    //   return res.status(403).json({
    //     message: "Not authorized to delete this course",
    //   });
    // }

    const studentIds = [...course.students];
    const lecturerIds = [...course.lecturers];
    const courseLabel = `${course.courseName} (${course.courseCode})`;

    await Course.findByIdAndDelete(courseId);

    // 🔔 Notify students → student home
    notifyUsers(
      studentIds,
      "Course Removed",
      `${courseLabel} has been removed.`,
      routes.student.courses(),
    );
    // 🔔 Notify lecturers → lecturer home

    notifyUsers(
      lecturerIds,
      "Course Removed",
      `${courseLabel} has been removed.`,
      routes.lecturer.courses(),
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
    // if (String(course.lecturer) === String(lecturerId)) {
    //   return res.status(400).json({
    //     message: "Cannot remove course owner",
    //   });
    // }

    await Course.updateOne(
      { _id: courseId },
      {
        $pull: { lecturers: lecturerId },
      },
    );

    notifyUsers(
      [lecturerId],
      "Course Unassigned",
      `You have been removed from ${course.courseName} (${course.courseCode}).`,
      routes.lecturer.courses(),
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
    // if (String(course.lecturer) !== String(req.user._id)) {
    //   return res.status(403).json({
    //     message: "Not authorized",
    //     status: "error",
    //   });
    // }

    // await Course.updateOne(
    //   { _id: courseId },
    //   {
    //     $addToSet: { lecturers: lecturerId },
    //   },
    // );

    const alreadyAssigned = course.lecturers.some(
      (id) => String(id) === String(lecturerId),
    );

    await Course.updateOne(
      { _id: courseId },
      { $addToSet: { lecturers: lecturerId } },
    );

    if (!alreadyAssigned) {
      notifyUsers(
        [lecturerId],
        "Course Assigned",
        `You have been assigned to ${course.courseName} (${course.courseCode}).`,
        routes.lecturer.course(courseId),
      );
    }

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

export const enrollStudent = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { studentId } = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
        status: "error",
        success: false,
      });
    }

    // // 🔒 Only course owner can enroll students
    // if (String(course.lecturer) !== String(req.user._id)) {
    //   return res.status(403).json({
    //     message: "Not authorized",
    //     status: "error",
    //     success: false,
    //   });
    // }

    // 🔒 Make sure selected user is a student
    const student = await User.findOne({
      _id: studentId,
      role: "student",
    });

    if (!student) {
      return res.status(404).json({
        message: "Student not found",
        status: "error",
        success: false,
      });
    }

    await Course.updateOne(
      { _id: courseId },
      {
        $addToSet: { students: studentId },
      },
    );

    const wasEnrolled = course.students.some(
      (id) => String(id) === String(studentId),
    );

    if (!wasEnrolled) {
      notifyUsers(
        [studentId],
        "Course Enrollment",
        `You have been enrolled in ${course.courseName} (${course.courseCode}).`,
        routes.student.course(courseId),
      );
    }

    return res.json({
      message: "Student enrolled successfully",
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

export const unenrollStudent = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { studentId } = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
        status: "error",
        success: false,
      });
    }

    // 🔒 Only course owner can unenroll students

    await Course.updateOne(
      { _id: courseId },
      {
        $pull: { students: studentId },
      },
    );

    notifyUsers(
      [studentId],
      "Course Unenrollment",
      `You have been removed from ${course.courseName} (${course.courseCode}).`,
      routes.student.courses(),
    );

    return res.json({
      message: "Student removed successfully",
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
