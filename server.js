import app from "./src/app.js";
import connectDB from "./src/config/db.js";
import dotenv from "dotenv";
import dns from "node:dns/promises";
import { loadFaceModels } from "./src/config/model.js";
// import ""
dotenv.config();
dns.setServers(["8.8.8.8", "8.8.4.4"]);

// console.log("MONGODB_URI:", process.env.MONGODB_URI);
// console.log("JWT_SECRET:", process.env.JWT_SECRET);
console.log("PORT:", process.env.PORT);
const PORT = process.env.PORT || 5000;

connectDB();
loadFaceModels();
// connectDB().catch(console.dir);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
