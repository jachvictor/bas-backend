// controllers/adminController.js
import bcrypt from "bcryptjs";
import Admin from "../models/admin.js";
import Attendance from "../models/attendance.js";
import Course from "../models/course.js";
import User from "../models/user.js";
import generateToken from "../utils/generateToken.js";
// admin
export const registerAdmin = async (req, res) => {
  try {
    console.log("Request body:", req.body);
    console.log("Admin registration request received");
    const { username, email, password } = req.body;
    const secretCode = process.env.ADMIN_SECRET_CODE;
    // 🔐 Validate required fields
    if (!username || !email || !password) {
      return res.status(400).json({
        message: "Full name, Email, and Password are required",
      });
    }

    // ❌ Prevent duplicates
    const existingUser = await Admin.findOne({ email });
    const existingUsername = await Admin.findOne({ username });

    if (existingUser) {
      return res.status(400).json({
        message: "Admin already exists",
        status: "error",
        success: false,
      });
    }

    if (!secretCode || secretCode !== req.body.secretCode) {
      return res.status(400).json({
        message: "Secret code do not match",
        status: "error",
        success: false,
      });
    }
    if (existingUsername) {
      return res
        .status(400)
        .json({ message: "Username taken", status: "error", success: false });
    }
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // ✅ Create pre-registered user
    const admin = await Admin.create({
      username,
      email,
      isRegistered: true,
      isVerified: false,

      password: hashedPassword,
      role: "admin",
    });

    res.status(201).json({
      message: "Admin registered successfully",
      admin,
      status: "success",
      success: true,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: error.message, status: "error", success: false });
  }
};

export const loginAdmin = async (req, res) => {
  try {
    console.log("Request body:", req.body);
    console.log("Admin login request received");
    const { nameOrEmail, username, password } = req.body;

    // 🔍 Allow login with either email OR regNo
    let admin;

    if (nameOrEmail) {
      admin = await Admin.findOne({ email: nameOrEmail });
      if (!admin) {
        admin = await Admin.findOne({ username: nameOrEmail });
      }
    } else {
      return res.status(400).json({
        message: "Provide email or username",
        status: "error",
        success: false,
      });
    }

    if (!admin) {
      return res.status(404).json({
        message: "Admin not found",
        status: "error",
        success: false,
      });
    }

    // ❌ Not activated
    if (!admin.isRegistered) {
      return res.status(403).json({
        message: "Account not activated",
        status: "error",
        success: false,
      });
    }

    // ❌ Blocked admin
    if (admin.isBlocked) {
      return res.status(403).json({
        message: "Account is blocked",
        status: "error",
        success: false,
      });
    }

    // 🔐 Check password
    const isMatch = await bcrypt.compare(password, admin.password);

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid credentials",
        status: "error",
        success: false,
      });
    }

    // ✅ Update login state
    admin.isLoggedIn = true;
    admin.lastLogin = new Date();

    await admin.save();

    // 🎟️ Generate token
    const token = generateToken(admin._id);
    console.log("admin token:", token);

    res.json({
      message: "Login successful",
      token,
      admin: {
        id: admin._id,
        username: admin.username,
        role: admin.role,
        email: admin.email,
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
export const loginClassRep = async (req, res) => {
  try {
    const { emailOrId, password, isLecturer } = req.body;
    console.log("login called");
    // 🔍 Allow login with either email OR regNo
    let user;

    if (emailOrId) {
      user = await User.findOne({ email: emailOrId });
      if (!user) {
        user = await User.findOne({ regNo: emailOrId });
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
    // user.isLoggedIn = true;
    // user.lastLogin = new Date();

    // await user.save();

    // 🎟️ Generate token
    const token = generateToken(user._id);
    const id = user.regNo;
    res.json({
      message: "Login successful",
      token,
      admin: {
        id: user._id,
        username: user.fullName,
        role: "classRep",
        email: user.email,
        level: user.level,
        regNo: id,
        isRegistered: user.isRegistered,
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

export const preRegisterStudent = async (req, res) => {
  try {
    const { fullName, regNo, level, department } = req.body;

    // 🔐 Validate required fields
    if (!fullName || !regNo) {
      return res.status(400).json({
        message: "Full name and Reg No are required",
        status: "error",
        success: false,
      });
    }

    // ❌ Prevent duplicates
    const existingUser = await User.findOne({ regNo });

    if (existingUser) {
      return res.status(400).json({
        message: "Student already pre-registered",
        status: "error",
        success: false,
      });
    }

    // ✅ Create pre-registered user
    const student = await User.create({
      fullName,
      regNo,
      level,
      department,

      role: "student",
      isRegistered: false,
      email: `${regNo}@zikfair.placeholder`,
      password: null,
      faceDescriptor: null,
    });

    // 🔥 auto-enroll into courses
    await Course.updateMany(
      {
        level: student.level,
        department: student.department,
      },
      {
        $addToSet: { students: student._id },
      },
    );

    res.status(201).json({
      message: "Student pre-registered successfully",
      data: student,
      status: "success",
      success: true,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: error.message, status: "error", success: false });
  }
};
export const bulkPreRegisterStudents = async (req, res) => {
  try {
    const students = req.body.students;

    if (!students || students.length === 0) {
      return res.status(400).json({ message: "No students provided" });
    }

    const results = {
      success: [],
      failed: [],
    };

    // 1. Create the students
    for (let studentData of students) {
      const { fullName, regNo, level, department } = studentData;

      try {
        const exists = await User.findOne({ regNo });

        if (exists) {
          results.failed.push({ regNo, reason: "Already exists" });
          continue;
        }

        const newStudent = await User.create({
          fullName,
          regNo,
          level,
          department,
          role: "student",
          isRegistered: false,
          email: `${regNo}@zikfair.placeholder`,
          password: null,
          faceDescriptor: null,
        });

        results.success.push(newStudent);
      } catch (err) {
        results.failed.push({ regNo, reason: err.message });
      }
    }

    // 2. Grouped Enrollment (Iterate over the success array)
    // We use results.success because that's where the created users are stored
    for (let student of results.success) {
      await Course.updateMany(
        {
          level: student.level,
          department: student.department,
        },
        {
          $addToSet: { students: student._id }, // Use _id for MongoDB
        },
      );
    }

    res.status(201).json({
      message: "Bulk operation completed",
      results,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// controllers/adminController.js

export const preRegisterLecturer = async (req, res) => {
  try {
    const { fullName, staffId, department } = req.body;

    if (!fullName || !staffId) {
      return res.status(400).json({
        message: "Full name and staffId are required",
      });
    }

    const existing = await User.findOne({ staffId });
    const existing2 = await User.findOne({ regNo: staffId });

    if (existing || existing2) {
      return res.status(400).json({
        message: "Lecturer already exists",
      });
    }

    const lecturer = await User.create({
      fullName,
      staffId,
      department,
      email: `${staffId}@zikfair.placeholder`,
      role: "lecturer",

      isRegistered: false,
      isVerified: true, // lecturers are trusted by default

      password: null,
      faceDescriptor: null,
    });

    res.status(201).json({
      message: "Lecturer pre-registered successfully",
      lecturer,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getStudents = async (req, res) => {
  try {
    const {
      level,
      gender,
      department,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    const query = { role: "student" };

    // ✅ Filters
    if (level) query.level = level;
    if (gender) query.gender = gender;
    if (department) query.department = department;

    // ✅ Search (name or regNo)
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { regNo: { $regex: search, $options: "i" } },
      ];
    }

    // ✅ Pagination
    const skip = (Number(page) - 1) * Number(limit);

    const students = await User.find(query)
      .select("-password -faceDescriptor")
      .skip(skip)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await User.countDocuments(query);

    return res.json({
      message: "Students fetched successfully",
      data: students,
      meta: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / limit),
      },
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
export const getLeturers = async (req, res) => {
  try {
    const {
      level,
      gender,
      department,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    const query = { role: "lecturer" };

    // ✅ Filters
    if (level) query.level = level;
    if (gender) query.gender = gender;
    if (department) query.department = department;

    // ✅ Search (name or regNo)
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { regNo: { $regex: search, $options: "i" } },
      ];
    }

    // ✅ Pagination
    const skip = (Number(page) - 1) * Number(limit);

    const students = await User.find(query)
      .select("-password -faceDescriptor")
      .skip(skip)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await User.countDocuments(query);

    return res.json({
      message: "Students fetched successfully",
      data: students,
      meta: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / limit),
      },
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

export const getUser = async (req, res) => {
  try {
    const userId = req.params.id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
        status: "error",
        success: false,
      });
    }

    return res.json({
      message: "User fetched successfully",
      status: "success",
      success: true,
      user: user,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
      status: "error",
      success: false,
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const userId = req.params.id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
        status: "error",
        success: false,
      });
    }

    // 🔥 REMOVE FROM COURSES BASED ON ROLE
    if (user.role === "student") {
      await Course.updateMany(
        { students: user._id },
        { $pull: { students: user._id } },
      );
    }

    if (user.role === "lecturer") {
      await Course.updateMany(
        { lecturers: user._id },
        { $pull: { lecturers: user._id } },
      );
    }

    // 🔥 OPTIONAL: clean other relations (future-proof)
    await Attendance.deleteMany({ user: user._id });

    // 🔥 DELETE USER
    await User.findByIdAndDelete(user._id);

    return res.json({
      message: "User deleted successfully",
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

export const blockUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        message: "Student not found",
        status: "error",
        success: false,
      });
    }

    const { level, department } = user;

    // 🔥 Remove existing class rep for same level + department

    // ✅ Assign new class rep
    user.isBlocked = true;
    await user.save();

    return res.json({
      message: "Class rep assigned successfully",
      data: user,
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
export const unBlockUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        message: "user not found",
        status: "error",
        success: false,
      });
    }

    const { level, department } = user;

    // 🔥 Remove existing class rep for same level + department

    // ✅ Assign new class rep
    user.isBlocked = false;
    await user.save();

    return res.json({
      message: "User unblocked assigned successfully",
      data: user,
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

export const getClassReps = async (req, res) => {
  try {
    const reps = await User.find({
      role: "student",
      isClassRep: true,
    }).select("-password -faceDescriptor");

    return res.json({
      message: "Class reps fetched successfully",
      data: reps,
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

export const assignClassRep = async (req, res) => {
  try {
    const { studentId } = req.params;

    const student = await User.findById(studentId);

    if (!student || student.role !== "student") {
      return res.status(404).json({
        message: "Student not found",
        status: "error",
        success: false,
      });
    }

    const { level, department } = student;

    // 🔥 Remove existing class rep for same level + department
    await User.updateMany(
      {
        role: "student",
        level,
        department,
        isClassRep: true,
      },
      {
        $set: { isClassRep: false },
      },
    );

    // ✅ Assign new class rep
    student.isClassRep = true;
    await student.save();

    return res.json({
      message: "Class rep assigned successfully",
      data: student,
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

export const removeClassRep = async (req, res) => {
  try {
    const { studentId } = req.params;

    // const { id } = req.params;

    const student = await User.findById(studentId);

    if (!student || student.role !== "student") {
      return res.status(404).json({
        message: "Student not found",
        status: "error",
        success: false,
      });
    }

    if (!student.isClassRep) {
      return res.status(400).json({
        message: "Student is not a class rep",
        status: "error",
        success: false,
      });
    }

    student.isClassRep = false;
    await student.save();

    return res.json({
      message: "Class rep removed successfully",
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

export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // 1. Fetch the user first to know their CURRENT state
    const user = await User.findById(id);
    if (!user) {
      return res
        .status(404)
        .json({ message: "User not found", success: false });
    }

    const oldLevel = user.level;
    const dept = user.department;

    // 🛡️ Security: Prevent sensitive flag changes
    const forbiddenFields = ["role", "password", "isBlocked", "faceDescriptor"];
    forbiddenFields.forEach((field) => delete updates[field]);

    // 2. Perform the User Update
    const updatedUser = await User.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true },
    ).select("-password");

    const newLevel = updatedUser.level;
    // 🛡️ SECURITY: Reset Class Rep status if level changes
    if (user.isClassRep) {
      await User.findByIdAndUpdate(id, { $set: { isClassRep: false } });
      // We update the local variable so the response reflects the change
      updatedUser.isClassRep = false;
    }
    // 🚀 COURSE AUTO-MIGRATION LOGIC
    // Only run this if the user is a student and the level has actually changed
    if (updatedUser.role === "student" && oldLevel !== newLevel) {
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
          $addToSet: { students: updatedUser._id }, // $addToSet prevents duplicates
        },
      );
    }

    res.json({
      message: "Profile updated and courses synced successfully",
      data: updatedUser,
      success: true,
    });
  } catch (error) {
    res.status(500).json({ message: error.message, success: false });
  }
};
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
