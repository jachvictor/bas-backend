// import dotenv from "dotenv";
import "dotenv/config"; // must be first so env vars exist for every file imported below
import { createServer } from "http";
import dns from "node:dns/promises";
import { Server } from "socket.io";
import app from "./src/app.js";
import connectDB from "./src/config/db.js";
import { loadFaceModels } from "./src/config/model.js";

// dotenv.config();
dns.setServers(["8.8.8.8", "8.8.4.4"]);

console.log("PORT:", process.env.PORT);
const PORT = process.env.PORT || 5000;

connectDB();
// loadFaceModels();
await loadFaceModels();

// Wrap express app in http server
const httpServer = createServer(app);

// Attach Socket.io to http server
export const io = new Server(httpServer, {
  cors: {
    origin: "*", // tighten this in production
    methods: ["GET", "POST"],
  },
});

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

// Use httpServer instead of app.listen
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
