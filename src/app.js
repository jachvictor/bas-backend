import cors from "cors";
import express from "express";
import adminRoutes from "./routes/adminRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import notificationRoutes from "./routes/notRoutes.js";
import sessionRoutes from "./routes/sessionRoutes.js";
import timetableRoutes from "./routes/timetableRoutes.js";
import venueRoutes from "./routes/venueRoutes.js";

// 1. Import your routes at the top
// IMPORTANT: You must include the ".js" extension
// import authRoutes from "./routes/auth.js";
// import sessionRoutes from "./routes/sessions.js";
// import faceRoutes from "./routes/faces.js";

const app = express();

app.use(cors());
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "https://effervescent-sprinkles-aa73a3.netlify.app",
    ], // Allow your Vite frontend
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "ngrok-skip-browser-warning",
    ], // Allow the skip header
    credentials: true,
  }),
);
// app.use(express.json());
// 1. Parse JSON bodies (crucial for API requests)
app.use(express.json());

// 2. Parse URL-encoded bodies (if sending data via HTML forms)
app.use(express.urlencoded({ extended: true }));
app.get("/", (req, res) => {
  res.json({ ok: true });
});
// 2. Use the imported variables
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/session", sessionRoutes);
app.use("/api/course", courseRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/timetable", timetableRoutes);
app.use("/api/venue", venueRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/chat", chatRoutes); // BAS support chatbot (public, no auth token needed)

// app.use("/api/faces", faceRoutes);

export default app;
